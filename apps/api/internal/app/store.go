package app

import (
	"bytes"
	"compress/gzip"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var ErrNotFound = errors.New("not found")
var ErrEmailTaken = errors.New("an account with that email already exists")

type User struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	Name        string `json:"name"`
	CreatedAt   string `json:"createdAt"`
	HasPassword bool   `json:"hasPassword"`
}

type DriveCredential struct {
	AccessToken  string
	RefreshToken string
	ExpiresAt    int64
	Scope        string
	TokenType    string
}

type OAuthState struct {
	UserID   string
	Redirect string
}

type SnapshotMeta struct {
	Exists    bool   `json:"exists"`
	UpdatedAt string `json:"updatedAt,omitempty"`
	Bytes     int64  `json:"bytes"`
}

type OrchestrationJob struct {
	ID        string          `json:"id"`
	Workflow  string          `json:"workflow"`
	Event     string          `json:"event"`
	Status    string          `json:"status"`
	Payload   json.RawMessage `json:"payload,omitempty"`
	Result    json.RawMessage `json:"result,omitempty"`
	Error     string          `json:"error,omitempty"`
	CreatedAt string          `json:"createdAt"`
	UpdatedAt string          `json:"updatedAt"`
}

type SyncEvent struct {
	ID        string          `json:"id"`
	Type      string          `json:"type"`
	Payload   json.RawMessage `json:"payload"`
	Source    string          `json:"source"`
	CreatedAt string          `json:"createdAt"`
}

type UserSnapshot struct {
	User      User
	Payload   []byte
	UpdatedAt string
}

type Store struct {
	db    *sql.DB
	box   *SecureBox
	path  string
	clock func() time.Time
}

