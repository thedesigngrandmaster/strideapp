
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  School,
  ShieldCheck,
  User,
} from "@/components/icons";
import { AuthError, AuthField, AuthNote } from "@/components/auth/auth-field";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACADEMIC_LEVELS } from "@/lib/constants";
import { chosenEmail, createAccount, isEmail } from "@/lib/auth";
import { useAuth } from "@/lib/hooks/use-auth";
import type { EmailPreference } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SignupForm {
  name: string;
  university: string;
  level: string;
  faculty: string;
  department: string;
  courseOfStudy: string;
  schoolEmail: string;
  personalEmail: string;
  preferredEmail: EmailPreference;
  password: string;
  confirm: string;
}

const emptyForm: SignupForm = {
  name: "",
  university: "",
  level: "",
  faculty: "",
  department: "",
  courseOfStudy: "",
  schoolEmail: "",
  personalEmail: "",
  preferredEmail: "personal",
  password: "",
  confirm: "",
};

const steps = ["Account", "Academics", "Review"];

export default function SignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const [form, setForm] = useState<SignupForm>(emptyForm);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useRef(false);
  const finishing = useRef(false);

  useEffect(() => {
    if (!auth.profile || hydrated.current) return;
    hydrated.current = true;
    const profile = auth.profile;
    setForm((current) => ({
      ...current,
      name: profile.name === "Student" ? "" : profile.name,
      university: profile.university,
      level: profile.level ?? "",
      faculty: profile.faculty ?? "",
      department: profile.department ?? "",
      courseOfStudy: profile.courseOfStudy ?? "",
      schoolEmail: profile.schoolEmail ?? "",
      personalEmail: profile.personalEmail || profile.email,
      preferredEmail: profile.preferredEmail ?? "personal",
    }));
  }, [auth.profile]);

  useEffect(() => {
    if (auth.loading) return;
    if (auth.authenticated && !finishing.current) {
      router.replace("/today/");
    } else if (auth.needsOnboarding) {
      router.replace("/onboarding/");
    }
  }, [auth.authenticated, auth.loading, auth.needsOnboarding, router]);

  const update = <K extends keyof SignupForm>(key: K, value: SignupForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const preferred = chosenEmail(form);

  const validateAccount = (): string | null => {
    if (!form.name.trim()) return "Add your name.";
    if (!form.university.trim()) return "Add your school or university.";
    if (!isEmail(form.schoolEmail) && form.schoolEmail.trim()) {
      return "That school email does not look right.";
    }
    if (!isEmail(form.personalEmail) && form.personalEmail.trim()) {
      return "That personal email does not look right.";
    }
    if (!isEmail(preferred)) {
      return form.preferredEmail === "school"
        ? "Add a valid school email to use as your sign-in address."
        : "Add a valid personal email to use as your sign-in address.";
    }
    if (form.password.length < 8) return "Use at least 8 characters for your password.";
    if (form.password !== form.confirm) return "The passwords do not match.";
    return null;
  };

  const validateAcademics = (): string | null => {
    if (!form.level) return "Choose your current level.";
    if (!form.faculty.trim()) return "Add your faculty.";
    if (!form.department.trim()) return "Add your department.";
    if (!form.courseOfStudy.trim()) return "Add your course of study.";
    return null;
  };

  const next = () => {
    const problem = step === 0 ? validateAccount() : validateAcademics();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((current) => Math.min(2, current + 1));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const accountProblem = validateAccount();
    const academicProblem = accountProblem ? null : validateAcademics();
    const problem = accountProblem ?? academicProblem;
    if (problem) {
      setError(problem);
      setStep(accountProblem ? 0 : 1);
      return;
    }

    setBusy(true);
    setError(null);
    finishing.current = true;
    try {
      await createAccount({
        name: form.name,
        university: form.university,
        level: form.level,
        faculty: form.faculty,
        department: form.department,
        courseOfStudy: form.courseOfStudy,
        schoolEmail: form.schoolEmail,
        personalEmail: form.personalEmail,
        preferredEmail: form.preferredEmail,
        password: form.password,
      });
      router.replace("/welcome/courses/");
    } catch (signupError) {
      finishing.current = false;
      setError(
        signupError instanceof Error
          ? signupError.message
          : "Could not create the account. Try again.",
      );
      setBusy(false);
    }
  };

  if (auth.profile?.passwordHash || auth.profile?.cloudAccount) {
    return (
      <div>
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          <ShieldCheck className="size-3.5" />
          Account found
        </div>
        <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">
          This browser is already linked to an account.
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Sign in with the email and password you used before. Your library and progress
          will sync back to this browser.
        </p>
        <AuthNote>
          To switch accounts, sign out or clear local data first. Your Stride Cloud backup
          stays safe.
        </AuthNote>
        <Button asChild className="w-full">
<Link href="/login/" className="mt-5 block">
            <Lock className="size-4" />
            Go to sign in
            <ArrowRight className="size-4" />
          </Link>
</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        <ShieldCheck className="size-3.5" />
        Create your account
      </div>
      <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">
        {step === 0 ? "Start with the basics." : step === 1 ? "Where are you studying?" : "One last look."}
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        {step === 0
          ? "Create your Stride Cloud account, or use Google to sign up and connect Drive."
          : step === 1
            ? "This shapes your study context. You can change it later."
            : "Check that everything is right before opening your study space."}
      </p>

      <div className="mt-5 flex items-center gap-2" aria-label={`Step ${step + 1} of ${steps.length}`}>
        {steps.map((label, index) => (
          <div key={label} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-medium",
                index < step
                  ? "border-primary bg-primary text-primary-foreground"
                  : index === step
                    ? "border-primary text-primary"
                    : "border-border text-muted-foreground",
              )}
            >
              {index < step ? <Check className="size-3" /> : index + 1}
            </span>
            <span
              className={cn(
                "text-[10px]",
                index === step ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
            {index < steps.length - 1 && <span className="h-px flex-1 bg-border" />}
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        {error && <AuthError>{error}</AuthError>}

        {step === 0 && (
          <>
            <div className="rounded-2xl bg-primary-soft/40 p-3.5">
              <p className="text-[12px] font-medium">Use one account on every device</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                Continue with Google to create your Stride Cloud account and connect read-only
                Drive. You can add academic details next.
              </p>
              <GoogleAuthButton className="mt-3 w-full bg-card" label="Sign up with Google" />
            </div>
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                or use email
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AuthField label="Full name" htmlFor="name">
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="name"
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) => update("name", event.target.value)}
                    placeholder="Samuel Amanze"
                    className="pl-10"
                    required
                  />
                </div>
              </AuthField>
              <AuthField label="School or university" htmlFor="university">
                <div className="relative">
                  <School className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="university"
                    autoComplete="organization"
                    value={form.university}
                    onChange={(event) => update("university", event.target.value)}
                    placeholder="Lagos State University"
                    className="pl-10"
                    required
                  />
                </div>
              </AuthField>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11.5px] font-medium">Preferred email</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: "personal" as const, label: "Personal" },
                    { value: "school" as const, label: "School" },
                  ]
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => update("preferredEmail", option.value)}
                    className={cn(
                      "flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12px] transition-colors",
                      form.preferredEmail === option.value
                        ? "border-primary bg-primary-soft/60 text-foreground"
                        : "border-border text-muted-foreground hover:border-primary/30",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-4 place-items-center rounded-full border",
                        form.preferredEmail === option.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      {form.preferredEmail === option.value && <Check className="size-2.5" />}
                    </span>
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                This is the email you will sign in with. Both can be saved.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AuthField
                label={form.preferredEmail === "school" ? "School email (preferred)" : "School email"}
                htmlFor="schoolEmail"
              >
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="schoolEmail"
                    type="email"
                    autoComplete="email"
                    value={form.schoolEmail}
                    onChange={(event) => update("schoolEmail", event.target.value)}
                    placeholder="you@school.edu.ng"
                    className="pl-10"
                  />
                </div>
              </AuthField>
              <AuthField
                label={form.preferredEmail === "personal" ? "Personal email (preferred)" : "Personal email"}
                htmlFor="personalEmail"
              >
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="personalEmail"
                    type="email"
                    autoComplete="email"
                    value={form.personalEmail}
                    onChange={(event) => update("personalEmail", event.target.value)}
                    placeholder="you@gmail.com"
                    className="pl-10"
                  />
                </div>
              </AuthField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <AuthField label="Password" htmlFor="password" hint="At least 8 characters.">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) => update("password", event.target.value)}
                    placeholder="Create a password"
                    className="pl-10"
                    required
                  />
                </div>
              </AuthField>
              <AuthField label="Confirm password" htmlFor="confirm">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="confirm"
                    type="password"
                    autoComplete="new-password"
                    value={form.confirm}
                    onChange={(event) => update("confirm", event.target.value)}
                    placeholder="Repeat it"
                    className="pl-10"
                    required
                  />
                </div>
              </AuthField>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <AuthField label="Current level" htmlFor="level">
              <select
                id="level"
                value={form.level}
                onChange={(event) => update("level", event.target.value)}
                className="flex h-11 w-full rounded-2xl border border-input bg-card px-3.5 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                <option value="">Choose your level</option>
                {ACADEMIC_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </AuthField>
            <div className="grid gap-4 sm:grid-cols-2">
              <AuthField label="Faculty" htmlFor="faculty">
                <Input
                  id="faculty"
                  value={form.faculty}
                  onChange={(event) => update("faculty", event.target.value)}
                  placeholder="Faculty of Science"
                  required
                />
              </AuthField>
              <AuthField label="Department" htmlFor="department">
                <Input
                  id="department"
                  value={form.department}
                  onChange={(event) => update("department", event.target.value)}
                  placeholder="Computer Science"
                  required
                />
              </AuthField>
            </div>
            <AuthField label="Course of study" htmlFor="courseOfStudy">
              <div className="relative">
                <GraduationCap className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="courseOfStudy"
                  value={form.courseOfStudy}
                  onChange={(event) => update("courseOfStudy", event.target.value)}
                  placeholder="B.Sc. Computer Science"
                  className="pl-10"
                  required
                />
              </div>
            </AuthField>
            <AuthNote>
              StrideApp uses this to frame your study context. It does not connect to your school
              portal.
            </AuthNote>
          </>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-border bg-muted/30 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Account
              </p>
              <p className="mt-1 font-display text-[16px]">{form.name}</p>
              <p className="text-[12px] text-muted-foreground">{preferred}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">{form.university}</p>
            </div>
            <div className="rounded-2xl border border-border bg-muted/30 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Academics
              </p>
              <div className="mt-1 grid gap-1 text-[12px] text-muted-foreground sm:grid-cols-2">
                <span>{form.level}</span>
                <span>{form.faculty}</span>
                <span>{form.department}</span>
                <span>{form.courseOfStudy}</span>
              </div>
            </div>
            <AuthNote>
              Your account syncs through Stride Cloud, so you can continue on another device.
              Google Drive access is read-only and can be disconnected in Settings.
            </AuthNote>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {step > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null);
                setStep((current) => Math.max(0, current - 1));
              }}
              disabled={busy}
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>
          )}
          {step < 2 ? (
            <Button type="button" className="flex-1" onClick={next}>
              Continue
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button type="submit" className="flex-1" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              Create account
              {!busy && <ArrowRight className="size-4" />}
            </Button>
          )}
        </div>
      </form>

      <p className="mt-5 border-t border-border pt-5 text-[12px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login/" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
