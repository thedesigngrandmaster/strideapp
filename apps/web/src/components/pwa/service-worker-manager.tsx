
import { useEffect, useRef } from "react";
import { toast } from "sonner";

export function ServiceWorkerManager() {
  const refreshing = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    if (import.meta.env.DEV) {
      // Avoid a stale production worker fighting the dev server.
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => void registration.unregister());
      });
      return;
    }

    let cancelled = false;

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        if (cancelled) return;

        const promptUpdate = (worker: ServiceWorker) => {
          toast("A new version of StrideApp is ready", {
            description: "Reload when you are at a natural pause.",
            duration: 12_000,
            action: {
              label: "Reload",
              onClick: () => worker.postMessage({ type: "SKIP_WAITING" }),
            },
          });
        };

        if (registration.waiting) promptUpdate(registration.waiting);
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              promptUpdate(worker);
            }
          });
        });

        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (refreshing.current) return;
          refreshing.current = true;
          window.location.reload();
        });
      } catch {
        // A failed SW registration must never block the app.
      }
    };

    void register();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
