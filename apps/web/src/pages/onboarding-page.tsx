
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import {
  ArrowRight,
  Check,
  GraduationCap,
  Loader2,
  Mail,
  School,
  ShieldCheck,
  User,
} from "@/components/icons";
import { AuthError, AuthField, AuthNote } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACADEMIC_LEVELS } from "@/lib/constants";
import { chosenEmail, completeOnboarding, isEmail } from "@/lib/auth";
import { useAuth } from "@/lib/hooks/use-auth";
import type { EmailPreference } from "@/lib/types";
import { cn } from "@/lib/utils";

interface OnboardingForm {
  name: string;
  university: string;
  level: string;
  faculty: string;
  department: string;
  courseOfStudy: string;
  schoolEmail: string;
  personalEmail: string;
  preferredEmail: EmailPreference;
}

const emptyForm: OnboardingForm = {
  name: "",
  university: "",
  level: "",
  faculty: "",
  department: "",
  courseOfStudy: "",
  schoolEmail: "",
  personalEmail: "",
  preferredEmail: "personal",
};

export default function OnboardingPage() {
  const router = useRouter();
  const auth = useAuth();
  const [form, setForm] = useState<OnboardingForm>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useRef(false);
  const finishing = useRef(false);

  useEffect(() => {
    if (!auth.profile || hydrated.current) return;
    hydrated.current = true;
    const profile = auth.profile;
    setForm({
      name: profile.name === "Student" ? "" : profile.name,
      university: profile.university,
      level: profile.level ?? "",
      faculty: profile.faculty ?? "",
      department: profile.department ?? "",
      courseOfStudy: profile.courseOfStudy ?? "",
      schoolEmail: profile.schoolEmail ?? "",
      personalEmail: profile.personalEmail || profile.email,
      preferredEmail: profile.preferredEmail ?? "personal",
    });
  }, [auth.profile]);

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.signedIn) {
      router.replace("/login/");
    } else if (auth.authenticated && !finishing.current) {
      router.replace("/today/");
    }
  }, [auth.authenticated, auth.loading, auth.signedIn, router]);

  const update = <K extends keyof OnboardingForm>(key: K, value: OnboardingForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const preferred = chosenEmail(form);
    if (!form.name.trim()) return setError("Add your name.");
    if (!form.university.trim()) return setError("Add your school or university.");
    if (!form.level) return setError("Choose your current level.");
    if (!form.faculty.trim()) return setError("Add your faculty.");
    if (!form.department.trim()) return setError("Add your department.");
    if (!form.courseOfStudy.trim()) return setError("Add your course of study.");
    if (form.schoolEmail.trim() && !isEmail(form.schoolEmail)) {
      return setError("That school email does not look right.");
    }
    if (form.personalEmail.trim() && !isEmail(form.personalEmail)) {
      return setError("That personal email does not look right.");
    }
    if (!isEmail(preferred)) {
      return setError("Choose a valid preferred email address.");
    }

    setBusy(true);
    setError(null);
    finishing.current = true;
    try {
      await completeOnboarding(form);
      router.replace("/welcome/courses/");
    } catch (onboardingError) {
      finishing.current = false;
      setError(
        onboardingError instanceof Error
          ? onboardingError.message
          : "Could not finish onboarding. Try again.",
      );
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        <ShieldCheck className="size-3.5" />
        One last step
      </div>
      <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">
        Finish setting up your study space.
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        Add the academic details StrideApp uses to frame your path. You can change them later.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {error && <AuthError>{error}</AuthError>}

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

        <div className="space-y-1.5">
          <p className="text-[11.5px] font-medium">Preferred email</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: "personal" as const, label: "Personal" },
              { value: "school" as const, label: "School" },
            ].map((option) => (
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

        <AuthNote>
          Google Drive is connected only after onboarding, from Settings. Drive access is read-only.
        </AuthNote>

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
          Finish and open StrideApp
          {!busy && <ArrowRight className="size-4" />}
        </Button>
      </form>

      <p className="mt-5 border-t border-border pt-5 text-[12px] text-muted-foreground">
        Wrong account?{" "}
        <Link href="/login/" className="font-medium text-primary hover:underline">
          Sign in with another email
        </Link>
      </p>
    </div>
  );
}
