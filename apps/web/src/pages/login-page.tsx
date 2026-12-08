
import { useEffect, useState } from "react";
import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { ArrowRight, Loader2, Lock, Mail, ShieldCheck } from "@/components/icons";
import { AuthError, AuthField, AuthNote } from "@/components/auth/auth-field";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/lib/auth";
import { useAuth } from "@/lib/hooks/use-auth";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (auth.profile?.email && !email) setEmail(auth.profile.email);
  }, [auth.profile?.email, email]);

  useEffect(() => {
    if (auth.loading) return;
    if (auth.authenticated) {
      router.replace("/today/");
    } else if (auth.needsOnboarding) {
      router.replace("/onboarding/");
    }
  }, [auth.authenticated, auth.loading, auth.needsOnboarding, router]);

  const noAccount = Boolean(
    !auth.loading && !auth.profile?.passwordHash && !auth.profile?.cloudAccount,
  );

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
      router.replace("/today/");
    } catch (signInError) {
      setError(
        signInError instanceof Error ? signInError.message : "Could not sign in. Try again.",
      );
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        <ShieldCheck className="size-3.5" />
        Welcome back
      </div>
      <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">Sign in to your study space.</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        Your library, saved answers, and progress sync through Stride Cloud, so you can
        pick up on your laptop, tablet, or phone.
      </p>

      <div className="mt-6 space-y-3">
        <GoogleAuthButton label="Sign in with Google" />
        <p className="text-center text-[10.5px] leading-relaxed text-muted-foreground">
          Google sign-in opens your Stride Cloud account and connects read-only Google
          Drive access.
        </p>
      </div>

      <div className="mt-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          or use email
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        {noAccount && (
          <div className="space-y-2">
            <AuthNote>
              No Stride Cloud account is connected in this browser yet. Create one to back up
              your library and continue on any device.
            </AuthNote>
            <Button asChild variant="outline" className="w-full">
              <Link href="/signup/">
                Create an account
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        )}
        {error && <AuthError>{error}</AuthError>}

        <AuthField label="Email" htmlFor="email">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="pl-10"
              required
            />
          </div>
        </AuthField>

        <AuthField label="Password" htmlFor="password" hint="At least 8 characters.">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              className="pl-10"
              required
            />
          </div>
        </AuthField>

        <Button type="submit" className="w-full" disabled={busy} aria-busy={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
          {busy ? "Signing in…" : "Sign in"}
          {!busy && <ArrowRight className="size-4" />}
        </Button>
      </form>

      <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5">
        <p className="text-[12px] text-muted-foreground">
          New here?{" "}
          <Link href="/signup/" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
        <p className="text-[10.5px] leading-relaxed text-muted-foreground">
          Public Drive links can be indexed from the Library. Optional folder sync is configured
          after sign-in in Settings.
        </p>
      </div>
    </div>
  );
}
