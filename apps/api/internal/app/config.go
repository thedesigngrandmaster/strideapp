package app

import (
	"bufio"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const Version = "0.2.0"

type Config struct {
	Port               string
	DatabasePath       string
	SessionSecret      string
	SessionTTL         time.Duration
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	FrontendURL        string
	AllowedOrigins     []string
	CookieSecure       bool
	CookieSameSite     http.SameSite
	DevAuth            bool
	WebDist            string
	DriveMaxBytes      int64

	// n8n orchestration. Go remains the durable source of truth; n8n only
	// receives signed work requests and calls back with signed events.
	N8NBaseURL        string
	N8NWebhookBaseURL string
	N8NServiceToken   string
	N8NSharedSecret   string
	PublicAPIURL      string
	N8NTimeout        time.Duration

	// Optional external services handled by n8n in production. The API can
	// still expose a direct YouTube search for local/self-hosted installs.
	YouTubeAPIKey string
}

func LoadConfig() Config {
	loadDotEnv()
	cookieSameSite := http.SameSiteLaxMode
	switch strings.ToLower(getenv("COOKIE_SAME_SITE", "lax")) {
	case "none":
		cookieSameSite = http.SameSiteNoneMode
	case "strict":
		cookieSameSite = http.SameSiteStrictMode
	}

	frontendURL := strings.TrimRight(getenv("FRONTEND_URL", "http://localhost:3000"), "/")
	allowed := []string{
		frontendURL,
		"http://localhost:3000",
		"http://127.0.0.1:3000",
		"http://localhost:5173",
		"https://stride-tdg.vercel.app",
	}
	for _, origin := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		origin = strings.TrimRight(strings.TrimSpace(origin), "/")
		if origin != "" {
			allowed = append(allowed, origin)
		}
	}

	maxBytes := int64(30 * 1024 * 1024)
	if raw := os.Getenv("DRIVE_MAX_BYTES"); raw != "" {
		if value, err := strconv.ParseInt(raw, 10, 64); err == nil && value > 0 {
			maxBytes = value
		}
	}

	n8nBase := strings.TrimRight(strings.TrimSpace(os.Getenv("N8N_BASE_URL")), "/")
	n8nWebhookBase := strings.TrimRight(strings.TrimSpace(os.Getenv("N8N_WEBHOOK_BASE_URL")), "/")
	if n8nWebhookBase == "" && n8nBase != "" {
		n8nWebhookBase = n8nBase + "/webhook"
	}
	n8nTimeout := 12 * time.Second
	if raw := strings.TrimSpace(os.Getenv("N8N_TIMEOUT")); raw != "" {
		if value, err := time.ParseDuration(raw); err == nil && value > 0 {
			n8nTimeout = value
		}
	}

	secure := parseBool(os.Getenv("COOKIE_SECURE"), false)
	if cookieSameSite == http.SameSiteNoneMode {
		secure = true
	}

	secret := os.Getenv("SESSION_SECRET")
	if secret == "" {
		secret = "dev-only-change-this-session-secret"
		slog.Warn("SESSION_SECRET is not set; using an insecure development secret")
	}

	return Config{
		Port:               getenv("PORT", "8080"),
		DatabasePath:       getenv("DATABASE_PATH", filepath.Join("data", "stride.db")),
		SessionSecret:      secret,
		SessionTTL:         30 * 24 * time.Hour,
		GoogleClientID:     strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		GoogleClientSecret: strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET")),
		GoogleRedirectURL:  getenv("GOOGLE_REDIRECT_URL", "http://localhost:8080/v1/auth/google/callback"),
		FrontendURL:        frontendURL,
		AllowedOrigins:     dedupe(allowed),
		CookieSecure:       secure,
		CookieSameSite:     cookieSameSite,
		DevAuth:            parseBool(os.Getenv("DEV_AUTH"), false),
		WebDist:            strings.TrimSpace(os.Getenv("WEB_DIST")),
		DriveMaxBytes:      maxBytes,

		N8NBaseURL:        n8nBase,
		N8NWebhookBaseURL: n8nWebhookBase,
		N8NServiceToken:   strings.TrimSpace(os.Getenv("N8N_SERVICE_TOKEN")),
		N8NSharedSecret:   strings.TrimSpace(os.Getenv("N8N_SHARED_SECRET")),
		PublicAPIURL:      strings.TrimRight(getenv("PUBLIC_API_URL", "http://localhost:"+getenv("PORT", "8080")), "/"),
		N8NTimeout:        n8nTimeout,
		YouTubeAPIKey:     strings.TrimSpace(os.Getenv("YOUTUBE_API_KEY")),
	}
}

func (c Config) GoogleConfigured() bool {
	return c.GoogleClientID != "" && c.GoogleClientSecret != ""
}

func (c Config) N8NConfigured() bool {
	return c.N8NWebhookBaseURL != "" && c.N8NServiceToken != ""
}

func (c Config) YouTubeConfigured() bool {
	return c.YouTubeAPIKey != ""
}

func getenv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func parseBool(raw string, fallback bool) bool {
	if raw == "" {
		return fallback
	}
	value, err := strconv.ParseBool(raw)
	if err != nil {
		return fallback
	}
	return value
}

func dedupe(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimRight(strings.TrimSpace(value), "/")
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}

// loadDotEnv makes `go run ./cmd/stride-api` work from apps/api without a
// wrapper script. Existing environment variables always win, so production
// secrets injected by the host are never overwritten by a local .env file.
func loadDotEnv() {
	for _, path := range []string{".env", filepath.Join("apps", "api", ".env")} {
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			_ = loadDotEnvFile(path)
			return
		}
	}
}

func loadDotEnvFile(path string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.TrimSpace(value)
		if key == "" {
			continue
		}
		if len(value) >= 2 {
			if (value[0] == '"' && value[len(value)-1] == '"') ||
				(value[0] == '\'' && value[len(value)-1] == '\'') {
				value = value[1 : len(value)-1]
			}
		}
		if _, exists := os.LookupEnv(key); exists {
			continue
		}
		_ = os.Setenv(key, value)
	}
	return scanner.Err()
}
