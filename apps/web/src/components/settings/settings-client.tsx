
import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  Bell,
  BookOpen,
  Check,
  Cloud,
  CloudOff,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  Github,
  GraduationCap,
  HardDrive,
  Info,
  KeyRound,
  LinkIcon,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  School,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Upload,
  User,
  Wifi,
  WifiOff,
} from "@/components/icons";
import { PageHeader } from "@/components/common/page-header";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, apiBase } from "@/lib/api/client";
import { db } from "@/lib/db/database";
import {
  exportAllData,
  getMeta,
  getStorageEstimate,
  importAllData,
  requestPersistentStorage,
  updateProfile,
} from "@/lib/db/repositories";
import { clearStudyData } from "@/lib/db/seed";
import { flushOutbox } from "@/lib/sync/engine";
import { ACADEMIC_LEVELS, META_LAST_SYNC } from "@/lib/constants";
import { clearSession, isEmail } from "@/lib/auth";
import { todayKey } from "@/lib/date";
import { useBackend } from "@/lib/hooks/use-backend";
import { useInstallPrompt } from "@/lib/hooks/use-install-prompt";
import { useProfile } from "@/lib/hooks/use-profile";
import {
  notificationPermission,
  requestNotificationPermission,
  sendTestNotification,
} from "@/lib/notifications";
import type { CloudSnapshotMeta, Profile } from "@/lib/types";
import { cn, downloadJson, formatBytes } from "@/lib/utils";

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";

const GOAL_OPTIONS = [30, 45, 60, 90, 120];
const HOUR_OPTIONS = [7, 8, 9, 12, 17, 18, 19, 20, 21, 22];

function parseDriveFolderId(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/folders\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return idMatch ? idMatch[1] : trimmed;
}

interface SettingsForm {
  name: string;
  university: string;
  level: string;
  faculty: string;
  department: string;
  courseOfStudy: string;
  schoolEmail: string;
  personalEmail: string;
  preferredEmail: "school" | "personal";
  dailyGoalXp: number;
  reminderHour: number;
  notificationsEnabled: boolean;
  aiMode: "local" | "server";
  backendUrl: string;
  driveFolderId: string;
}

const emptyForm: SettingsForm = {
  name: "",
  university: "",
  level: "",
  faculty: "",
  department: "",
  courseOfStudy: "",
  schoolEmail: "",
  personalEmail: "",
  preferredEmail: "personal",
  dailyGoalXp: 60,
  reminderHour: 19,
  notificationsEnabled: false,
  aiMode: "local",
  backendUrl: "",
  driveFolderId: "",
};

