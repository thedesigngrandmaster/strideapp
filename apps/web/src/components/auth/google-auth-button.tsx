import { useState } from "react";
import { toast } from "sonner";
import { Cloud, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { api, apiBase } from "@/lib/api/client";
import { useAuth } from "@/lib/hooks/use-auth";

/**
 * Starts the server-side OAuth flow and returns to /auth/cloud, which turns
 * the verified Google session into a local offline profile.
 */
export function GoogleAuthButton({
  label = "Continue with Google",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    const base = apiBase(auth.profile?.backendUrl);
    setBusy(true);
    try {
      await api.health(base);
      let configured = true;
      try {
        const config = await api.config(base);
        configured = config.googleDrive.configured;
      } catch {
        // Older API builds may not expose config. Let the start endpoint decide.
      }
      if (!configured) {
        throw new Error(
          "Google sign-in is not configured on Stride Cloud yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the deployment.",
        );
      }
      const redirect = `${window.location.origin}/auth/cloud?api=${encodeURIComponent(base)}`;
      window.location.href = `${base}/v1/auth/google/start?switch=1&redirect=${encodeURIComponent(
        redirect,
      )}`;
    } catch (error) {
      setBusy(false);
      toast.error("Google sign-in is unavailable", {
        description:
          error instanceof Error
            ? error.message
            : "Check the API URL and try again.",
      });
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      className={className ?? "w-full"}
      onClick={() => void start()}
      disabled={busy || auth.loading}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Cloud className="size-4" />}
      {busy ? "Opening Google…" : label}
    </Button>
  );
}
