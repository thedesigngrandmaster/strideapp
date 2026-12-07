import type { ThemePreference } from "@/lib/types";

export const THEME_STORAGE_KEY = "stride-theme";

const THEME_COLOR: Record<ThemePreference, string> = {
  "off-white": "#6A4C6E",
  "soft-dark": "#211D22",
};

export function normalizeTheme(value: unknown): ThemePreference {
  return value === "soft-dark" ? "soft-dark" : "off-white";
}

export function storedTheme(): ThemePreference {
  if (typeof window === "undefined") return "off-white";
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "off-white";
  }
}

export function applyTheme(theme: ThemePreference): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme === "soft-dark" ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable in private browsing; the in-memory theme still works.
  }
}
