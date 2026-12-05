package app

import (
	"bytes"
	"compress/gzip"
	"context"
	"database/sql"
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
