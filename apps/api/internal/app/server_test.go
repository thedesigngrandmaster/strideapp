package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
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

func testLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}