func OpenStore(path, secret string) (*Store, error) {
	if dir := filepath.Dir(path); dir != "." && dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("create database directory: %w", err)
		}
	}

	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	store := &Store{
		db:    db,
		box:   NewSecureBox(secret),
		path:  path,
		clock: time.Now,
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := store.migrate(ctx); err != nil {
		_ = db.Close()
		return nil, err
	}
	return store, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

func (s *Store) migrate(ctx context.Context) error {
	statements := []string{
		`PRAGMA journal_mode = WAL`,
		`PRAGMA busy_timeout = 5000`,
		`PRAGMA foreign_keys = ON`,
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			email TEXT NOT NULL UNIQUE,
			name TEXT NOT NULL,
			password_salt TEXT NOT NULL DEFAULT '',
			password_hash TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS sessions (
			token_hash TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			expires_at INTEGER NOT NULL,
			created_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
		`CREATE TABLE IF NOT EXISTS oauth_states (
			state TEXT PRIMARY KEY,
			user_id TEXT,
			redirect TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			expires_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS drive_tokens (
			user_id TEXT PRIMARY KEY,
			access_token TEXT NOT NULL,
			refresh_token TEXT NOT NULL DEFAULT '',
			expires_at INTEGER NOT NULL,
			scope TEXT NOT NULL DEFAULT '',
			token_type TEXT NOT NULL DEFAULT 'Bearer',
			updated_at INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS study_snapshots (
			user_id TEXT PRIMARY KEY,
			payload BLOB NOT NULL,
			updated_at TEXT NOT NULL,
			bytes INTEGER NOT NULL,
			FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS orchestration_jobs (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			workflow TEXT NOT NULL,
			event TEXT NOT NULL,
			status TEXT NOT NULL,
			payload TEXT NOT NULL DEFAULT '{}',
			result TEXT NOT NULL DEFAULT '{}',
			error TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_user ON orchestration_jobs(user_id, created_at)`,
		`CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_status ON orchestration_jobs(status)`,
		`CREATE TABLE IF NOT EXISTS sync_events (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			type TEXT NOT NULL,
			payload TEXT NOT NULL DEFAULT '{}',
			source TEXT NOT NULL DEFAULT 'n8n',
			created_at TEXT NOT NULL,
			delivered_at TEXT NOT NULL DEFAULT '',
			FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_sync_events_user ON sync_events(user_id, created_at)`,
		`CREATE INDEX IF NOT EXISTS idx_sync_events_pending ON sync_events(user_id, delivered_at)`,
		`CREATE TABLE IF NOT EXISTS callback_receipts (
			key TEXT PRIMARY KEY,
			created_at TEXT NOT NULL
		)`,
	}
	for _, statement := range statements {
		if _, err := s.db.ExecContext(ctx, statement); err != nil {
			return fmt.Errorf("migrate: %w", err)
		}
	}
	return nil
}

func (s *Store) UpsertGoogleUser(ctx context.Context, email, name string) (User, error) {
	email = normalizeEmail(email)
	if email == "" {
		return User{}, errors.New("Google account did not return an email address")
	}
	if strings.TrimSpace(name) == "" {
		name = strings.Split(email, "@")[0]
	}
	id, err := randomToken(12)
	if err != nil {
		return User{}, err
	}
	now := s.clock().UTC().Format(time.RFC3339)
	row := s.db.QueryRowContext(ctx,
		`INSERT INTO users (id, email, name, created_at)
		 VALUES (?, ?, ?, ?)
		 ON CONFLICT(email) DO UPDATE SET name = excluded.name
		 RETURNING id, email, name, created_at, password_hash <> ''`,
		"usr_"+id, email, name, now,
	)
	return scanUser(row)
}

func (s *Store) CreatePasswordUser(ctx context.Context, email, name, password string) (User, error) {
	email = normalizeEmail(email)
	if strings.TrimSpace(name) == "" {
		name = strings.Split(email, "@")[0]
	}
	salt, hash, err := hashPassword(password)
	if err != nil {
		return User{}, err
	}
	id, err := randomToken(12)
	if err != nil {
		return User{}, err
	}
	now := s.clock().UTC().Format(time.RFC3339)
	row := s.db.QueryRowContext(ctx,
		`INSERT INTO users (id, email, name, password_salt, password_hash, created_at)
		 VALUES (?, ?, ?, ?, ?, ?)
		 RETURNING id, email, name, created_at, password_hash <> ''`,
		"usr_"+id, email, name, salt, hash, now,
	)
	user, err := scanUser(row)
	if err != nil && strings.Contains(strings.ToLower(err.Error()), "unique") {
		return User{}, ErrEmailTaken
	}
	return user, err
}

func scanUser(row *sql.Row) (User, error) {
	var user User
	var hasPassword bool
	err := row.Scan(&user.ID, &user.Email, &user.Name, &user.CreatedAt, &hasPassword)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	if err != nil {
		return User{}, err
	}
	user.HasPassword = hasPassword
	return user, nil
}

func (s *Store) GetUserByEmail(ctx context.Context, email string) (User, string, error) {
	email = normalizeEmail(email)
	var user User
	var hasPassword bool
	var salt, hash string
	err := s.db.QueryRowContext(ctx,
		`SELECT id, email, name, created_at, password_hash <> '', password_salt, password_hash
		 FROM users WHERE email = ?`, email,
	).Scan(&user.ID, &user.Email, &user.Name, &user.CreatedAt, &hasPassword, &salt, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, "", ErrNotFound
	}
	if err != nil {
		return User{}, "", err
	}
	user.HasPassword = hasPassword
	return user, salt + ":" + hash, nil
}

func (s *Store) GetUserByID(ctx context.Context, id string) (User, error) {
	var user User
	var hasPassword bool
	err := s.db.QueryRowContext(ctx,
		`SELECT id, email, name, created_at, password_hash <> '' FROM users WHERE id = ?`, id,
	).Scan(&user.ID, &user.Email, &user.Name, &user.CreatedAt, &hasPassword)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	user.HasPassword = hasPassword
	return user, err
}

func (s *Store) CheckPassword(ctx context.Context, email, password string) (User, error) {
	user, passwordField, err := s.GetUserByEmail(ctx, email)
	if err != nil {
		return User{}, err
	}
	parts := strings.SplitN(passwordField, ":", 2)
	if len(parts) != 2 || parts[1] == "" {
		return User{}, errors.New("this account does not have a password; sign in with Google")
	}
	if !verifyPassword(password, parts[0], parts[1]) {
		return User{}, errors.New("email or password is incorrect")
	}
	return user, nil
}

func (s *Store) CreateSession(ctx context.Context, userID string, ttl time.Duration) (string, time.Time, error) {
	token, err := randomToken(32)
	if err != nil {
		return "", time.Time{}, err
	}
	now := s.clock()
	expires := now.Add(ttl)
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
		tokenHash(token), userID, expires.Unix(), now.Unix(),
	)
	if err != nil {
		return "", time.Time{}, err
	}
	return token, expires, nil
}

func (s *Store) UserFromSession(ctx context.Context, rawToken string) (User, error) {
	if rawToken == "" {
		return User{}, ErrNotFound
	}
	var user User
	var hasPassword bool
	var expiresAt int64
	err := s.db.QueryRowContext(ctx,
		`SELECT u.id, u.email, u.name, u.created_at, u.password_hash <> '', s.expires_at
		 FROM sessions s JOIN users u ON u.id = s.user_id
		 WHERE s.token_hash = ?`, tokenHash(rawToken),
	).Scan(&user.ID, &user.Email, &user.Name, &user.CreatedAt, &hasPassword, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	if err != nil {
		return User{}, err
	}
	if expiresAt <= s.clock().Unix() {
		_, _ = s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, tokenHash(rawToken))
		return User{}, ErrNotFound
	}
	user.HasPassword = hasPassword
	return user, nil
}

func (s *Store) DeleteSession(ctx context.Context, rawToken string) error {
	if rawToken == "" {
		return nil
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, tokenHash(rawToken))
	return err
}

func (s *Store) SaveDriveCredential(ctx context.Context, userID string, credential DriveCredential) error {
	access, err := s.box.Encrypt([]byte(credential.AccessToken))
	if err != nil {
		return err
	}
	refresh := ""
	if credential.RefreshToken != "" {
		refresh, err = s.box.Encrypt([]byte(credential.RefreshToken))
		if err != nil {
			return err
		}
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO drive_tokens (user_id, access_token, refresh_token, expires_at, scope, token_type, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(user_id) DO UPDATE SET
		   access_token = excluded.access_token,
		   refresh_token = CASE WHEN excluded.refresh_token <> '' THEN excluded.refresh_token ELSE drive_tokens.refresh_token END,
		   expires_at = excluded.expires_at,
		   scope = excluded.scope,
		   token_type = excluded.token_type,
		   updated_at = excluded.updated_at`,
		userID, access, refresh, credential.ExpiresAt, credential.Scope, credential.TokenType, s.clock().Unix(),
	)
	return err
}

func (s *Store) GetDriveCredential(ctx context.Context, userID string) (DriveCredential, error) {
	var access, refresh string
	var credential DriveCredential
	err := s.db.QueryRowContext(ctx,
		`SELECT access_token, refresh_token, expires_at, scope, token_type
		 FROM drive_tokens WHERE user_id = ?`, userID,
	).Scan(&access, &refresh, &credential.ExpiresAt, &credential.Scope, &credential.TokenType)
	if errors.Is(err, sql.ErrNoRows) {
		return DriveCredential{}, ErrNotFound
	}
	if err != nil {
		return DriveCredential{}, err
	}
	accessBytes, err := s.box.Decrypt(access)
	if err != nil {
		return DriveCredential{}, err
	}
	credential.AccessToken = string(accessBytes)
	if refresh != "" {
		refreshBytes, err := s.box.Decrypt(refresh)
		if err != nil {
			return DriveCredential{}, err
		}
		credential.RefreshToken = string(refreshBytes)
	}
	if credential.TokenType == "" {
		credential.TokenType = "Bearer"
	}
	return credential, nil
}

func (s *Store) DeleteDriveCredential(ctx context.Context, userID string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM drive_tokens WHERE user_id = ?`, userID)
	return err
}

func (s *Store) CreateOAuthState(ctx context.Context, userID, redirect string) (string, error) {
	state, err := randomToken(24)
	if err != nil {
		return "", err
	}
	now := s.clock()
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO oauth_states (state, user_id, redirect, created_at, expires_at)
		 VALUES (?, NULLIF(?, ''), ?, ?, ?)`,
		state, userID, redirect, now.Unix(), now.Add(10*time.Minute).Unix(),
	)
	return state, err
}

func (s *Store) ConsumeOAuthState(ctx context.Context, state string) (OAuthState, error) {
	var userID sql.NullString
	var redirect string
	var expiresAt int64
	err := s.db.QueryRowContext(ctx,
		`SELECT user_id, redirect, expires_at FROM oauth_states WHERE state = ?`, state,
	).Scan(&userID, &redirect, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return OAuthState{}, ErrNotFound
	}
	if err != nil {
		return OAuthState{}, err
	}
	_, _ = s.db.ExecContext(ctx, `DELETE FROM oauth_states WHERE state = ?`, state)
	if expiresAt <= s.clock().Unix() {
		return OAuthState{}, errors.New("OAuth state expired")
	}
	return OAuthState{UserID: userID.String, Redirect: redirect}, nil
}

func (s *Store) SaveSnapshot(ctx context.Context, userID string, payload []byte) (SnapshotMeta, error) {
	compressed, err := gzipBytes(payload)
	if err != nil {
		return SnapshotMeta{}, err
	}
	updatedAt := s.clock().UTC().Format(time.RFC3339)
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO study_snapshots (user_id, payload, updated_at, bytes)
		 VALUES (?, ?, ?, ?)
		 ON CONFLICT(user_id) DO UPDATE SET
		   payload = excluded.payload, updated_at = excluded.updated_at, bytes = excluded.bytes`,
		userID, compressed, updatedAt, len(payload),
	)
	if err != nil {
		return SnapshotMeta{}, err
	}
	return SnapshotMeta{Exists: true, UpdatedAt: updatedAt, Bytes: int64(len(payload))}, nil
}

func (s *Store) GetSnapshot(ctx context.Context, userID string) ([]byte, SnapshotMeta, error) {
	var compressed []byte
	var updatedAt string
	var bytesCount int64
	err := s.db.QueryRowContext(ctx,
		`SELECT payload, updated_at, bytes FROM study_snapshots WHERE user_id = ?`, userID,
	).Scan(&compressed, &updatedAt, &bytesCount)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, SnapshotMeta{}, ErrNotFound
	}
	if err != nil {
		return nil, SnapshotMeta{}, err
	}
	payload, err := gunzipBytes(compressed)
	if err != nil {
		return nil, SnapshotMeta{}, err
	}
	return payload, SnapshotMeta{Exists: true, UpdatedAt: updatedAt, Bytes: bytesCount}, nil
}

