import { useEffect } from "react";
import { useProfile } from "@/lib/hooks/use-profile";
import { applyTheme, normalizeTheme, storedTheme } from "@/lib/theme";

/**
 * Keeps the document theme in sync with the saved profile. The inline script
 * in index.html applies the last known theme before React starts, so there is
 * no flash of the wrong palette.
 */
export function ThemeSync() {
  const profile = useProfile();

  useEffect(() => {
    if (profile) {
      applyTheme(normalizeTheme(profile.theme));
      return;
    }
    if (profile === null) {
      applyTheme(storedTheme());
    }
  }, [profile]);

  return null;
}
