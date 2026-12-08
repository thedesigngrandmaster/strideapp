
import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import {
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from "@/components/icons";
import { AuthNote } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { META_COURSES_PROMPTED } from "@/lib/constants";
import { setMeta, updateProfile } from "@/lib/db/repositories";
import { COURSE_TYPES, blankCourse, normalizeCourses } from "@/lib/courses";
import { useAuth } from "@/lib/hooks/use-auth";
import type { Course, CourseType } from "@/lib/types";

const MAX_COURSES = 8;

export default function WelcomeCoursesPage() {
  const router = useRouter();
  const auth = useAuth();
  const [rows, setRows] = useState<Course[]>([blankCourse()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!auth.profile || hydrated.current) return;
    hydrated.current = true;
    const existing = normalizeCourses(auth.profile.courses);
    setRows(existing.length > 0 ? existing : [blankCourse()]);
  }, [auth.profile]);

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.signedIn) {
      router.replace("/login/");
    } else if (!auth.profile?.onboarded) {
      router.replace("/onboarding/");
    }
  }, [auth.loading, auth.profile?.onboarded, auth.signedIn, router]);

  const update = <K extends keyof Course>(id: string, key: K, value: Course[K]) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, [key]: value } : row)),
    );
    setError(null);
  };

  const addRow = () => {
    if (rows.length >= MAX_COURSES) return;
    setRows((current) => [...current, blankCourse()]);
  };

  const removeRow = (id: string) => {
    setRows((current) => {
      const next = current.filter((row) => row.id !== id);
      return next.length > 0 ? next : [blankCourse()];
    });
  };

  const finish = async (skip = false) => {
    setSaving(true);
    setError(null);
    try {
      if (!skip) {
        const cleaned = rows
          .map((row) => ({ ...row, code: row.code.trim(), title: row.title.trim() }))
          .filter((row) => row.code || row.title);
        await updateProfile({ courses: cleaned });
      }
      await setMeta(META_COURSES_PROMPTED, new Date().toISOString());
      router.replace("/today/");
    } catch (finishError) {
      setError(
        finishError instanceof Error ? finishError.message : "Could not save your courses.",
      );
      setSaving(false);
    }
  };

  if (auth.loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading course setup">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-4 w-full max-w-sm" />
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-11 w-full rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        <BookOpen className="size-3.5" />
        Optional step
      </div>
      <h1 className="mt-2 text-[30px] leading-[1.05] sm:text-[34px]">
        What are you studying this semester?
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        Add the courses you are offering, or the ones you would like help with. Course code and
        title are both optional, and you can change them later.
      </p>

      <div className="mt-6 space-y-3">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className="rounded-2xl border border-border bg-muted/25 p-3.5"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Course {index + 1}
              </span>
              <button
                type="button"
                onClick={() => removeRow(row.id)}
                className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-coral-soft hover:text-destructive"
                aria-label={`Remove course ${index + 1}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-[0.7fr_1.3fr]">
              <Input
                value={row.code}
                onChange={(event) => update(row.id, "code", event.target.value)}
                placeholder="Course code, e.g. CSC 301"
                aria-label={`Course ${index + 1} code`}
                maxLength={24}
              />
              <Input
                value={row.title}
                onChange={(event) => update(row.id, "title", event.target.value)}
                placeholder="Course title, e.g. Data Structures"
                aria-label={`Course ${index + 1} title`}
                maxLength={80}
              />
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <select
                value={row.type}
                onChange={(event) => update(row.id, "type", event.target.value as CourseType)}
                className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-[12px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`Course ${index + 1} type`}
              >
                {COURSE_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              <Input
                type="number"
                min={1}
                max={12}
                value={row.units}
                onChange={(event) => update(row.id, "units", Math.max(1, Math.min(12, Number(event.target.value) || 1)))}
                placeholder="Credit units"
                aria-label={`Course ${index + 1} units`}
                className="h-10 rounded-xl text-[12px]"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={addRow}
          disabled={rows.length >= MAX_COURSES || saving}
        >
          <Plus className="size-3.5" />
          Add another course
        </Button>
        <span className="text-[10px] text-muted-foreground">
          {rows.length}/{MAX_COURSES}
        </span>
      </div>

      {error && (
        <p className="mt-3 rounded-2xl bg-coral-soft px-3 py-2 text-[11.5px] text-destructive">
          {error}
        </p>
      )}

      <AuthNote>
        These are saved to your Stride Cloud account and cached on this device. StrideApp uses them
        to frame your study context, not to connect to a school portal.
      </AuthNote>

      <div className="mt-5 flex flex-col gap-2">
        <Button onClick={() => void finish(false)} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Save courses and continue
          {!saving && <ArrowRight className="size-4" />}
        </Button>
        <Button variant="ghost" onClick={() => void finish(true)} disabled={saving}>
          Skip for now
        </Button>
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[10.5px] text-muted-foreground">
        <ShieldCheck className="size-3.5 text-primary" />
        You can add or edit courses later in Settings.
      </p>
    </div>
  );
}
