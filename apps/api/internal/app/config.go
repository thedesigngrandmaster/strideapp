package app

import (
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
}

func LoadConfig() Config {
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
	}
}

func (c Config) GoogleConfigured() bool {
	return c.GoogleClientID != "" && c.GoogleClientSecret != ""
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
