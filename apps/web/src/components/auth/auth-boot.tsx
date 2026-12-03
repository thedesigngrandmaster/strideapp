
import { useEffect } from "react";
import { ensureSeed } from "@/lib/db/seed";

/**
 * Auth pages live outside the app shell, but they still need the seeded demo
 * profile so the signup form can prefill and the demo library exists after the
 * first account is created. Rendering children immediately keeps the form
 * interactive while IndexedDB opens.
 */
export function AuthBoot({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void ensureSeed();
  }, []);

  return <>{children}</>;
}
