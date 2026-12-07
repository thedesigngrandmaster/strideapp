package app

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type orchestrationTriggerRequest struct {
	Workflow string          `json:"workflow"`
	Event    string          `json:"event"`
	Payload  json.RawMessage `json:"payload"`
}

// POST /v1/orchestration/trigger
//
// The browser (or a server-side job) asks Go to hand a workflow to n8n. The
// request is authenticated with the user's session and signed with the shared
// n8n secret. Go stores the job before dispatch, so an n8n outage is visible
// and retryable rather than silently losing work.
func (s *Server) handleOrchestrationTrigger(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	if !s.config.N8NConfigured() {
		writeError(w, http.StatusServiceUnavailable, "n8n is not configured on this API; set N8N_BASE_URL, N8N_WEBHOOK_BASE_URL, and N8N_SERVICE_TOKEN")
		return
	}

	var payload orchestrationTriggerRequest
	if err := decodeJSON(w, r, &payload, maxJSONBody); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	payload.Workflow = strings.TrimSpace(payload.Workflow)
	payload.Event = strings.TrimSpace(payload.Event)
	if payload.Event == "" {
		payload.Event = payload.Workflow + ".requested"
	}
	webhookURL, known := s.n8nWebhookURL(payload.Workflow)
	if !known {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("unknown orchestration workflow %q", payload.Workflow))
		return
	}
	if len(payload.Payload) == 0 || !json.Valid(payload.Payload) {
		payload.Payload = json.RawMessage(`{}`)
	}

	job, err := s.store.CreateOrchestrationJob(r.Context(), user.ID, payload.Workflow, payload.Event, payload.Payload)
	if err != nil {
		s.logger.Error("create orchestration job", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not create the orchestration job")
		return
	}

	envelope, err := json.Marshal(map[string]any{
		"jobId":       job.ID,
		"userId":      user.ID,
		"userEmail":   user.Email,
		"userName":    user.Name,
		"workflow":    payload.Workflow,
		"event":       payload.Event,
		"payload":     json.RawMessage(payload.Payload),
		"createdAt":   time.Now().UTC().Format(time.RFC3339),
		"callbackUrl": s.config.PublicAPIURL + "/v1/orchestration/callback",
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not encode the workflow request")
		return
	}

	response, status, dispatchErr := s.postToN8N(r.Context(), webhookURL, envelope, job.ID)
	if dispatchErr != nil {
		s.logger.Warn("n8n dispatch failed", "job", job.ID, "workflow", payload.Workflow, "status", status, "error", dispatchErr)
		_, _ = s.store.UpdateOrchestrationJob(r.Context(), user.ID, job.ID, "dispatch_failed", nil, dispatchErr.Error())
		writeJSON(w, http.StatusBadGateway, map[string]any{
			"error":  "n8n did not accept the workflow. The job is saved and can be retried.",
			"jobId":  job.ID,
			"detail": dispatchErr.Error(),
		})
		return
	}

	result := json.RawMessage(`{}`)
	if len(response) > 0 && json.Valid(response) {
		result = response
	} else if len(response) > 0 {
		encoded, _ := json.Marshal(map[string]string{"webhookResponse": string(response)})
		result = encoded
	}
	job, err = s.store.UpdateOrchestrationJob(r.Context(), user.ID, job.ID, "dispatched", result, "")
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Workflow was accepted, but the job status could not be saved")
		return
	}

	writeJSON(w, http.StatusAccepted, map[string]any{
		"ok":       true,
		"job":      job,
		"workflow": payload.Workflow,
	})
}

// GET /v1/orchestration/jobs
func (s *Server) handleOrchestrationJobs(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	limit := 25
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := parsePositiveInt(raw); err == nil {
			limit = int(parsed)
		}
	}
	jobs, err := s.store.ListOrchestrationJobs(r.Context(), user.ID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not list orchestration jobs")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"jobs": jobs})
}

// GET /v1/orchestration/jobs/{id}
func (s *Server) handleOrchestrationJob(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	job, err := s.store.GetOrchestrationJob(r.Context(), user.ID, r.PathValue("id"))
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusNotFound, "orchestration job not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load the orchestration job")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"job": job})
}

