import { API_URL } from "@/lib/constants";
import { db } from "@/lib/db/database";
import { defaultProfile, getProfile } from "@/lib/db/repositories";
import { ensureSeed } from "@/lib/db/seed";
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

export function signOut(): void {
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

export async function createAccount(input: AccountInput): Promise<void> {
  requireFields(input);
  if (input.password.length < 8) {
    throw new Error("Use at least 8 characters for your password.");
  }

  await ensureSeed();
  const existing = await getProfile();
  if (existing?.passwordHash) {
    throw new Error("An account already exists on this device. Sign in instead.");
  }

  const salt = randomHex(16);
  const passwordHash = await hashPassword(input.password, salt);
  const base = existing ?? defaultProfile();

  await db.profile.put({
    ...base,
    ...academicPatch(input),
    passwordHash,
    passwordSalt: salt,
    onboarded: true,
    backendUrl: base.backendUrl || API_URL,
  });

  setSession(chosenEmail(input));
}

export async function signIn(email: string, password: string): Promise<void> {
  await ensureSeed();
  const profile = await getProfile();
  if (!profile?.passwordHash || !profile.passwordSalt) {
    throw new Error("No account exists on this device yet. Create one first.");
  }

  const candidates = [profile.email, profile.schoolEmail, profile.personalEmail]
    .filter(Boolean)
    .map((value) => normalized(value));
  if (!candidates.includes(normalized(email))) {
    throw new Error("That email does not match the account saved on this device.");
  }

  const passwordHash = await hashPassword(password, profile.passwordSalt);
  if (passwordHash !== profile.passwordHash) {
    throw new Error("Incorrect password. Try again.");
  }

  setSession(profile.email);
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
  await ensureSeed();
  const email = input.email.trim();
  const normalizedEmail = normalized(email);
  if (!isEmail(email)) {
    throw new Error("The cloud account did not return a valid email address.");
  }

  const existing = await getProfile();
  if (existing?.passwordHash) {
    const localAddresses = [existing.email, existing.schoolEmail, existing.personalEmail]
      .filter(Boolean)
      .map((value) => normalized(value));
    if (!localAddresses.includes(normalizedEmail)) {
      throw new Error(
        `This browser already has a local account for ${existing.email}. Sign in with its password, then connect Google from Settings.`,
      );
    }
    await db.profile.put({
      ...existing,
      cloudAccount: true,
      backendUrl: input.backendUrl || existing.backendUrl,
    });
    setSession(existing.email || email);
    return { needsOnboarding: !existing.onboarded };
  }

  const base = existing ?? defaultProfile();
  const profile: Profile = {
    ...base,
    name: input.name.trim() || base.name || "Student",
    email,
    personalEmail: base.personalEmail || email,
    cloudAccount: true,
    onboarded: Boolean(base.onboarded),
    backendUrl: input.backendUrl || base.backendUrl || API_URL,
  };
  await db.profile.put(profile);
  setSession(profile.email);
  return { needsOnboarding: !profile.onboarded };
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
}
