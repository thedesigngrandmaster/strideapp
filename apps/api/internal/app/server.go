package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const sessionCookieName = "stride_session"
const maxJSONBody = 2 << 20
const maxSnapshotBody = 64 << 20

type contextKey string

const userContextKey contextKey = "stride-user"

type Server struct {
	config     Config
	store      *Store
	google     *GoogleService
	drive      *DriveService
	logger     *slog.Logger
	mux        *http.ServeMux
	allowedSet map[string]struct{}
}

func NewServer(config Config, logger *slog.Logger) (*Server, error) {
	store, err := OpenStore(config.DatabasePath, config.SessionSecret)
	if err != nil {
		return nil, err
	}
	google := NewGoogleService(config, store)
	allowed := make(map[string]struct{}, len(config.AllowedOrigins))
	for _, origin := range config.AllowedOrigins {
		allowed[origin] = struct{}{}
	}
	server := &Server{
		config:     config,
		store:      store,
		google:     google,
		drive:      NewDriveService(google, config.DriveMaxBytes),
		logger:     logger,
		mux:        http.NewServeMux(),
		allowedSet: allowed,
	}
	server.routes()
	return server, nil
}

func (s *Server) Close() error {
	return s.store.Close()
}

func (s *Server) Handler() http.Handler {
	return s.middleware(s.mux)
}

func (s *Server) routes() {
	s.mux.HandleFunc("GET /healthz", s.handleHealth)
	s.mux.HandleFunc("GET /v1/config", s.handleConfig)
	s.mux.HandleFunc("GET /v1/links/fetch", s.handleLinkFetch)
	s.mux.HandleFunc("GET /v1/me", s.handleMe)
	s.mux.HandleFunc("POST /v1/auth/register", s.handleRegister)
	s.mux.HandleFunc("POST /v1/auth/login", s.handleLogin)
	s.mux.HandleFunc("POST /v1/auth/logout", s.handleLogout)
	s.mux.HandleFunc("POST /v1/auth/dev", s.handleDevLogin)
	s.mux.HandleFunc("GET /v1/auth/google/start", s.handleGoogleStart)
	s.mux.HandleFunc("GET /v1/auth/google/callback", s.handleGoogleCallback)

	s.mux.HandleFunc("GET /v1/drive/status", s.handleDriveStatus)
	s.mux.HandleFunc("GET /v1/drive/files", s.handleDriveList)
	s.mux.HandleFunc("POST /v1/drive/sync", s.handleDriveSync)
	s.mux.HandleFunc("GET /v1/drive/files/{id}", s.handleDriveFile)
	s.mux.HandleFunc("GET /v1/drive/files/{id}/content", s.handleDriveContent)
	s.mux.HandleFunc("POST /v1/drive/disconnect", s.handleDriveDisconnect)

	s.mux.HandleFunc("GET /v1/sync/snapshot/meta", s.handleSnapshotMeta)
	s.mux.HandleFunc("GET /v1/sync/snapshot", s.handleSnapshotGet)
	s.mux.HandleFunc("PUT /v1/sync/snapshot", s.handleSnapshotPut)
	s.mux.HandleFunc("POST /v1/sync/push", s.handleSyncPush)
	s.mux.HandleFunc("GET /v1/sync/pull", s.handleSyncPullEvents)
	s.mux.HandleFunc("POST /v1/sync/ack", s.handleSyncAck)

	s.mux.HandleFunc("POST /v1/orchestration/trigger", s.handleOrchestrationTrigger)
	s.mux.HandleFunc("GET /v1/orchestration/jobs", s.handleOrchestrationJobs)
	s.mux.HandleFunc("GET /v1/orchestration/jobs/{id}", s.handleOrchestrationJob)
	s.mux.HandleFunc("POST /v1/orchestration/callback", s.handleOrchestrationCallback)

	s.mux.HandleFunc("GET /v1/internal/retrieval/search", s.handleInternalRetrievalSearch)
	s.mux.HandleFunc("POST /v1/internal/retrieval/search", s.handleInternalRetrievalSearch)
	s.mux.HandleFunc("GET /v1/internal/reminders/due", s.handleInternalDueReminders)
	s.mux.HandleFunc("GET /v1/internal/users", s.handleInternalUsers)
	s.mux.HandleFunc("GET /v1/internal/users/{id}/snapshot", s.handleInternalSnapshot)
	s.mux.HandleFunc("GET /v1/internal/users/{id}/progress", s.handleInternalProgress)
	s.mux.HandleFunc("POST /v1/internal/notifications", s.handleInternalNotification)

	s.mux.HandleFunc("GET /v1/youtube/search", s.handleYouTubeSearch)

	s.mux.HandleFunc("POST /v1/ask", s.handleNotImplemented("server answer generation"))
	s.mux.HandleFunc("POST /v1/quizzes/generate", s.handleNotImplemented("server quiz generation"))

	if s.config.WebDist != "" {
		s.mux.HandleFunc("GET /{path...}", s.handleStatic)
	}
}