export function SettingsClient() {
  const profile = useProfile();
  const backend = useBackend(profile?.backendUrl);
  const install = useInstallPrompt();
  const [form, setForm] = useState<SettingsForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof getStorageEstimate>>>(null);
  const [lastSync, setLastSync] = useState<string | undefined>();
  const [confirm, setConfirm] = useState<"library" | "clear" | "restore" | null>(null);
  const [resetting, setResetting] = useState(false);
  const [cloudMode, setCloudMode] = useState<"signup" | "signin">("signup");
  const [cloudName, setCloudName] = useState("");
  const [cloudEmail, setCloudEmail] = useState("");
  const [cloudPassword, setCloudPassword] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [snapshotMeta, setSnapshotMeta] = useState<CloudSnapshotMeta | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const outbox = useLiveQuery(() => db.outbox.count(), []);

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name,
      university: profile.university,
      level: profile.level ?? "",
      faculty: profile.faculty ?? "",
      department: profile.department ?? "",
      courseOfStudy: profile.courseOfStudy ?? "",
      schoolEmail: profile.schoolEmail ?? "",
      personalEmail: profile.personalEmail ?? "",
      preferredEmail: profile.preferredEmail ?? "personal",
      dailyGoalXp: profile.dailyGoalXp,
      reminderHour: profile.reminderHour,
      notificationsEnabled: profile.notificationsEnabled,
      aiMode: profile.aiMode,
      backendUrl: profile.backendUrl,
      driveFolderId: profile.driveFolderId ?? "",
    });
  }, [
    profile?.name,
    profile?.university,
    profile?.level,
    profile?.faculty,
    profile?.department,
    profile?.courseOfStudy,
    profile?.schoolEmail,
    profile?.personalEmail,
    profile?.preferredEmail,
    profile?.dailyGoalXp,
    profile?.reminderHour,
    profile?.notificationsEnabled,
    profile?.aiMode,
    profile?.backendUrl,
    profile?.driveFolderId,
  ]);

  useEffect(() => {
    setPermission(notificationPermission());
    void getStorageEstimate().then(setStorage);
    void getMeta(META_LAST_SYNC).then(setLastSync);
  }, []);

  useEffect(() => {
    if (!backend.signedIn) {
      setSnapshotMeta(null);
      return;
    }
    let cancelled = false;
    void api
      .snapshotMeta(backend.base)
      .then((meta) => {
        if (!cancelled) setSnapshotMeta(meta);
      })
      .catch(() => {
        if (!cancelled) setSnapshotMeta(null);
      });
    return () => {
      cancelled = true;
    };
  }, [backend.base, backend.signedIn, backend.server?.user?.email]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("drive");
    if (!status) return;
    if (status === "connected") {
      toast("Google Drive connected", {
        description: "Your Stride Cloud account is ready on this device.",
      });
    } else if (status === "error") {
      toast.error("Google connection failed", {
        description:
          params.get("message") ??
          "Check the OAuth client, redirect URI, and Google Drive API.",
      });
    }
    window.history.replaceState({}, "", "/settings");
    void backend.refresh();
  }, [backend.refresh]);

  if (!profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-56 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const update = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    const signInEmail =
      form.preferredEmail === "school" ? form.schoolEmail.trim() : form.personalEmail.trim();
    if (!isEmail(signInEmail)) {
      toast("Add a valid preferred email", {
        description:
          form.preferredEmail === "school"
            ? "Add your school email or switch the preference to personal."
            : "Add your personal email or switch the preference to school.",
      });
      return;
    }
    if (form.schoolEmail.trim() && !isEmail(form.schoolEmail)) {
      toast("That school email does not look right", { description: "Check it and try again." });
      return;
    }
    if (form.personalEmail.trim() && !isEmail(form.personalEmail)) {
      toast("That personal email does not look right", { description: "Check it and try again." });
      return;
    }

    setSaving(true);
    try {
      const folderId = parseDriveFolderId(form.driveFolderId);
      const patch: Partial<Profile> = {
        name: form.name.trim() || "Student",
        university: form.university.trim(),
        level: form.level.trim() || undefined,
        faculty: form.faculty.trim() || undefined,
        department: form.department.trim() || undefined,
        courseOfStudy: form.courseOfStudy.trim() || undefined,
        schoolEmail: form.schoolEmail.trim() || undefined,
        personalEmail: form.personalEmail.trim() || undefined,
        preferredEmail: form.preferredEmail,
        email: signInEmail,
        dailyGoalXp: form.dailyGoalXp,
        reminderHour: form.reminderHour,
        notificationsEnabled: form.notificationsEnabled,
        aiMode: form.aiMode,
        backendUrl: form.backendUrl.trim().replace(/\/$/, ""),
        driveFolderId: folderId || undefined,
      };
      await updateProfile(patch);
      toast("Settings saved", { description: "Your preferences are stored on this device." });
    } catch (error) {
      toast("Could not save settings", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleNotifications = async (enabled: boolean) => {
    if (enabled) {
      const result = await requestNotificationPermission();
      setPermission(result);
      if (result !== "granted") {
        toast("Notifications are blocked", {
          description:
            result === "unsupported"
              ? "This browser does not support notifications."
              : "Allow notifications in your browser settings, then try again.",
        });
        return;
      }
    }
    update("notificationsEnabled", enabled);
  };

  const testNotification = async () => {
    const sent = await sendTestNotification();
    setPermission(notificationPermission());
    toast(sent ? "Test notification sent" : "Could not send a notification", {
      description: sent
        ? "That is the tone a reminder will use."
        : "Check browser notification permissions for this site.",
    });
  };

  const testBackend = async () => {
    setTesting(true);
    try {
      const base = apiBase(form.backendUrl);
      const health = await api.health(base);
      let drive = false;
      try {
        const me = await api.me(base);
        drive = Boolean(me.driveConnected);
      } catch {
        // Health can be up while the user is not signed in.
      }
      toast(`API reachable · ${health.status}`, {
        description: drive
          ? "Google Drive is connected."
          : "The API is up. Connect Google Drive to index your folder.",
      });
    } catch (error) {
      toast("Could not reach the API", {
        description: error instanceof Error ? error.message : "Check the backend URL.",
      });
    } finally {
      setTesting(false);
    }
  };

  const startGoogle = () => {
    const base = apiBase(form.backendUrl);
    if (!backend.reachable) {
      toast("The Stride API is offline", {
        description: "Set the API URL below, save, and test the connection first.",
      });
      return;
    }
    if (backend.config && !backend.config.googleDrive.configured) {
      toast("Google sign-in is not configured", {
        description:
          "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URL on the API.",
      });
      return;
    }
    const target = `${window.location.origin}/settings`;
    window.location.href = `${base}/v1/auth/google/start?redirect=${encodeURIComponent(
      target,
    )}`;
  };

  const submitCloud = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCloudError(null);
    if (!isEmail(cloudEmail)) {
      setCloudError("Enter a valid email address.");
      return;
    }
    if (cloudPassword.length < 8) {
      setCloudError("Use at least 8 characters for your password.");
      return;
    }
    if (!backend.reachable) {
      setCloudError("The Stride API is offline. Add its URL above and test the connection.");
      return;
    }

    setCloudBusy(true);
    const base = apiBase(form.backendUrl);
    try {
      if (cloudMode === "signup") {
        await api.register(base, {
          email: cloudEmail.trim(),
          password: cloudPassword,
          name: cloudName.trim(),
        });
      } else {
        await api.login(base, {
          email: cloudEmail.trim(),
          password: cloudPassword,
        });
      }
      const nextBackendUrl = form.backendUrl.trim().replace(/\/$/, "");
      if ((profile.backendUrl || "") !== nextBackendUrl) {
        await updateProfile({ backendUrl: nextBackendUrl });
      }
      setCloudPassword("");
      await backend.refresh();
      toast(cloudMode === "signup" ? "Cloud account created" : "Signed in to Stride Cloud", {
        description: "Back up this device, then restore the snapshot on another device.",
      });
    } catch (error) {
      setCloudError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Could not complete that request.",
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const signOutCloud = async () => {
    try {
      await api.logout(backend.base);
      await backend.refresh();
      toast("Signed out of Stride Cloud", {
        description: "Your local library is still on this device.",
      });
    } catch (error) {
      toast("Could not sign out", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    }
  };

  const backupNow = async () => {
    if (!backend.signedIn) {
      toast("Sign in to Stride Cloud first");
      return;
    }
    setBackingUp(true);
    try {
      const payload = await exportAllData();
      const result = await api.saveSnapshot(backend.base, payload);
      setSnapshotMeta(result.meta);
      toast("Cloud backup saved", {
        description: `${formatBytes(result.meta.bytes)} from this device.`,
      });
    } catch (error) {
      toast("Could not back up this device", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    } finally {
      setBackingUp(false);
    }
  };

  const restoreSnapshot = async () => {
    if (!backend.signedIn) {
      toast("Sign in to Stride Cloud first");
      return;
    }
    setRestoring(true);
    try {
      const payload = await api.getSnapshot(backend.base);
      if (!payload || typeof payload !== "object") {
        throw new Error("The cloud backup is empty.");
      }
      await importAllData(payload as Record<string, unknown>);
      toast("Cloud backup restored", { description: "Reloading your study space…" });
      window.setTimeout(() => window.location.reload(), 800);
    } catch (error) {
      toast("Could not restore the backup", {
        description: error instanceof Error ? error.message : "Try again.",
      });
      setRestoring(false);
      setConfirm(null);
    }
  };

  const persistStorage = async () => {
    const persisted = await requestPersistentStorage();
    await updateProfile({ storagePersisted: persisted });
    setStorage((current) => (current ? { ...current, persisted } : current));
    toast(persisted ? "Storage is now persistent" : "The browser did not grant persistent storage", {
      description: persisted
        ? "Your library is less likely to be evicted."
        : "Keep the app installed and use it regularly to improve the odds.",
    });
  };

  const exportData = async () => {
    try {
      const payload = await exportAllData();
      downloadJson(`strideapp-backup-${todayKey()}.json`, payload);
      toast("Backup exported", { description: "Keep the JSON somewhere safe." });
    } catch (error) {
      toast("Could not export data", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    }
  };

  const importData = async (file: File) => {
    try {
      const payload = JSON.parse(await file.text()) as Record<string, unknown>;
      await importAllData(payload);
      toast("Backup restored", { description: "Reloading your library…" });
      window.setTimeout(() => window.location.reload(), 800);
    } catch (error) {
      toast("Could not import that file", {
        description: error instanceof Error ? error.message : "Choose a StrideApp JSON export.",
      });
    }
  };

  const flush = async () => {
    const result = await flushOutbox(profile);
    toast("Sync attempt finished", {
      description: `${result.sent} sent · ${result.failed} failed · ${result.pending} pending`,
    });
  };

  const clearLibrary = async () => {
    setResetting(true);
    try {
      await clearStudyData();
      toast("Study library cleared", {
        description: "Your account and preferences are still here.",
      });
      setConfirm(null);
    } catch (error) {
      toast("Could not clear the library", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    } finally {
      setResetting(false);
    }
  };

  const clearEverything = async () => {
    setResetting(true);
    try {
      await db.delete();
      clearSession();
      window.location.reload();
    } catch (error) {
      toast("Could not clear local data", {
        description: error instanceof Error ? error.message : "Try again.",
      });
      setResetting(false);
    }
  };

  const usagePercent =
    storage && storage.quota > 0 ? Math.min(100, Math.round((storage.usage / storage.quota) * 100)) : 0;

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Settings"
        title="Make it fit your life."
        description="Everything here is stored on this device first. Cloud sync and server answers are optional, never required."
        action={
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save changes
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <User className="size-4 text-primary" />
                Profile
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">Used for greetings and your study context.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" htmlFor="name">
                  <Input id="name" value={form.name} onChange={(event) => update("name", event.target.value)} />
                </Field>
                <Field label="University" htmlFor="university">
                  <div className="relative">
                    <School className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="university"
                      value={form.university}
                      onChange={(event) => update("university", event.target.value)}
                      placeholder="Lagos State University"
                      className="pl-10"
                    />
                  </div>
                </Field>
                <Field label="Current level" htmlFor="level">
                  <select
                    id="level"
                    value={form.level}
                    onChange={(event) => update("level", event.target.value)}
                    className="flex h-11 w-full rounded-2xl border border-input bg-card px-3.5 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Not set</option>
                    {ACADEMIC_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Course of study" htmlFor="courseOfStudy">
                  <div className="relative">
                    <GraduationCap className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="courseOfStudy"
                      value={form.courseOfStudy}
                      onChange={(event) => update("courseOfStudy", event.target.value)}
                      placeholder="B.Sc. Computer Science"
                      className="pl-10"
                    />
                  </div>
                </Field>
                <Field label="Faculty" htmlFor="faculty">
                  <Input
                    id="faculty"
                    value={form.faculty}
                    onChange={(event) => update("faculty", event.target.value)}
                    placeholder="Faculty of Science"
                  />
                </Field>
                <Field label="Department" htmlFor="department">
                  <Input
                    id="department"
                    value={form.department}
                    onChange={(event) => update("department", event.target.value)}
                    placeholder="Computer Science"
                  />
                </Field>
              </div>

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
                <Field
                  label={form.preferredEmail === "school" ? "School email (preferred)" : "School email"}
                  htmlFor="schoolEmail"
                >
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="schoolEmail"
                      type="email"
                      value={form.schoolEmail}
                      onChange={(event) => update("schoolEmail", event.target.value)}
                      placeholder="you@school.edu.ng"
                      className="pl-10"
                    />
                  </div>
                </Field>
                <Field
                  label={form.preferredEmail === "personal" ? "Personal email (preferred)" : "Personal email"}
                  htmlFor="personalEmail"
                >
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="personalEmail"
                      type="email"
                      value={form.personalEmail}
                      onChange={(event) => update("personalEmail", event.target.value)}
                      placeholder="you@gmail.com"
                      className="pl-10"
                    />
                  </div>
                </Field>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Sign-in email
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-medium">{profile.email}</p>
                  <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                    Changing the preferred email changes the address you sign in with.
                  </p>
                </div>
                <SignOutButton />
              </div>
            </CardContent>
          </Card>

          <Card id="account">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <Cloud className="size-4 text-primary" />
                Stride Cloud account
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">
                Optional. Use the same account on Android, iPhone, macOS, Linux, or any
                browser. Local study stays offline until you back it up.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {!backend.reachable ? (
                <div className="rounded-2xl border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <WifiOff className="size-3" />
                      API offline
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      Set the Go API URL below, then test it.
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Cloud accounts and Google Drive need the Go API. Local uploads, answers,
                    quizzes, and progress still work without it.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void testBackend()}
                      disabled={testing}
                    >
                      {testing ? <Loader2 className="size-3.5 animate-spin" /> : <Wifi className="size-3.5" />}
                      Test API
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                      <a href="#drive">Set API URL</a>
                    </Button>
                  </div>
                </div>
              ) : !backend.signedIn ? (
                <>
                  <div className="rounded-2xl bg-primary-soft/40 p-4">
                    <p className="font-display text-[14px]">Create or sign in with Google</p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                      One step creates your Stride Cloud account, signs you in, and connects
                      read-only Google Drive.
                    </p>
                    <Button
                      className="mt-3 w-full sm:w-auto"
                      onClick={startGoogle}
                      disabled={Boolean(
                        backend.config && !backend.config.googleDrive.configured,
                      )}
                    >
                      <Cloud className="size-4" />
                      Continue with Google
                    </Button>
                    {backend.config && !backend.config.googleDrive.configured && (
                      <p className="mt-2 text-[10px] leading-relaxed text-[#6b5312]">
                        Google OAuth is not configured on this API yet. Add GOOGLE_CLIENT_ID,
                        GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URL.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3" aria-hidden="true">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      or use email
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted/60 p-1">
                    {[
                      { value: "signup" as const, label: "Create account" },
                      { value: "signin" as const, label: "Sign in" },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setCloudMode(option.value);
                          setCloudError(null);
                        }}
                        className={cn(
                          "rounded-xl px-3 py-2 text-[11.5px] font-medium transition-colors",
                          cloudMode === option.value
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={submitCloud} className="space-y-3">
                    {cloudMode === "signup" && (
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={cloudName}
                          onChange={(event) => setCloudName(event.target.value)}
                          autoComplete="name"
                          placeholder="Your name"
                          className="pl-10"
                        />
                      </div>
                    )}
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        type="email"
                        value={cloudEmail}
                        onChange={(event) => setCloudEmail(event.target.value)}
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="pl-10"
                        required
                      />
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        type="password"
                        value={cloudPassword}
                        onChange={(event) => setCloudPassword(event.target.value)}
                        autoComplete={cloudMode === "signup" ? "new-password" : "current-password"}
                        placeholder="At least 8 characters"
                        className="pl-10"
                        required
                      />
                    </div>
                    {cloudError && (
                      <p className="rounded-2xl border border-[#e8c9c1] bg-coral-soft/70 p-3 text-[11px] leading-relaxed text-destructive">
                        {cloudError}
                      </p>
                    )}
                    <Button type="submit" className="w-full" disabled={cloudBusy}>
                      {cloudBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : cloudMode === "signup" ? (
                        <User className="size-4" />
                      ) : (
                        <Lock className="size-4" />
                      )}
                      {cloudBusy
                        ? "Working…"
                        : cloudMode === "signup"
                          ? "Create Stride Cloud account"
                          : "Sign in to Stride Cloud"}
                    </Button>
                  </form>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/40 p-3.5">
                    <span className="grid size-10 place-items-center rounded-2xl bg-card text-primary shadow-sm">
                      <User className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[14px]">
                        {backend.server?.user?.name || profile.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {backend.server?.user?.email || profile.email}
                      </p>
                    </div>
                    <Badge variant={backend.connected ? "success" : "outline"} className="gap-1.5">
                      {backend.connected ? <Cloud className="size-3" /> : <CloudOff className="size-3" />}
                      {backend.connected ? "Drive connected" : "Drive not connected"}
                    </Badge>
                    <Badge variant="outline" className="gap-1.5">
                      <KeyRound className="size-3" />
                      {backend.server?.hasPassword ? "Email + password" : "Google sign-in"}
                    </Badge>
                  </div>

                  <div className="rounded-2xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-2 text-[12.5px] font-medium">
                          <Database className="size-4 text-primary" />
                          Cross-device backup
                        </p>
                        <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                          {snapshotMeta?.exists
                            ? `Cloud snapshot from ${new Date(snapshotMeta.updatedAt ?? Date.now()).toLocaleString()} · ${formatBytes(snapshotMeta.bytes)}`
                            : "No cloud snapshot yet. Back up this device to start."}
                        </p>
                      </div>
                      <Badge variant={snapshotMeta?.exists ? "success" : "outline"}>
                        {snapshotMeta?.exists ? "Backed up" : "Not backed up"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => void backupNow()} disabled={backingUp}>
                        {backingUp ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                        Back up now
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirm("restore")}
                        disabled={!snapshotMeta?.exists || restoring}
                      >
                        {restoring ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                        Restore on this device
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void signOutCloud()}>
                        <LogOut className="size-3.5" />
                        Sign out of cloud
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 rounded-2xl bg-muted/40 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>
                      Your local library is still the source of truth. Restoring replaces this
                      device’s library with the cloud snapshot.
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <BookOpen className="size-4 text-primary" />
                Courses
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">
                The courses you are offering, or want help with.
              </p>
            </CardHeader>
            <CardContent>
              {profile.courses && profile.courses.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.courses.map((course) => (
                    <span
                      key={course.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/35 px-3 py-1.5 text-[11.5px]"
                    >
                      {course.code && <span className="font-medium text-primary">{course.code}</span>}
                      {course.code && course.title && <span className="text-border">/</span>}
                      {course.title && <span className="text-muted-foreground">{course.title}</span>}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl bg-muted/40 p-3.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  No courses added yet. Add a course code and title so StrideApp can frame your study
                  context.
                </p>
              )}
              <Button asChild variant="outline" size="sm">
<Link href="/welcome/courses/" className="mt-3 inline-block">
                  <BookOpen className="size-3.5" />
                  {profile.courses && profile.courses.length > 0 ? "Edit courses" : "Add courses"}
                </Link>
</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <Target className="size-4 text-primary" />
                Study rhythm
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">Gentle targets, not deadlines.</p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Daily XP goal" htmlFor="goal">
                  <select
                    id="goal"
                    value={form.dailyGoalXp}
                    onChange={(event) => update("dailyGoalXp", Number(event.target.value))}
                    className="flex h-11 w-full rounded-2xl border border-input bg-card px-3.5 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {GOAL_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {value} XP · {value <= 45 ? "light" : value <= 90 ? "steady" : "ambitious"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Reminder hour" htmlFor="hour">
                  <select
                    id="hour"
                    value={form.reminderHour}
                    onChange={(event) => update("reminderHour", Number(event.target.value))}
                    className="flex h-11 w-full rounded-2xl border border-input bg-card px-3.5 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {HOUR_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {value}:00
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-2xl border border-border p-4">
                <div>
                  <p className="flex items-center gap-2 font-display text-[13.5px] font-medium">
                    <Bell className="size-4 text-primary" />
                    Daily accountability nudge
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                    One gentle reminder after your chosen hour, only if you have not studied yet.
                    Web notifications work while the PWA is open or installed; scheduled push is a
                    later addition.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant={permission === "granted" ? "success" : permission === "denied" ? "coral" : "outline"}>
                      {permission === "granted"
                        ? "Permission granted"
                        : permission === "denied"
                          ? "Blocked in browser"
                          : permission === "unsupported"
                            ? "Unsupported"
                            : "Not requested"}
                    </Badge>
                    <Button variant="ghost" size="sm" onClick={() => void testNotification()}>
                      Send test
                    </Button>
                  </div>
                </div>
                <Switch
                  checked={form.notificationsEnabled}
                  onCheckedChange={(checked) => void toggleNotifications(checked)}
                  aria-label="Enable daily reminders"
                />
              </div>
            </CardContent>
          </Card>

          <Card id="drive">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <Cloud className="size-4 text-primary" />
                Google Drive & sync
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">
                Connect the optional API, then import any Drive folder from the Library.
                Originals stay in Drive; StrideApp keeps the extracted text.
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-muted/40 p-3">
                {backend.checking ? (
                  <Badge variant="outline" className="gap-1.5">
                    <Loader2 className="size-3 animate-spin" />
                    Checking API
                  </Badge>
                ) : backend.reachable ? (
                  <Badge variant="success" className="gap-1.5">
                    <Wifi className="size-3" />
                    API reachable
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1.5">
                    <WifiOff className="size-3" />
                    API offline
                  </Badge>
                )}
                <Badge variant={backend.connected ? "success" : "outline"} className="gap-1.5">
                  {backend.connected ? <Cloud className="size-3" /> : <CloudOff className="size-3" />}
                  {backend.connected ? "Drive connected" : "Drive not connected"}
                </Badge>
                <Button variant="ghost" size="sm" onClick={() => void backend.refresh()}>
                  <RefreshCw className="size-3.5" />
                  Recheck
                </Button>
              </div>

              <Field
                label="API URL"
                htmlFor="backendUrl"
                hint="Optional. Leave empty to use on-device indexing and public Drive links."
              >
                <div className="flex gap-2">
                  <Input
                    id="backendUrl"
                    value={form.backendUrl}
                    onChange={(event) => update("backendUrl", event.target.value)}
                    placeholder="http://localhost:8080"
                  />
                  <Button variant="outline" onClick={() => void testBackend()} disabled={testing} className="shrink-0">
                    {testing ? <Loader2 className="size-4 animate-spin" /> : <Wifi className="size-4" />}
                    Test
                  </Button>
                </div>
              </Field>

              <Field
                label="Drive folder"
                htmlFor="driveFolderId"
                hint="Paste a folder link or the folder ID. Subfolders are included."
              >
                <div className="flex gap-2">
                  <Input
                    id="driveFolderId"
                    value={form.driveFolderId}
                    onChange={(event) => update("driveFolderId", event.target.value)}
                    placeholder="https://drive.google.com/drive/folders/…"
                  />
                  <Button variant="outline" onClick={startGoogle} className="shrink-0">
                    <KeyRound className="size-4" />
                    Connect
                  </Button>
                </div>
              </Field>

              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/library?drive=open">
                    <Cloud className="size-4" />
                    Import from Google Drive
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/library/?add=link">
                    <LinkIcon className="size-4" />
                    Import a public link
                  </Link>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/library/">
                    <FolderOpen className="size-4" />
                    Open library
                  </Link>
                </Button>
                <a
                  href={`${GITHUB_URL}/blob/main/docs/GOOGLE_DRIVE_SETUP.md`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ExternalLink className="size-4" />
                  Setup guide
                </a>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <Sparkles className="size-4 text-primary" />
                Answer engine
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">Local retrieval always works offline.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                {
                  value: "local" as const,
                  title: "On-device (default)",
                  description: "Lexical retrieval over cached passages. No question leaves the device.",
                },
                {
                  value: "server" as const,
                  title: "Server + citations",
                  description: "The Go API retrieves and composes with your chosen LLM. Same citation contract.",
                },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => update("aiMode", option.value)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                    form.aiMode === option.value
                      ? "border-primary bg-primary-soft/50"
                      : "border-border hover:border-primary/30",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
                      form.aiMode === option.value ? "border-primary bg-primary text-primary-foreground" : "border-border",
                    )}
                  >
                    {form.aiMode === option.value && <Check className="size-3" />}
                  </span>
                  <span>
                    <span className="block font-display text-[13px] font-medium">{option.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[19px]">
                <Database className="size-4 text-primary" />
                Data & storage
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">
                IndexedDB is the source of truth on the web.
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-2xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium">
                    <HardDrive className="size-4 text-primary" />
                    Local storage
                  </div>
                  <Badge variant={storage?.persisted ? "success" : "outline"}>
                    {storage?.persisted ? "Persistent" : "Best effort"}
                  </Badge>
                </div>
                <Progress value={usagePercent} className="mt-3" />
                <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-muted-foreground">
                  <span>
                    {storage ? `${formatBytes(storage.usage)} of ${formatBytes(storage.quota)}` : "Estimating…"}
                  </span>
                  <span>{usagePercent}% used</span>
                </div>
                {!storage?.persisted && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => void persistStorage()}>
                    <ShieldCheck className="size-3.5" />
                    Ask browser to persist
                  </Button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" onClick={() => void exportData()}>
                  <Download className="size-4" />
                  Export backup
                </Button>
                <Button variant="outline" onClick={() => fileRef.current?.click()}>
                  <Upload className="size-4" />
                  Import backup
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importData(file);
                    event.target.value = "";
                  }}
                />
                <Button variant="outline" onClick={() => void flush()}>
                  <RefreshCw className="size-4" />
                  Flush sync queue
                  {typeof outbox === "number" && outbox > 0 && (
                    <span className="ml-1 rounded-full bg-primary-soft px-1.5 text-[10px] text-primary">{outbox}</span>
                  )}
                </Button>
                <Button variant="outline" onClick={() => setConfirm("library")}>
                  <RotateCcw className="size-4" />
                  Clear library
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/40 px-3.5 py-2.5 text-[10.5px] text-muted-foreground">
                <span>Last sync: {lastSync ? new Date(lastSync).toLocaleString() : "never"}</span>
                <span>{typeof outbox === "number" ? `${outbox} queued change${outbox === 1 ? "" : "s"}` : "—"}</span>
              </div>

              <button
                onClick={() => setConfirm("clear")}
                className="inline-flex items-center gap-1.5 text-[11px] text-destructive hover:underline"
              >
                <Trash2 className="size-3.5" />
                Clear all local data
              </button>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[17px]">
                <Smartphone className="size-4 text-primary" />
                Install StrideApp
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {install.installed ? (
                <div className="flex items-center gap-2 rounded-2xl bg-success-soft/70 px-3 py-2 text-[11px] text-success">
                  <Check className="size-3.5" />
                  Installed on this device
                </div>
              ) : install.canInstall ? (
                <Button className="w-full" onClick={() => void install.install()}>
                  <Download className="size-4" />
                  Install app
                </Button>
              ) : (
                <p className="rounded-2xl bg-muted/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  Open your browser menu and choose “Install app” or “Add to Home Screen”. Full
                  instructions are on the download page.
                </p>
              )}
              <Button asChild variant="outline" size="sm" className="w-full">
<Link href="/download/">
                  Install instructions
                  <ExternalLink className="size-3.5" />
                </Link>
</Button>
            </CardContent>
          </Card>

          <Card className="bg-primary-soft/30">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-primary">
                <ShieldCheck className="size-4" />
                Privacy by default
              </div>
              <ul className="mt-3 space-y-2.5">
                {[
                  "Your library stays in this browser.",
                  "Questions never leave the device in local mode.",
                  "Drive access is read-only.",
                  "Cloud sync is optional and feature-flagged.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                    <Check className="mt-0.5 size-3 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium">
                <Info className="size-4 text-primary" />
                About
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                StrideApp is a local-first study companion. The web app is a React + Vite
                build; the API is Go + SQLite.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                >
                  <Github className="size-3.5" />
                  Source
                </a>
                <Link
                  href="/download/"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                >
                  <Download className="size-3.5" />
                  Download
                </Link>
              </div>
              <p className="mt-3 text-[10px] text-muted-foreground">Version 0.1.0 · MVP</p>
            </CardContent>
          </Card>
        </aside>
      </div>

      <Dialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirm === "library"
                ? "Clear your study library?"
                : confirm === "restore"
                  ? "Replace this device with the cloud backup?"
                  : "Clear all local data?"}
            </DialogTitle>
            <DialogDescription>
              {confirm === "library"
                ? "This removes every source, passage, answer, quiz, flashcard set, and path from this device. Your account and preferences stay."
                : confirm === "restore"
                  ? "The cloud snapshot will replace the library, answers, quizzes, attempts, and profile on this device. Export a local backup first if you need it."
                  : "This deletes every document, answer, quiz attempt, account, and setting in this browser. It cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-coral-soft/60 p-3 text-[11.5px] leading-relaxed text-destructive">
            {confirm === "library"
              ? "Export a backup first if you want to keep anything."
              : confirm === "restore"
                ? "The restore overwrites this device’s current study data. The cloud snapshot stays available."
                : "There is no cloud copy unless you backed one up."}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              variant={confirm === "clear" ? "destructive" : "default"}
              onClick={() => {
                if (confirm === "library") void clearLibrary();
                else if (confirm === "restore") void restoreSnapshot();
                else void clearEverything();
              }}
              disabled={resetting || restoring}
            >
              {resetting || restoring ? (
                <Loader2 className="size-4 animate-spin" />
              ) : confirm === "restore" ? (
                <RotateCcw className="size-4" />
              ) : (
                <Trash2 className="size-4" />
              )}
              {confirm === "library"
                ? "Clear library"
                : confirm === "restore"
                  ? "Restore snapshot"
                  : "Clear everything"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-[11.5px] font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-[10.5px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}