func (s *Store) GetSnapshotMeta(ctx context.Context, userID string) (SnapshotMeta, error) {
	var updatedAt string
	var bytesCount int64
	err := s.db.QueryRowContext(ctx,
		`SELECT updated_at, bytes FROM study_snapshots WHERE user_id = ?`, userID,
	).Scan(&updatedAt, &bytesCount)
	if errors.Is(err, sql.ErrNoRows) {
		return SnapshotMeta{}, nil
	}
	if err != nil {
		return SnapshotMeta{}, err
	}
	return SnapshotMeta{Exists: true, UpdatedAt: updatedAt, Bytes: bytesCount}, nil
}

func (s *Store) CreateOrchestrationJob(ctx context.Context, userID, workflow, event string, payload []byte) (OrchestrationJob, error) {
	id, err := randomToken(12)
	if err != nil {
		return OrchestrationJob{}, err
	}
	if len(payload) == 0 || !json.Valid(payload) {
		payload = []byte(`{}`)
	}
	now := s.clock().UTC().Format(time.RFC3339)
	job := OrchestrationJob{
		ID:        "job_" + id,
		Workflow:  workflow,
		Event:     event,
		Status:    "queued",
		Payload:   json.RawMessage(payload),
		Result:    json.RawMessage(`{}`),
		CreatedAt: now,
		UpdatedAt: now,
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO orchestration_jobs (id, user_id, workflow, event, status, payload, result, error, created_at, updated_at)
		 VALUES (?, ?, ?, ?, 'queued', ?, '{}', '', ?, ?)`,
		job.ID, userID, workflow, event, string(payload), now, now,
	)
	if err != nil {
		return OrchestrationJob{}, err
	}
	return job, nil
}

func (s *Store) UpdateOrchestrationJob(ctx context.Context, userID, jobID, status string, result []byte, jobErr string) (OrchestrationJob, error) {
	if len(result) == 0 || !json.Valid(result) {
		result = []byte(`{}`)
	}
	if status == "" {
		status = "completed"
	}
	now := s.clock().UTC().Format(time.RFC3339)
	row := s.db.QueryRowContext(ctx,
		`UPDATE orchestration_jobs
		 SET status = ?, result = ?, error = ?, updated_at = ?
		 WHERE id = ? AND user_id = ?
		 RETURNING id, workflow, event, status, payload, result, error, created_at, updated_at`,
		status, string(result), jobErr, now, jobID, userID,
	)
	return scanOrchestrationJob(row)
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanOrchestrationJob(row rowScanner) (OrchestrationJob, error) {
	var job OrchestrationJob
	var payload, result []byte
	err := row.Scan(&job.ID, &job.Workflow, &job.Event, &job.Status, &payload, &result, &job.Error, &job.CreatedAt, &job.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return OrchestrationJob{}, ErrNotFound
	}
	if err != nil {
		return OrchestrationJob{}, err
	}
	job.Payload = json.RawMessage(emptyJSONObject(payload))
	job.Result = json.RawMessage(emptyJSONObject(result))
	return job, nil
}

func (s *Store) GetOrchestrationJob(ctx context.Context, userID, jobID string) (OrchestrationJob, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT id, workflow, event, status, payload, result, error, created_at, updated_at
		 FROM orchestration_jobs WHERE id = ? AND user_id = ?`,
		jobID, userID,
	)
	return scanOrchestrationJob(row)
}

