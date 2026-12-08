export const APP_NAME = "StrideApp";
export const APP_TAGLINE = "Your notes. Your pace. Your stride.";

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
export const API_URL =
  (configuredApiUrl && configuredApiUrl.replace(/\/$/, "")) ||
  (import.meta.env.PROD ? "/api" : "http://localhost:8080");

export const DB_NAME = "strideapp";
export const SEED_VERSION = "3";
export const META_SEED_KEY = "seedVersion";
export const META_LAST_SYNC = "lastSyncAt";
export const META_INSTALL_DISMISSED = "installPromptDismissed";
export const META_COURSES_PROMPTED = "coursesPrompted";

export const ACADEMIC_LEVELS = [
  "100 Level",
  "200 Level",
  "300 Level",
  "400 Level",
  "500 Level",
  "600 Level",
  "Postgraduate",
  "Staff",
] as const;

export const XP = {
  correctAnswer: 10,
  quizComplete: 20,
  perfectQuiz: 25,
  pathStep: 15,
  dailyGoal: 25,
  askQuestion: 5,
} as const;

export const DAILY_GOAL_DEFAULT = 60;
export const MAX_FREEZES = 3;
export const FREEZE_EARN_STREAK = 7;

export const MASTERY = {
  weak: 45,
  strong: 75,
  correctGain: 6,
  wrongLoss: 9,
  perfectBonus: 4,
} as const;

export const SUPPORTED_MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  markdown: "text/markdown",
  gdoc: "application/vnd.google-apps.document",
} as const;

export const STORAGE_TINT_CLASS = {
  mint: "bg-primary-soft text-primary",
  butter: "bg-butter text-[#6b5312]",
  lavender: "bg-lavender text-[#4a3f72]",
  coral: "bg-coral-soft text-destructive",
} as const;

export const TINT_BG = {
  mint: "bg-primary-soft",
  butter: "bg-butter",
  lavender: "bg-lavender",
  coral: "bg-coral-soft",
} as const;
