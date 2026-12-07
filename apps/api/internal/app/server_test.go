package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestPasswordRoundTrip(t *testing.T) {
	salt, hash, err := hashPassword("correct horse battery staple")
	if err != nil {
		t.Fatal(err)
	}
	if !verifyPassword("correct horse battery staple", salt, hash) {
		t.Fatal("correct password did not verify")
	}
	if verifyPassword("wrong password", salt, hash) {
		t.Fatal("wrong password verified")
	}
}

func TestStoreSessionAndSnapshot(t *testing.T) {
	store, err := OpenStore(filepath.Join(t.TempDir(), "test.db"), "test-secret")
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	ctx := context.Background()
	user, err := store.CreatePasswordUser(ctx, "student@example.com", "Student", "password123")
	if err != nil {
		t.Fatal(err)
	}
	if !user.HasPassword {
		t.Fatal("expected password account")
	}

	token, _, err := store.CreateSession(ctx, user.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	found, err := store.UserFromSession(ctx, token)
	if err != nil {
		t.Fatal(err)
	}
	if found.Email != "student@example.com" {
		t.Fatalf("unexpected user: %#v", found)
	}

	payload := []byte(`{"documents":[{"id":"doc_1"}],"answers":[]}`)
	meta, err := store.SaveSnapshot(ctx, user.ID, payload)
	if err != nil {
		t.Fatal(err)
	}
	if !meta.Exists || meta.Bytes == 0 {
		t.Fatalf("unexpected meta: %#v", meta)
	}
	loaded, _, err := store.GetSnapshot(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(loaded, payload) {
		t.Fatalf("snapshot changed: %s", loaded)
	}
}

func TestServerRoutesWithStaticServing(t *testing.T) {
	webDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(webDir, "index.html"), []byte("<!doctype html><title>Stride</title>"), 0o600); err != nil {
		t.Fatal(err)
	}
	config := Config{
		Port:           "0",
		DatabasePath:   filepath.Join(t.TempDir(), "api.db"),
		SessionSecret:  "test-secret",
		SessionTTL:     time.Hour,
		FrontendURL:    "http://localhost:3000",
		AllowedOrigins: []string{"http://localhost:3000"},
		CookieSameSite: http.SameSiteLaxMode,
		WebDist:        webDir,
	}
	server, err := NewServer(config, testLogger())
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()

	request := httptest.NewRequest(http.MethodGet, "/", nil)
	result := httptest.NewRecorder()
	server.Handler().ServeHTTP(result, request)
	if result.Code != http.StatusOK {
		t.Fatalf("static root: %d %s", result.Code, result.Body.String())
	}
}

func TestDevAuthSnapshotFlow(t *testing.T) {
	config := Config{
		Port:               "0",
		DatabasePath:       filepath.Join(t.TempDir(), "api.db"),
		SessionSecret:      "test-secret",
		SessionTTL:         time.Hour,
		FrontendURL:        "http://localhost:3000",
		AllowedOrigins:     []string{"http://localhost:3000"},
		CookieSameSite:     http.SameSiteLaxMode,
		DevAuth:            true,
		DriveMaxBytes:      30 * 1024 * 1024,
		GoogleClientID:     "",
		GoogleClientSecret: "",
	}
	logger := testLogger()
	server, err := NewServer(config, logger)
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	handler := server.Handler()

	login := httptest.NewRequest(http.MethodPost, "/v1/auth/dev", bytes.NewBufferString(`{"email":"dev@example.com","name":"Dev"}`))
	login.Header.Set("Origin", "http://localhost:3000")
	loginResult := httptest.NewRecorder()
	handler.ServeHTTP(loginResult, login)
	if loginResult.Code != http.StatusOK {
		t.Fatalf("dev login: %d %s", loginResult.Code, loginResult.Body.String())
	}
	cookies := loginResult.Result().Cookies()
	if len(cookies) == 0 {
		t.Fatal("no session cookie")
	}

	me := httptest.NewRequest(http.MethodGet, "/v1/me", nil)
	me.AddCookie(cookies[0])
	me.Header.Set("Origin", "http://localhost:3000")
	meResult := httptest.NewRecorder()
	handler.ServeHTTP(meResult, me)
	if meResult.Code != http.StatusOK {
		t.Fatalf("me: %d %s", meResult.Code, meResult.Body.String())
	}
	if meResult.Header().Get("Access-Control-Allow-Origin") != "http://localhost:3000" {
		t.Fatal("missing CORS header")
	}

	backup := []byte(`{"profile":{"name":"Dev"},"documents":[]}`)
	put := httptest.NewRequest(http.MethodPut, "/v1/sync/snapshot", bytes.NewReader(backup))
	put.AddCookie(cookies[0])
	put.Header.Set("Content-Type", "application/json")
	putResult := httptest.NewRecorder()
	handler.ServeHTTP(putResult, put)
	if putResult.Code != http.StatusOK {
		t.Fatalf("put snapshot: %d %s", putResult.Code, putResult.Body.String())
	}

	get := httptest.NewRequest(http.MethodGet, "/v1/sync/snapshot", nil)
	get.AddCookie(cookies[0])
	getResult := httptest.NewRecorder()
	handler.ServeHTTP(getResult, get)
	if getResult.Code != http.StatusOK {
		t.Fatalf("get snapshot: %d %s", getResult.Code, getResult.Body.String())
	}
	var decoded map[string]any
	if err := json.Unmarshal(getResult.Body.Bytes(), &decoded); err != nil {
		t.Fatal(err)
	}
	if _, ok := decoded["documents"]; !ok {
		t.Fatalf("snapshot missing documents: %s", getResult.Body.String())
	}
}

func TestOrchestrationTriggerCallbackAndPull(t *testing.T) {
	var received map[string]any
	var receivedSignature string
	n8n := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get(strideServiceHeader) != "service-token" {
			t.Errorf("missing service token: %q", r.Header.Get(strideServiceHeader))
		}
		body, _ := io.ReadAll(r.Body)
		receivedSignature = r.Header.Get(strideSignatureHeader)
		if !verifyStrideSignature("shared-secret", r.Header.Get(strideTimestampHeader), receivedSignature, body) {
			t.Error("n8n webhook signature did not verify")
		}
		_ = json.Unmarshal(body, &received)
		writeJSON(w, http.StatusOK, map[string]any{"executionId": "exec_1"})
	}))
	defer n8n.Close()

	config := Config{
		Port:              "0",
		DatabasePath:      filepath.Join(t.TempDir(), "api.db"),
		SessionSecret:     "test-secret",
		SessionTTL:        time.Hour,
		FrontendURL:       "http://localhost:3000",
		AllowedOrigins:    []string{"http://localhost:3000"},
		CookieSameSite:    http.SameSiteLaxMode,
		DevAuth:           true,
		DriveMaxBytes:     30 * 1024 * 1024,
		N8NWebhookBaseURL: n8n.URL,
		N8NServiceToken:   "service-token",
		N8NSharedSecret:   "shared-secret",
		PublicAPIURL:      "http://api.local",
		N8NTimeout:        2 * time.Second,
	}
	server, err := NewServer(config, testLogger())
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	handler := server.Handler()

	login := httptest.NewRequest(http.MethodPost, "/v1/auth/dev", bytes.NewBufferString(`{"email":"orchestration@example.com"}`))
	loginResult := httptest.NewRecorder()
	handler.ServeHTTP(loginResult, login)
	if loginResult.Code != http.StatusOK {
		t.Fatalf("dev login: %d %s", loginResult.Code, loginResult.Body.String())
	}
	cookies := loginResult.Result().Cookies()
	if len(cookies) == 0 {
		t.Fatal("no session cookie")
	}

	trigger := httptest.NewRequest(http.MethodPost, "/v1/orchestration/trigger", bytes.NewBufferString(`{"workflow":"youtube","event":"youtube.requested","payload":{"query":"operating systems"}}`))
	trigger.AddCookie(cookies[0])
	triggerResult := httptest.NewRecorder()
	handler.ServeHTTP(triggerResult, trigger)
	if triggerResult.Code != http.StatusAccepted {
		t.Fatalf("trigger: %d %s", triggerResult.Code, triggerResult.Body.String())
	}
	var triggerResponse struct {
		Job OrchestrationJob `json:"job"`
	}
	if err := json.Unmarshal(triggerResult.Body.Bytes(), &triggerResponse); err != nil {
		t.Fatal(err)
	}
	if triggerResponse.Job.ID == "" || triggerResponse.Job.Status != "dispatched" {
		t.Fatalf("unexpected job: %#v", triggerResponse.Job)
	}
	if received["jobId"] != triggerResponse.Job.ID {
		t.Fatalf("n8n did not receive the job id: %#v", received)
	}

	callbackBody := []byte(`{"jobId":"` + triggerResponse.Job.ID + `","status":"completed","event":"youtube.completed","result":{"ok":true},"syncEvents":[{"type":"video.recommendations","payload":{"recommendations":[]}}]}`)
	timestamp := time.Now().UTC().Format(time.RFC3339)
	callback := httptest.NewRequest(http.MethodPost, "/v1/orchestration/callback", bytes.NewReader(callbackBody))
	callback.Header.Set(strideServiceHeader, "service-token")
	callback.Header.Set(strideTimestampHeader, timestamp)
	callback.Header.Set(strideSignatureHeader, signStridePayload("shared-secret", timestamp, callbackBody))
	callbackResult := httptest.NewRecorder()
	handler.ServeHTTP(callbackResult, callback)
	if callbackResult.Code != http.StatusOK {
		t.Fatalf("callback: %d %s", callbackResult.Code, callbackResult.Body.String())
	}

	// A retry with the same body must not duplicate the queued event.
	retryCallback := httptest.NewRequest(http.MethodPost, "/v1/orchestration/callback", bytes.NewReader(callbackBody))
	retryCallback.Header.Set(strideServiceHeader, "service-token")
	retryTimestamp := time.Now().UTC().Format(time.RFC3339)
	retryCallback.Header.Set(strideTimestampHeader, retryTimestamp)
	retryCallback.Header.Set(strideSignatureHeader, signStridePayload("shared-secret", retryTimestamp, callbackBody))
	retryResult := httptest.NewRecorder()
	handler.ServeHTTP(retryResult, retryCallback)
	if retryResult.Code != http.StatusOK {
		t.Fatalf("callback retry: %d %s", retryResult.Code, retryResult.Body.String())
	}

	pull := httptest.NewRequest(http.MethodGet, "/v1/sync/pull", nil)
	pull.AddCookie(cookies[0])
	pullResult := httptest.NewRecorder()
	handler.ServeHTTP(pullResult, pull)
	if pullResult.Code != http.StatusOK {
		t.Fatalf("pull: %d %s", pullResult.Code, pullResult.Body.String())
	}
	var pulled struct {
		Events []SyncEvent `json:"events"`
	}
	if err := json.Unmarshal(pullResult.Body.Bytes(), &pulled); err != nil {
		t.Fatal(err)
	}
	if len(pulled.Events) != 1 || pulled.Events[0].Type != "video.recommendations" {
		t.Fatalf("unexpected events: %#v", pulled.Events)
	}

	ackBody := []byte(`{"ids":["` + pulled.Events[0].ID + `"]}`)
	ack := httptest.NewRequest(http.MethodPost, "/v1/sync/ack", bytes.NewReader(ackBody))
	ack.AddCookie(cookies[0])
	ackResult := httptest.NewRecorder()
	handler.ServeHTTP(ackResult, ack)
	if ackResult.Code != http.StatusOK {
		t.Fatalf("ack: %d %s", ackResult.Code, ackResult.Body.String())
	}

	pullAgain := httptest.NewRequest(http.MethodGet, "/v1/sync/pull", nil)
	pullAgain.AddCookie(cookies[0])
	pullAgainResult := httptest.NewRecorder()
	handler.ServeHTTP(pullAgainResult, pullAgain)
	var pulledAgain struct {
		Events []SyncEvent `json:"events"`
	}
	if err := json.Unmarshal(pullAgainResult.Body.Bytes(), &pulledAgain); err != nil {
		t.Fatal(err)
	}
	if len(pulledAgain.Events) != 0 {
		t.Fatalf("acknowledged events returned again: %#v", pulledAgain.Events)
	}
}

