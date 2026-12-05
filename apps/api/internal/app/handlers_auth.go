package app

import (
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"strings"
)

var emailPattern = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type credentialsRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var payload credentialsRequest
	if err := decodeJSON(w, r, &payload, maxJSONBody); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	email := normalizeEmail(payload.Email)
	name := strings.TrimSpace(payload.Name)
	if !emailPattern.MatchString(email) {
		writeError(w, http.StatusBadRequest, "Enter a valid email address")
		return
	}
	if len(payload.Password) < 8 {
		writeError(w, http.StatusBadRequest, "Use at least 8 characters for your password")
		return
	}
	if name == "" {
		name = strings.Split(email, "@")[0]
	}

	user, err := s.store.CreatePasswordUser(r.Context(), email, name, payload.Password)
	if errors.Is(err, ErrEmailTaken) {
		writeError(w, http.StatusConflict, "An account with that email already exists. Sign in instead.")
		return
	}
	if err != nil {
		s.logger.Error("create account", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not create the account")
		return
	}
	if err := s.createSession(w, r, user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "Account created, but sign-in failed")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "user": user})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var payload credentialsRequest
	if err := decodeJSON(w, r, &payload, maxJSONBody); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	email := normalizeEmail(payload.Email)
	if email == "" || payload.Password == "" {
		writeError(w, http.StatusBadRequest, "Enter your email and password")
		return
	}
	user, err := s.store.CheckPassword(r.Context(), email, payload.Password)
	if err != nil {
		writeError(w, http.StatusUnauthorized, err.Error())
		return
	}
	if err := s.createSession(w, r, user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not sign in")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": user})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookieName); err == nil {
		_ = s.store.DeleteSession(r.Context(), cookie.Value)
	}
	s.clearSessionCookie(w)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleDevLogin(w http.ResponseWriter, r *http.Request) {
	if !s.config.DevAuth {
		writeError(w, http.StatusNotFound, "Dev sign-in is disabled")
		return
	}
	var payload credentialsRequest
	_ = decodeJSON(w, r, &payload, maxJSONBody)
	email := normalizeEmail(payload.Email)
	if email == "" {
		email = "dev@stride.local"
	}
	name := strings.TrimSpace(payload.Name)
	if name == "" {
		name = "Dev Student"
	}
	user, err := s.store.UpsertGoogleUser(r.Context(), email, name)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	if err := s.createSession(w, r, user.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create a dev session")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": user})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":             true,
		"version":        Version,
		"driveConnected": s.google.DriveConnected(r.Context(), user.ID),
		"hasPassword":    user.HasPassword,
		"user": map[string]any{
			"id":    user.ID,
			"name":  user.Name,
			"email": user.Email,
		},
	})
}

func (s *Server) handleGoogleStart(w http.ResponseWriter, r *http.Request) {
	if !s.config.GoogleConfigured() {
		writeError(w, http.StatusServiceUnavailable,
			"Google sign-in is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.")
		return
	}
	redirect := s.safeRedirect(r.URL.Query().Get("redirect"))
	userID := ""
	if r.URL.Query().Get("switch") != "1" {
		if user, ok := r.Context().Value(userContextKey).(User); ok {
			userID = user.ID
		}
	}
	state, err := s.store.CreateOAuthState(r.Context(), userID, redirect)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not start Google sign-in")
		return
	}
	http.Redirect(w, r, s.google.AuthURL(state), http.StatusFound)
}

func (s *Server) handleGoogleCallback(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	if message := query.Get("error"); message != "" {
		s.redirectOAuthError(w, r, message)
		return
	}
	state := query.Get("state")
	code := query.Get("code")
	if state == "" || code == "" {
		s.redirectOAuthError(w, r, "Google did not return an authorization code")
		return
	}
	oauthState, err := s.store.ConsumeOAuthState(r.Context(), state)
	if err != nil {
		s.redirectOAuthError(w, r, "This Google sign-in link expired. Try again.")
		return
	}
	token, err := s.google.ExchangeCode(r.Context(), code)
	if err != nil {
		s.logger.Error("exchange Google code", "error", err)
		s.redirectOAuthError(w, r, "Google sign-in could not be completed")
		return
	}
	info, err := s.google.UserInfo(r.Context(), token.AccessToken)
	if err != nil {
		s.logger.Error("load Google user", "error", err)
		s.redirectOAuthError(w, r, "Could not read the Google account")
		return
	}

	var user User
	if oauthState.UserID != "" {
		user, err = s.store.GetUserByID(r.Context(), oauthState.UserID)
	}
	if user.ID == "" || err != nil {
		user, err = s.store.UpsertGoogleUser(r.Context(), info.Email, info.Name)
	}
	if err != nil {
		s.logger.Error("upsert Google user", "error", err)
		s.redirectOAuthError(w, r, "Could not create or find the account")
		return
	}
	if err := s.google.SaveCredential(r.Context(), user.ID, token); err != nil {
		s.logger.Error("save Drive credential", "error", err)
		s.redirectOAuthError(w, r, "Could not save Google Drive access")
		return
	}
	if err := s.createSession(w, r, user.ID); err != nil {
		s.redirectOAuthError(w, r, "Signed in, but could not create a session")
		return
	}
	http.Redirect(w, r, addQuery(oauthState.Redirect, "drive", "connected"), http.StatusFound)
}

func (s *Server) redirectOAuthError(w http.ResponseWriter, r *http.Request, message string) {
	target := s.safeRedirect(r.URL.Query().Get("redirect"))
	target = addQuery(target, "drive", "error")
	target = addQuery(target, "message", message)
	http.Redirect(w, r, target, http.StatusFound)
}

func (s *Server) safeRedirect(raw string) string {
	fallback := s.config.FrontendURL + "/library/"
	if raw == "" {
		return fallback
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		return fallback
	}
	if parsed.IsAbs() {
		origin := parsed.Scheme + "://" + parsed.Host
		if _, ok := s.allowedSet[strings.TrimRight(origin, "/")]; ok {
			return raw
		}
		return fallback
	}
	if strings.HasPrefix(raw, "/") {
		return s.config.FrontendURL + raw
	}
	return fallback
}

func addQuery(raw, key, value string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	query := parsed.Query()
	query.Set(key, value)
	parsed.RawQuery = query.Encode()
	return parsed.String()
}