func (s *Store) GetOrchestrationJobByID(ctx context.Context, jobID string) (OrchestrationJob, string, error) {
	var userID string
	var job OrchestrationJob
	var payload, result []byte
	err := s.db.QueryRowContext(ctx,
		`SELECT id, workflow, event, status, payload, result, error, created_at, updated_at, user_id
		 FROM orchestration_jobs WHERE id = ?`,
		jobID,
	).Scan(&job.ID, &job.Workflow, &job.Event, &job.Status, &payload, &result, &job.Error, &job.CreatedAt, &job.UpdatedAt, &userID)
	if errors.Is(err, sql.ErrNoRows) {
		return OrchestrationJob{}, "", ErrNotFound
	}
	if err != nil {
		return OrchestrationJob{}, "", err
	}
	job.Payload = json.RawMessage(emptyJSONObject(payload))
	job.Result = json.RawMessage(emptyJSONObject(result))
	return job, userID, nil
}

func (s *Store) ListOrchestrationJobs(ctx context.Context, userID string, limit int) ([]OrchestrationJob, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, workflow, event, status, payload, result, error, created_at, updated_at
		 FROM orchestration_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
		userID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	jobs := make([]OrchestrationJob, 0)
	for rows.Next() {
		job, err := scanOrchestrationJob(rows)
		if err != nil {
			return nil, err
		}
		jobs = append(jobs, job)
	}
	return jobs, rows.Err()
}