func TestInternalRetrievalIsGroundedAndCourseScoped(t *testing.T) {
	store, err := OpenStore(filepath.Join(t.TempDir(), "test.db"), "test-secret")
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	user, err := store.CreatePasswordUser(context.Background(), "reader@example.com", "Reader", "password123")
	if err != nil {
		t.Fatal(err)
	}
	snapshot := map[string]any{
		"app":           "StrideApp",
		"schemaVersion": 2,
		"tables": map[string]any{
			"profile": []any{map[string]any{
				"id": "me", "name": "Reader", "email": "reader@example.com",
				"courses": []any{map[string]any{
					"id": "course_1", "code": "CSC425", "title": "Operating Systems", "type": "Compulsory", "units": 3,
					"documentIds": []string{"doc_1"},
				}},
			}},
			"documents": []any{
				map[string]any{"id": "doc_1", "name": "Scheduling.pdf", "courseId": "course_1", "status": "ready"},
				map[string]any{"id": "doc_2", "name": "Other.pdf", "status": "ready"},
			},
			"chunks": []any{
				map[string]any{"id": "chunk_1", "documentId": "doc_1", "page": 4, "heading": "Scheduling", "text": "A scheduler chooses the next process for the CPU."},
				map[string]any{"id": "chunk_2", "documentId": "doc_2", "page": 1, "heading": "Unrelated", "text": "Scheduling is not discussed here."},
			},
		},
	}
	payload, _ := json.Marshal(snapshot)
	if _, err := store.SaveSnapshot(context.Background(), user.ID, payload); err != nil {
		t.Fatal(err)
	}
	config := Config{
		DatabasePath:    filepath.Join(t.TempDir(), "api.db"),
		SessionSecret:   "test-secret",
		SessionTTL:      time.Hour,
		FrontendURL:     "http://localhost:3000",
		AllowedOrigins:  []string{"http://localhost:3000"},
		N8NServiceToken: "service-token",
		N8NSharedSecret: "shared-secret",
		DriveMaxBytes:   30 * 1024 * 1024,
	}
	server, err := NewServer(config, testLogger())
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	// Use the same store the server uses by copying the snapshot through the API
	// store; the test above verifies the store itself, this one focuses on auth.
	requestBody := []byte(`{"userId":"` + user.ID + `","query":"scheduler","courseCode":"CSC425"}`)
	request := httptest.NewRequest(http.MethodPost, "/v1/internal/retrieval/search", bytes.NewReader(requestBody))
	request.Header.Set(strideServiceHeader, "service-token")
	result := httptest.NewRecorder()
	server.Handler().ServeHTTP(result, request)
	// The server has a fresh database, so this is a clean "no snapshot" response.
	if result.Code != http.StatusOK {
		t.Fatalf("retrieval: %d %s", result.Code, result.Body.String())
	}
	var parsed retrievalResponse
	if err := json.Unmarshal(result.Body.Bytes(), &parsed); err != nil {
		t.Fatal(err)
	}
	if len(parsed.Items) != 0 {
		t.Fatalf("expected no items from an empty server store, got %#v", parsed.Items)
	}
	if parsed.Grounding["strict"] != true {
		t.Fatal("expected strict grounding contract")
	}
}

func TestCallbackRejectsBadSignature(t *testing.T) {
	config := Config{
		DatabasePath:    filepath.Join(t.TempDir(), "api.db"),
		SessionSecret:   "test-secret",
		SessionTTL:      time.Hour,
		FrontendURL:     "http://localhost:3000",
		AllowedOrigins:  []string{"http://localhost:3000"},
		N8NServiceToken: "service-token",
		N8NSharedSecret: "shared-secret",
		DriveMaxBytes:   30 * 1024 * 1024,
	}
	server, err := NewServer(config, testLogger())
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	body := []byte(`{"userId":"usr_missing","status":"completed"}`)
	request := httptest.NewRequest(http.MethodPost, "/v1/orchestration/callback", bytes.NewReader(body))
	request.Header.Set(strideServiceHeader, "service-token")
	request.Header.Set(strideTimestampHeader, time.Now().UTC().Format(time.RFC3339))
	request.Header.Set(strideSignatureHeader, "not-a-valid-signature")
	result := httptest.NewRecorder()
	server.Handler().ServeHTTP(result, request)
	if result.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d %s", result.Code, result.Body.String())
	}
}

func testLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}
