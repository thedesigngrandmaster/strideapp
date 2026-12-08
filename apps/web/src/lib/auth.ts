import { api, ApiError, apiBase } from "@/lib/api/client";
import { API_URL } from "@/lib/constants";
import { clearCloudDirty, db, isCloudDirty, markCloudDirty } from "@/lib/db/database";
import {
  defaultProfile,
  exportAllData,
  getProfile,
  importAllData,
} from "@/lib/db/repositories";
import { ensureSeed } from "@/lib/db/seed";
import { backupCloudNow } from "@/lib/sync/cloud";
import type { EmailPreference, Profile } from "@/lib/types";

const SESSION_KEY = "strideapp.session.v1";
export const AUTH_EVENT = "strideapp-auth";

export interface AccountInput {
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
}

export interface OnboardingInput {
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

function normalized(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function chosenEmail(input: {
  preferredEmail: EmailPreference;
  schoolEmail: string;
  personalEmail: string;
}): string {
  return input.preferredEmail === "school"
    ? input.schoolEmail.trim()
    : input.personalEmail.trim();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomHex(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const value = `${salt}:${password}`;

  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return bytesToHex(new Uint8Array(digest));
  }

  // A fallback for browsers that expose IndexedDB but not Web Crypto (rare,
  // usually non-secure origins). Accounts are local to this device.
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fallback-${(hash >>> 0).toString(16)}`;
}

export function getSessionEmail(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: unknown };
    return typeof parsed.email === "string" ? parsed.email : null;
  } catch {
    return null;
  }
}

export function hasSession(): boolean {
  return Boolean(getSessionEmail());
}

function setSession(email: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ email, startedAt: new Date().toISOString() }),
  );
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export async function signOut(): Promise<void> {
  const profile = await getProfile().catch(() => undefined);
  if (profile?.cloudAccount) {
    try {
      await api.logout(profile.backendUrl);
    } catch {
      // Local sign-out must still work when the network is unavailable.
    }
  }
  clearSession();
}

function requireFields(input: OnboardingInput): void {
  if (!input.name.trim()) throw new Error("Add your name so the app knows what to call you.");
  if (!input.university.trim()) throw new Error("Add your school or university.");
  if (!input.level.trim()) throw new Error("Choose your current level.");
  if (!input.faculty.trim()) throw new Error("Add your faculty.");
  if (!input.department.trim()) throw new Error("Add your department.");
  if (!input.courseOfStudy.trim()) throw new Error("Add your course of study.");
  if (input.schoolEmail.trim() && !isEmail(input.schoolEmail)) {
    throw new Error("Add a valid school email address, or leave it blank.");
  }
  if (input.personalEmail.trim() && !isEmail(input.personalEmail)) {
    throw new Error("Add a valid personal email address, or leave it blank.");
  }
  if (!isEmail(chosenEmail(input))) throw new Error("Choose a valid preferred email address.");
}

function academicPatch(input: OnboardingInput): Partial<Profile> {
  return {
    name: input.name.trim(),
    university: input.university.trim(),
    level: input.level.trim(),
    faculty: input.faculty.trim(),
    department: input.department.trim(),
    courseOfStudy: input.courseOfStudy.trim(),
    schoolEmail: input.schoolEmail.trim(),
    personalEmail: input.personalEmail.trim(),
    preferredEmail: input.preferredEmail,
    email: chosenEmail(input),
  };
}

function profileAddresses(profile: Profile | undefined): string[] {
  if (!profile) return [];
  return [profile.email, profile.schoolEmail, profile.personalEmail]
    .filter(Boolean)
    .map((value) => normalized(value));
}

function addressMatches(profile: Profile | undefined, email: string): boolean {
  return profileAddresses(profile).includes(normalized(email));
}

async function localPasswordMatches(
  profile: Profile | undefined,
  email: string,
  password: string,
): Promise<boolean> {
  if (!profile?.passwordHash || !profile.passwordSalt) return false;
  if (!addressMatches(profile, email)) return false;
  const passwordHash = await hashPassword(password, profile.passwordSalt);
  return passwordHash === profile.passwordHash;
}

async function signInLocally(
  profile: Profile | undefined,
  email: string,
  password: string,
): Promise<boolean> {
  if (!(await localPasswordMatches(profile, email, password))) return false;
  setSession(profile?.email || profile?.personalEmail || email);
  return true;
}

function cloudErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Stride Cloud is unreachable. Check your connection and try again.";
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Stride Cloud could not complete that request.";
}

interface ServerAdoption {
  email: string;
  name?: string;
  backendUrl: string;
  password?: string;
  cloudUserId?: string;
}

interface AdoptionResult {
  needsOnboarding: boolean;
  shouldBackup: boolean;
  restored: boolean;
}

/**
 * Converts a verified server/Google identity into the local offline profile.
 * On a new device, the latest cloud snapshot is restored before the app is
 * allowed to render the signed-in study space.
 */
async function adoptServerAccount(input: ServerAdoption): Promise<AdoptionResult> {
  await ensureSeed();
  const email = input.email.trim();
  const normalizedEmail = normalized(email);
  if (!isEmail(email)) {
    throw new Error("The cloud account did not return a valid email address.");
  }

  const existing = await getProfile();
  const sameLocalAccount = addressMatches(existing, email);
  if (
    existing?.onboarded &&
    !sameLocalAccount &&
    (existing.passwordHash || existing.cloudAccount)
  ) {
    throw new Error(
      `This browser already has an account for ${existing.email || "another student"}. Sign out or clear local data before switching accounts.`,
    );
  }

  const baseUrl = apiBase(input.backendUrl || API_URL);
  const shouldRestore = !existing || !existing.onboarded || !sameLocalAccount;
  const localChangesPending = isCloudDirty();

  let snapshotMeta: Awaited<ReturnType<typeof api.snapshotMeta>> | null = null;
  let metaFailed = false;
  try {
    snapshotMeta = await api.snapshotMeta(baseUrl);
  } catch {
    metaFailed = true;
  }

  let restored = false;
  if (snapshotMeta?.exists && shouldRestore) {
    let payload: unknown;
    try {
      payload = await api.getSnapshot(baseUrl);
    } catch (error) {
      throw new Error(
        `Your Stride Cloud library could not be restored: ${cloudErrorMessage(error)}`,
      );
    }
    try {
      await importAllData(payload as Record<string, unknown>);
      restored = true;
    } catch {
      throw new Error("The Stride Cloud backup could not be read on this device.");
    }
  }

  const current = (await getProfile()) ?? existing ?? defaultProfile();
  const profile: Profile = {
    ...current,
    name: input.name?.trim() || current.name || "Student",
    email,
    personalEmail: current.personalEmail || email,
    cloudAccount: true,
    cloudUserId: input.cloudUserId || current.cloudUserId,
    backendUrl: baseUrl,
  };
  if (input.password) {
    const salt = existing?.passwordSalt || randomHex(16);
    profile.passwordSalt = salt;
    profile.passwordHash = await hashPassword(input.password, salt);
  }

  await db.profile.put(profile);
  setSession(profile.email || email);

  const shouldBackup =
    !metaFailed &&
    Boolean(existing?.onboarded) &&
    !restored &&
    (!snapshotMeta?.exists || localChangesPending);

  if (restored || (existing && sameLocalAccount && existing.onboarded && !localChangesPending)) {
    clearCloudDirty();
  } else if (shouldBackup) {
    markCloudDirty();
  }

  return {
    needsOnboarding: !profile.onboarded,
    shouldBackup,
    restored,
  };
}

export async function createAccount(input: AccountInput): Promise<void> {
  requireFields(input);
  if (input.password.length < 8) {
    throw new Error("Use at least 8 characters for your password.");
  }

  await ensureSeed();
  const existing = await getProfile();
  if (existing?.passwordHash || existing?.cloudAccount) {
    throw new Error("This browser is already linked to an account. Sign in instead.");
  }

  const email = chosenEmail(input).trim();
  const baseUrl = apiBase(existing?.backendUrl || API_URL);
  let status;
  try {
    status = await api.register(baseUrl, {
      email,
      password: input.password,
      name: input.name.trim(),
    });
  } catch (error) {
    throw new Error(cloudErrorMessage(error));
  }

  await adoptServerAccount({
    email: status.user?.email || email,
    name: status.user?.name || input.name,
    backendUrl: baseUrl,
    password: input.password,
    cloudUserId: status.user?.id,
  });

  await db.profile.update("me", {
    ...academicPatch(input),
    onboarded: true,
    cloudAccount: true,
    backendUrl: baseUrl,
  });
  setSession(email);

  // Keep the library that was already on this device as the first cloud
  // snapshot instead of replacing it with an empty new-account profile.
  try {
    const payload = await exportAllData();
    await api.saveSnapshot(baseUrl, payload);
    clearCloudDirty();
  } catch {
    // The account is usable offline even if this first upload is interrupted.
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  await ensureSeed();
  const existing = await getProfile();
  const baseUrl = apiBase(existing?.backendUrl || API_URL);

  try {
    const status = await api.login(baseUrl, { email, password });
    const result = await adoptServerAccount({
      email: status.user?.email || email,
      name: status.user?.name || existing?.name,
      backendUrl: baseUrl,
      password,
      cloudUserId: status.user?.id,
    });
    if (result.shouldBackup) {
      const current = await getProfile();
      if (current) await backupCloudNow(current, { force: true });
    }
    return;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    if (error.status === 0) {
      if (await signInLocally(existing, email, password)) return;
      throw new Error(
        "Stride Cloud is unreachable and this device has no matching offline account. Check your connection and try again.",
      );
    }

    if (error.status === 401 && error.code !== "google_account") {
      // Existing local-only accounts are moved to the server the first time
      // their owner signs in with the same email and password.
      if (await localPasswordMatches(existing, email, password)) {
        try {
          const status = await api.register(baseUrl, {
            email: normalized(email),
            password,
            name: existing?.name,
          });
          await adoptServerAccount({
            email: status.user?.email || email,
            name: status.user?.name || existing?.name,
            backendUrl: baseUrl,
            password,
            cloudUserId: status.user?.id,
          });
          const current = await getProfile();
          if (current) {
            const payload = await exportAllData();
            await api.saveSnapshot(current.backendUrl || baseUrl, payload);
            clearCloudDirty();
          }
          return;
        } catch (registerError) {
          if (registerError instanceof ApiError && registerError.status === 409) {
            throw new Error(
              "That password does not match your Stride Cloud account. Use the password you set on Stride Cloud, or continue with Google.",
            );
          }
          if (
            registerError instanceof ApiError &&
            registerError.status === 0 &&
            (await signInLocally(existing, email, password))
          ) {
            return;
          }
          throw new Error(cloudErrorMessage(registerError));
        }
      }
    }

    throw new Error(cloudErrorMessage(error));
  }
}

export interface CloudAccountInput {
  email: string;
  name: string;
  backendUrl: string;
}

export interface CloudSignInResult {
  needsOnboarding: boolean;
}

/**
 * Turns a verified Stride Cloud / Google session into the local session the
 * app uses behind the auth gate. The cloud account remains the cross-device
 * identity; this profile is the offline cache for the current browser.
 */
export async function signInWithCloud(
  input: CloudAccountInput,
): Promise<CloudSignInResult> {
  const result = await adoptServerAccount({
    email: input.email,
    name: input.name,
    backendUrl: input.backendUrl,
  });
  if (result.shouldBackup) {
    const current = await getProfile();
    if (current) await backupCloudNow(current, { force: true });
  }
  return { needsOnboarding: result.needsOnboarding };
}

export async function completeOnboarding(input: OnboardingInput): Promise<void> {
  requireFields(input);
  const profile = await getProfile();
  if (!profile) {
    throw new Error("Sign in or create an account before finishing onboarding.");
  }

  await db.profile.update("me", {
    ...academicPatch(input),
    onboarded: true,
  });
  setSession(chosenEmail(input));

  const updated = await getProfile();
  if (updated?.cloudAccount) {
    void backupCloudNow(updated, { force: true });
  }
}
