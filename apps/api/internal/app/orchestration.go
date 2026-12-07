package app

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	strideServiceHeader   = "X-Stride-Service"
	strideTimestampHeader = "X-Stride-Timestamp"
	strideSignatureHeader = "X-Stride-Signature"
	strideEventHeader     = "X-Stride-Event-ID"
	strideJobHeader       = "X-Stride-Job"
	maxCallbackSkew       = 5 * time.Minute
)

// workflowWebhookPaths deliberately uses an allow-list instead of accepting a
// URL or path from the client. This keeps the API from becoming an SSRF proxy.
var workflowWebhookPaths = map[string]string{
	"reminders":       "stride/reminders",
	"drive-index":     "stride/drive-index",
	"ocr":             "stride/ocr",
	"youtube":         "stride/youtube",
	"adaptive":        "stride/adaptive",
	"weekly-summary":  "stride/weekly-summary",
	"grounded-agent":  "stride/grounded-agent",
	"document-upload": "stride/document-upload",
}

func (s *Server) n8nWebhookURL(workflow string) (string, bool) {
	path, ok := workflowWebhookPaths[workflow]
	if !ok || s.config.N8NWebhookBaseURL == "" {
		return "", false
	}
	return strings.TrimRight(s.config.N8NWebhookBaseURL, "/") + "/" + path, true
}

func signStridePayload(secret, timestamp string, body []byte) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp))
	mac.Write([]byte("."))
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

func verifyStrideSignature(secret, timestamp, signature string, body []byte) bool {
	signature = strings.TrimSpace(signature)
	signature = strings.TrimPrefix(signature, "sha256=")
	if signature == "" || timestamp == "" {
		return false
	}
	expected := signStridePayload(secret, timestamp, body)
	return hmac.Equal([]byte(expected), []byte(signature))
}

func callbackTimestampValid(raw string) bool {
	if raw == "" {
		return false
	}
	if seconds, err := strconv.ParseInt(raw, 10, 64); err == nil {
		at := time.Unix(seconds, 0)
		return time.Since(at) <= maxCallbackSkew && time.Until(at) <= maxCallbackSkew
	}
	at, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return false
	}
	return time.Since(at) <= maxCallbackSkew && time.Until(at) <= maxCallbackSkew
}

func (s *Server) postToN8N(ctx context.Context, webhookURL string, payload []byte, jobID string) ([]byte, int, error) {
	body := payload
	timestamp := time.Now().UTC().Format(time.RFC3339)
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, webhookURL, bytes.NewReader(body))
	if err != nil {
		return nil, 0, err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set(strideServiceHeader, s.config.N8NServiceToken)
	request.Header.Set(strideTimestampHeader, timestamp)
	request.Header.Set(strideJobHeader, jobID)
	if s.config.N8NSharedSecret != "" {
		request.Header.Set(strideSignatureHeader, signStridePayload(s.config.N8NSharedSecret, timestamp, body))
	}

	client := &http.Client{Timeout: s.config.N8NTimeout}
	response, err := client.Do(request)
	if err != nil {
		return nil, 0, err
	}
	defer response.Body.Close()
	responseBody, readErr := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if readErr != nil {
		return nil, response.StatusCode, readErr
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return responseBody, response.StatusCode, fmt.Errorf("n8n returned %s", response.Status)
	}
	return responseBody, response.StatusCode, nil
}

func tokenFromRequest(r *http.Request) string {
	if token := strings.TrimSpace(r.Header.Get(strideServiceHeader)); token != "" {
		return token
	}
	authorization := strings.TrimSpace(r.Header.Get("Authorization"))
	if strings.HasPrefix(strings.ToLower(authorization), "bearer ") {
		return strings.TrimSpace(authorization[7:])
	}
	return ""
}

// requireService authenticates n8n -> Go calls. It is intentionally separate
// from user session auth: n8n never receives a user's session cookie.
func (s *Server) requireService(w http.ResponseWriter, r *http.Request) bool {
	if s.config.N8NServiceToken == "" {
		writeError(w, http.StatusServiceUnavailable, "n8n service authentication is not configured")
		return false
	}
	token := tokenFromRequest(r)
	if token == "" || !hmac.Equal([]byte(token), []byte(s.config.N8NServiceToken)) {
		writeError(w, http.StatusUnauthorized, "invalid service token")
		return false
	}
	return true
}

// requireSignedCallback checks both the service token and the HMAC signature.
// The service token gates access; the HMAC binds the body to the shared secret
// and prevents replay with an old timestamp.
func (s *Server) requireSignedCallback(w http.ResponseWriter, r *http.Request, body []byte) bool {
	if !s.requireService(w, r) {
		return false
	}
	if s.config.N8NSharedSecret == "" {
		writeError(w, http.StatusServiceUnavailable, "n8n callback signing is not configured; set N8N_SHARED_SECRET")
		return false
	}
	timestamp := r.Header.Get(strideTimestampHeader)
	if !callbackTimestampValid(timestamp) {
		writeError(w, http.StatusUnauthorized, "stale or missing callback timestamp")
		return false
	}
	if !verifyStrideSignature(s.config.N8NSharedSecret, timestamp, r.Header.Get(strideSignatureHeader), body) {
		writeError(w, http.StatusUnauthorized, "invalid callback signature")
		return false
	}
	return true
}

type n8nCallbackRequest struct {
	JobID      string          `json:"jobId,omitempty"`
	UserID     string          `json:"userId,omitempty"`
	EventID    string          `json:"eventId,omitempty"`
	Event      string          `json:"event,omitempty"`
	Status     string          `json:"status,omitempty"`
	Result     json.RawMessage `json:"result,omitempty"`
	Error      string          `json:"error,omitempty"`
	SyncEvents []struct {
		Type    string          `json:"type"`
		Payload json.RawMessage `json:"payload"`
	} `json:"syncEvents,omitempty"`
}

var errMissingCallbackTarget = errors.New("jobId or userId is required")
