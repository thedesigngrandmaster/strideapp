
import { useEffect, useState } from "react";
import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { ArrowRight, Loader2, Lock, Mail, ShieldCheck } from "@/components/icons";
import { AuthError, AuthField, AuthNote } from "@/components/auth/auth-field";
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

  const noAccount = Boolean(auth.profile && !auth.profile.passwordHash);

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
        Your library, saved answers, and progress are waiting on this device.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {noAccount && (
          <AuthNote>
            No account exists on this device yet. Create one first, then connect Google Drive.
          </AuthNote>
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

        <Button type="submit" className="w-full" disabled={busy || noAccount}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
          Sign in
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
          Google Drive is connected only after sign-in, from Settings. Drive access is read-only.
        </p>
      </div>
    </div>
  );
}