func (s *Store) AppendSyncEvent(ctx context.Context, userID, eventType string, payload []byte, source string) (SyncEvent, error) {
	id, err := randomToken(12)
	if err != nil {
		return SyncEvent{}, err
	}
	if strings.TrimSpace(eventType) == "" {
		eventType = "orchestration.callback"
	}
	if strings.TrimSpace(source) == "" {
		source = "n8n"
	}
	if len(payload) == 0 || !json.Valid(payload) {
		payload = []byte(`{}`)
	}
	event := SyncEvent{
		ID:        "evt_" + id,
		Type:      eventType,
		Payload:   json.RawMessage(payload),
		Source:    source,
		CreatedAt: s.clock().UTC().Format(time.RFC3339),
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO sync_events (id, user_id, type, payload, source, created_at, delivered_at)
		 VALUES (?, ?, ?, ?, ?, ?, '')`,
		event.ID, userID, event.Type, string(payload), event.Source, event.CreatedAt,
	)
	if err != nil {
		return SyncEvent{}, err
	}
	return event, nil
}

func (s *Store) PullSyncEvents(ctx context.Context, userID, since string, limit int) ([]SyncEvent, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	query := `SELECT id, type, payload, source, created_at
		FROM sync_events
		WHERE user_id = ? AND delivered_at = ''`
	args := []any{userID}
	if since != "" {
		query += ` AND created_at > ?`
		args = append(args, since)
	}
	query += ` ORDER BY created_at ASC LIMIT ?`
	args = append(args, limit)

	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	events := make([]SyncEvent, 0)
	for rows.Next() {
		var event SyncEvent
		var payload []byte
		if err := rows.Scan(&event.ID, &event.Type, &payload, &event.Source, &event.CreatedAt); err != nil {
			return nil, err
		}
		event.Payload = json.RawMessage(emptyJSONObject(payload))
		events = append(events, event)
	}
	return events, rows.Err()
}

func (s *Store) AcknowledgeSyncEvents(ctx context.Context, userID string, ids []string) (int, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	if len(ids) > 200 {
		ids = ids[:200]
	}
	placeholders := strings.TrimRight(strings.Repeat("?,", len(ids)), ",")
	args := make([]any, 0, len(ids)+2)
	args = append(args, s.clock().UTC().Format(time.RFC3339), userID)
	for _, id := range ids {
		args = append(args, id)
	}
	result, err := s.db.ExecContext(ctx,
		`UPDATE sync_events SET delivered_at = ? WHERE user_id = ? AND id IN (`+placeholders+`)`,
		args...,
	)
	if err != nil {
		return 0, err
	}
	affected, _ := result.RowsAffected()
	return int(affected), nil
}

// ClaimCallbackReceipt makes callback handling idempotent. A repeated n8n
// retry with the same event key returns the previous success instead of
// appending duplicate notifications or adaptive updates.
func (s *Store) ClaimCallbackReceipt(ctx context.Context, key string) (bool, error) {
	if strings.TrimSpace(key) == "" {
		return true, nil
	}
	result, err := s.db.ExecContext(ctx,
		`INSERT INTO callback_receipts (key, created_at) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`,
		key, s.clock().UTC().Format(time.RFC3339),
	)
	if err != nil {
		return false, err
	}
	affected, _ := result.RowsAffected()
	return affected > 0, nil
}

func (s *Store) ReleaseCallbackReceipt(ctx context.Context, key string) {
	if strings.TrimSpace(key) == "" {
		return
	}
	_, _ = s.db.ExecContext(ctx, `DELETE FROM callback_receipts WHERE key = ?`, key)
}

func (s *Store) ListUserSnapshots(ctx context.Context) ([]UserSnapshot, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT u.id, u.email, u.name, u.created_at, u.password_hash <> '', s.payload, s.updated_at
		 FROM users u JOIN study_snapshots s ON s.user_id = u.id
		 ORDER BY s.updated_at DESC`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	snapshots := make([]UserSnapshot, 0)
	for rows.Next() {
		var snapshot UserSnapshot
		var compressed []byte
		if err := rows.Scan(
			&snapshot.User.ID,
			&snapshot.User.Email,
			&snapshot.User.Name,
			&snapshot.User.CreatedAt,
			&snapshot.User.HasPassword,
			&compressed,
			&snapshot.UpdatedAt,
		); err != nil {
			return nil, err
		}
		payload, err := gunzipBytes(compressed)
		if err != nil {
			continue
		}
		snapshot.Payload = payload
		snapshots = append(snapshots, snapshot)
	}
	return snapshots, rows.Err()
}

func emptyJSONObject(payload []byte) []byte {
	if len(payload) == 0 || !json.Valid(payload) {
		return []byte(`{}`)
	}
	return payload
}

func gzipBytes(payload []byte) ([]byte, error) {
	var buffer bytes.Buffer
	writer := gzip.NewWriter(&buffer)
	if _, err := writer.Write(payload); err != nil {
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	return buffer.Bytes(), nil
}

func gunzipBytes(payload []byte) ([]byte, error) {
	reader, err := gzip.NewReader(bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	defer reader.Close()
	return io.ReadAll(reader)
}
