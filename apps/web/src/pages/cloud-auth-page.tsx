import { useEffect, useState } from "react";
import { Link, useRouter } from "@/lib/router";
import { AuthError, AuthNote } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Cloud, Loader2, ShieldCheck } from "@/components/icons";
import { api, apiBase } from "@/lib/api/client";
import { signInWithCloud } from "@/lib/auth";

export default function CloudAuthPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const finish = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("drive") === "error") {
        setError(
          params.get("message") ||
            "Google did not complete the sign-in. Check the OAuth client and redirect URI.",
        );
        return;
      }

      const rawBase = params.get("api");
      const base = rawBase && /^https?:\/\//i.test(rawBase) ? apiBase(rawBase) : apiBase();

      try {
        const me = await api.me(base);
        if (!me.user?.email) {
          throw new Error("The Stride API did not return an account email.");
        }
        const result = await signInWithCloud({
          email: me.user.email,
          name: me.user.name,
          backendUrl: base,
        });
        if (cancelled) return;
        router.replace(result.needsOnboarding ? "/onboarding/" : "/today/");
      } catch (signInError) {
        if (!cancelled) {
          setError(
            signInError instanceof Error
              ? signInError.message
              : "Could not finish signing in with Google.",
          );
        }
      }
    };

    void finish();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        <ShieldCheck className="size-3.5" />
        Stride Cloud
      </div>
      <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">
        {error ? "That sign-in did not finish." : "Signing you in…"}
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        {error
          ? "Your Google account was not connected to this browser. Nothing was changed."
          : "Verifying your Google account and preparing an offline copy of your study space."}
      </p>

      {error ? (
        <div className="mt-5 space-y-3">
          <AuthError>{error}</AuthError>
          <AuthNote>
            If this browser already has a local account with a different email, sign in
            with that password first, then connect Google from Settings.
          </AuthNote>
          <Button asChild className="w-full">
            <Link href="/login/">
              Back to sign in
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-primary-soft/40 p-4">
            <span className="grid size-10 place-items-center rounded-2xl bg-card text-primary shadow-sm">
              <Loader2 className="size-5 animate-spin" />
            </span>
            <div>
              <p className="flex items-center gap-1.5 text-[12px] font-medium">
                <Cloud className="size-3.5 text-primary" />
                Checking your cloud session
              </p>
              <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                This only takes a moment.
              </p>
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-2xl" />
          <Skeleton className="h-10 w-2/3 rounded-2xl" />
        </div>
      )}
    </div>
  );
}
