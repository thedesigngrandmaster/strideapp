
import { useEffect, useRef, useState } from "react";
import { ensureSeed } from "@/lib/db/seed";
import { getProfile, requestPersistentStorage, updateProfile } from "@/lib/db/repositories";
import { backupCloudNow } from "@/lib/sync/cloud";
import { flushOutbox } from "@/lib/sync/engine";
import { startReminderLoop } from "@/lib/notifications";

export function AppBoot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const booted = useRef(false);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;

    const boot = async () => {
      try {
        await ensureSeed();
        setReady(true);

        const persisted = await requestPersistentStorage();
        const profile = await getProfile();
        if (profile && profile.storagePersisted !== persisted) {
          await updateProfile({ storagePersisted: persisted });
        }
      } catch (bootError) {
        setError(
          bootError instanceof Error
            ? bootError.message
            : "StrideApp could not open its local database.",
        );
      }
    };

    void boot();
  }, []);

  useEffect(() => {
    if (!ready) return;

    const run = async () => {
      const profile = await getProfile();
      if (!profile) return;
      await flushOutbox(profile);
      await backupCloudNow(profile);
    };

    const onOnline = () => void run();
    const onVisible = () => {
      // Also try a final cloud snapshot when the tab is hidden or closed.
      void run();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "FLUSH_OUTBOX") void run();
    };

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const interval = window.setInterval(() => void run(), 60_000);
    void run();

    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      window.clearInterval(interval);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const stop = startReminderLoop(getProfile);
    return () => stop();
  }, [ready]);

  if (error) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background p-6">
        <div className="card-soft max-w-md p-7 text-center">
          <h1 className="text-2xl">StrideApp needs local storage</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The app could not open IndexedDB. Try a normal (non-private) window, allow site data,
            and reload.
          </p>
          <p className="mt-3 rounded-2xl bg-coral-soft px-3 py-2 text-xs text-destructive">
            {error}
          </p>
          <button
            className="mt-5 rounded-full bg-primary px-5 py-2.5 font-display text-sm text-primary-foreground"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      {!ready && (
        <div
          className="fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden bg-primary/15"
          aria-hidden="true"
        >
          <div className="h-full w-1/3 animate-[boot-slide_1.1s_ease-in-out_infinite] rounded-full bg-primary" />
        </div>
      )}
      {children}
    </>
  );
}