func (s *Server) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				s.logger.Error("panic", "error", fmt.Sprint(recovered), "path", r.URL.Path)
				writeError(w, http.StatusInternalServerError, "internal server error")
			}
		}()

		if s.handleCORS(w, r) {
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")

		start := time.Now()
		if user, err := s.sessionUser(r); err == nil {
			r = r.WithContext(context.WithValue(r.Context(), userContextKey, user))
		}

		next.ServeHTTP(w, r)
		s.logger.Info("request", "method", r.Method, "path", r.URL.Path, "duration", time.Since(start).String())
	})
}

func (s *Server) handleCORS(w http.ResponseWriter, r *http.Request) bool {
	origin := strings.TrimRight(r.Header.Get("Origin"), "/")
	if origin != "" {
		if _, ok := s.allowedSet[origin]; ok {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition, X-Drive-Name, X-Drive-Mime-Type")
			w.Header().Set("Access-Control-Max-Age", "600")
		}
	}
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return true
	}
	return false
}

func (s *Server) sessionUser(r *http.Request) (User, error) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil || cookie.Value == "" {
		return User{}, ErrNotFound
	}
	return s.store.UserFromSession(r.Context(), cookie.Value)
}

func (s *Server) requireUser(w http.ResponseWriter, r *http.Request) (User, bool) {
	user, ok := r.Context().Value(userContextKey).(User)
	if !ok || user.ID == "" {
		writeError(w, http.StatusUnauthorized, "Sign in to continue")
		return User{}, false
	}
	return user, true
}

func (s *Server) setSessionCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.config.CookieSecure,
		SameSite: s.config.CookieSameSite,
		Expires:  expires,
		MaxAge:   int(time.Until(expires).Seconds()),
	})
}

func (s *Server) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   s.config.CookieSecure,
		SameSite: s.config.CookieSameSite,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
	})
}

func (s *Server) createSession(w http.ResponseWriter, r *http.Request, userID string) error {
	token, expires, err := s.store.CreateSession(r.Context(), userID, s.config.SessionTTL)
	if err != nil {
		return err
	}
	s.setSessionCookie(w, token, expires)
	return nil
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"version": Version,
	})
}

func (s *Server) handleConfig(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"version":  Version,
		"accounts": true,
		"googleDrive": map[string]any{
			"configured":  s.config.GoogleConfigured(),
			"redirectUri": s.config.GoogleRedirectURL,
		},
		"maxDriveBytes": s.config.DriveMaxBytes,
		"devAuth":       s.config.DevAuth,
		"orchestration": map[string]any{
			"configured": s.config.N8NConfigured(),
			"callback":   s.config.PublicAPIURL + "/v1/orchestration/callback",
		},
		"youtube": map[string]any{
			"configured": s.config.YouTubeConfigured(),
		},
	})
}

func (s *Server) handleNotEmpty(w http.ResponseWriter, r *http.Request) {
	if r.Body != nil {
		_, _ = io.Copy(io.Discard, io.LimitReader(r.Body, 8<<10))
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, destination any, maxBytes int64) error {
	if r.Body == nil {
		return errors.New("request body is required")
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBytes))
	if err := decoder.Decode(destination); err != nil {
		return fmt.Errorf("invalid JSON body: %w", err)
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]any{"error": message})
}

func (s *Server) handleStatic(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	path := strings.TrimPrefix(filepath.Clean("/"+r.URL.Path), "/")
	full := filepath.Join(s.config.WebDist, path)
	info, err := os.Stat(full)
	if err == nil && !info.IsDir() {
		http.ServeFile(w, r, full)
		return
	}
	index := filepath.Join(s.config.WebDist, "index.html")
	if _, err := os.Stat(index); err != nil {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, index)
}

func (s *Server) handleNotImplemented(feature string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotImplemented, feature+" is not enabled on this server; the web app falls back to its on-device engine")
	}
}
