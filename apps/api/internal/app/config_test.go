package app

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadDotEnvFileDoesNotOverrideExistingEnv(t *testing.T) {
	const (
		existingKey = "STRIDE_TEST_DOTENV_EXISTING"
		newKey      = "STRIDE_TEST_DOTENV_NEW"
		quotedKey   = "STRIDE_TEST_DOTENV_QUOTED"
		exportedKey = "STRIDE_TEST_DOTENV_EXPORTED"
	)

	t.Setenv(existingKey, "from-env")
	for _, key := range []string{newKey, quotedKey, exportedKey} {
		key := key
		_ = os.Unsetenv(key)
		t.Cleanup(func() { _ = os.Unsetenv(key) })
	}

	path := filepath.Join(t.TempDir(), ".env")
	content := "# comment\n\n" +
		newKey + "=from-file\n" +
		quotedKey + "=\"hello world\"\n" +
		"export " + exportedKey + "=exported\n" +
		existingKey + "=from-file\n"
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}

	if err := loadDotEnvFile(path); err != nil {
		t.Fatal(err)
	}

	if got := os.Getenv(newKey); got != "from-file" {
		t.Fatalf("%s = %q, want from-file", newKey, got)
	}
	if got := os.Getenv(quotedKey); got != "hello world" {
		t.Fatalf("%s = %q, want hello world", quotedKey, got)
	}
	if got := os.Getenv(exportedKey); got != "exported" {
		t.Fatalf("%s = %q, want exported", exportedKey, got)
	}
	if got := os.Getenv(existingKey); got != "from-env" {
		t.Fatalf("%s = %q, want from-env", existingKey, got)
	}
}

func TestLoadDotEnvFindsLocalFile(t *testing.T) {
	const key = "STRIDE_TEST_DOTENV_DISCOVERY"
	_ = os.Unsetenv(key)
	t.Cleanup(func() { _ = os.Unsetenv(key) })

	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, ".env"), []byte(key+"=found\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Chdir(dir)

	loadDotEnv()

	if got := os.Getenv(key); got != "found" {
		t.Fatalf("%s = %q, want found", key, got)
	}
}