// POST /v1/orchestration/callback
//
// n8n calls this after a workflow finishes. The service token is required, and
// the body must carry a fresh HMAC signature. Results are recorded as durable
// sync events so a client can pull them on its next online tick.
func (s *Server) handleOrchestrationCallback(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, maxJSONBody+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Could not read the callback")
		return
	}
	if int64(len(body)) > maxJSONBody {
		writeError(w, http.StatusRequestEntityTooLarge, "Callback body is too large")
		return
	}
	if !s.requireSignedCallback(w, r, body) {
		return
	}

	var payload n8nCallbackRequest
	if err := json.Unmarshal(body, &payload); err != nil {
		writeError(w, http.StatusBadRequest, "invalid callback JSON")
		return
	}
	payload.JobID = strings.TrimSpace(payload.JobID)
	payload.UserID = strings.TrimSpace(payload.UserID)
	payload.Status = strings.TrimSpace(payload.Status)
	if payload.Status == "" {
		payload.Status = "completed"
	}
	if payload.Status != "completed" && payload.Status != "failed" {
		writeError(w, http.StatusBadRequest, "callback status must be completed or failed")
		return
	}

	var job OrchestrationJob
	userID := payload.UserID
	if payload.JobID != "" {
		found, ownerID, err := s.store.GetOrchestrationJobByID(r.Context(), payload.JobID)
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "orchestration job not found")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Could not load the orchestration job")
			return
		}
		if payload.UserID != "" && payload.UserID != ownerID {
			writeError(w, http.StatusForbidden, "callback user does not own this job")
			return
		}
		job = found
		userID = ownerID
	}
	if userID == "" {
		writeError(w, http.StatusBadRequest, errMissingCallbackTarget.Error())
		return
	}
	if _, err := s.store.GetUserByID(r.Context(), userID); err != nil {
		writeError(w, http.StatusNotFound, "callback user not found")
		return
	}

	// Retries are common in n8n. A stable event id (or the hash of the exact
	// body) makes the callback idempotent, so a retry cannot duplicate a
	// notification or an adaptive update.
	eventKey := strings.TrimSpace(r.Header.Get(strideEventHeader))
	if eventKey == "" {
		eventKey = strings.TrimSpace(payload.EventID)
	}
	if eventKey == "" {
		sum := sha256.Sum256(body)
		eventKey = "body:" + hex.EncodeToString(sum[:])
	}
	claimed, err := s.store.ClaimCallbackReceipt(r.Context(), eventKey)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not record the callback")
		return
	}
	if !claimed {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "duplicate": true, "jobId": payload.JobID})
		return
	}

	result := payload.Result
	if len(result) == 0 || !json.Valid(result) {
		result = json.RawMessage(`{}`)
	}
	if payload.JobID != "" {
		if _, err := s.store.UpdateOrchestrationJob(r.Context(), userID, payload.JobID, payload.Status, result, payload.Error); err != nil {
			s.logger.Error("update orchestration job", "error", err, "job", payload.JobID)
			s.store.ReleaseCallbackReceipt(r.Context(), eventKey)
			writeError(w, http.StatusInternalServerError, "Could not update the orchestration job")
			return
		}
	}

	created := 0
	if len(payload.SyncEvents) == 0 {
		eventType := strings.TrimSpace(payload.Event)
		if eventType == "" {
			eventType = "orchestration.callback"
		}
		data, _ := json.Marshal(map[string]any{
			"jobId":  payload.JobID,
			"event":  eventType,
			"status": payload.Status,
			"result": json.RawMessage(result),
			"error":  payload.Error,
		})
		if _, err := s.store.AppendSyncEvent(r.Context(), userID, eventType, data, "n8n"); err != nil {
			s.store.ReleaseCallbackReceipt(r.Context(), eventKey)
			writeError(w, http.StatusInternalServerError, "Could not queue the callback result")
			return
		}
		created++
	} else {
		for _, event := range payload.SyncEvents {
			data := event.Payload
			if len(data) == 0 || !json.Valid(data) {
				data = result
			}
			if _, err := s.store.AppendSyncEvent(r.Context(), userID, event.Type, data, "n8n"); err != nil {
				s.store.ReleaseCallbackReceipt(r.Context(), eventKey)
				writeError(w, http.StatusInternalServerError, "Could not queue a callback event")
				return
			}
			created++
		}
	}

	s.logger.Info("n8n callback", "job", payload.JobID, "workflow", job.Workflow, "status", payload.Status, "events", created)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"jobId":  payload.JobID,
		"events": created,
	})
}

type syncAckRequest struct {
	IDs []string `json:"ids"`
}

// POST /v1/sync/ack acknowledges pulled orchestration events.
func (s *Server) handleSyncAck(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	var payload syncAckRequest
	if err := decodeJSON(w, r, &payload, maxJSONBody); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	acknowledged, err := s.store.AcknowledgeSyncEvents(r.Context(), user.ID, payload.IDs)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not acknowledge sync events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "acknowledged": acknowledged})
}

func (s *Server) handleSyncPullEvents(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	limit := 50
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := parsePositiveInt(raw); err == nil {
			limit = int(parsed)
		}
	}
	events, err := s.store.PullSyncEvents(r.Context(), user.ID, r.URL.Query().Get("since"), limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not pull sync events")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"serverTime": time.Now().UTC().Format(time.RFC3339),
		"events":     events,
	})
}
