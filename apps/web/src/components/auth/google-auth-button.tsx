import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Cloud, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { api, apiBase } from "@/lib/api/client";
import {
  connectGoogleIdentity,
  isGoogleDriveConfigured,
  prepareGoogleDrive,
} from "@/lib/drive/google-drive";
import { useAuth } from "@/lib/hooks/use-auth";

/**
 * Runs Google Identity Services in a popup, exchanges the resulting access
 * token for a Stride Cloud session, then loads /auth/cloud to adopt the
 * account locally. This avoids the OAuth redirect-URI requirement entirely.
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

  useEffect(() => {
    if (isGoogleDriveConfigured()) void prepareGoogleDrive().catch(() => {});
  }, []);

  const start = async () => {
    const base = apiBase(auth.profile?.backendUrl);
    if (!isGoogleDriveConfigured()) {
      toast.error("Google sign-in is unavailable", {
        description:
          "This build is missing its public Google client ID. Set VITE_GOOGLE_CLIENT_ID and redeploy.",
      });
      return;
    }

    setBusy(true);
    try {
      const token = await connectGoogleIdentity();
      await api.googleToken(base, {
        access_token: token.accessToken,
        expires_in: token.expiresIn,
        scope: token.scope,
        token_type: "Bearer",
        mode: "signin",
      });
      const redirect = `${window.location.origin}/auth/cloud?api=${encodeURIComponent(base)}`;
      window.location.assign(redirect);
    } catch (error) {
      setBusy(false);
      toast.error("Google sign-in is unavailable", {
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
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
