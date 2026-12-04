
import { useEffect } from "react";
import { ensureSeed } from "@/lib/db/seed";

/**
 * Auth pages live outside the app shell but still need IndexedDB opened and
 * legacy sample rows removed before the signup form reads the local profile.
 * Rendering children immediately keeps the form interactive while that runs.
 */
export function AuthBoot({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void ensureSeed();
  }, []);

  return <>{children}</>;
}
