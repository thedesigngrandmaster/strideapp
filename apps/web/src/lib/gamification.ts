import { dateKey, daysBetweenKeys, todayKey } from "@/lib/date";
import { FREEZE_EARN_STREAK, MAX_FREEZES } from "@/lib/constants";
import type { Profile, XpEvent } from "@/lib/types";

export interface LevelProgress {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  intoLevel: number;
  levelSpan: number;
  percent: number;
}

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
}

export function xpForLevel(level: number): number {
  return 100 * (level - 1) ** 2;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFromXp(xp);
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const levelSpan = Math.max(1, nextLevelXp - currentLevelXp);
  const intoLevel = Math.max(0, xp - currentLevelXp);
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    intoLevel,
    levelSpan,
    percent: Math.min(100, Math.round((intoLevel / levelSpan) * 100)),
  };
}

export interface StreakUpdate {
  changed: boolean;
  streak: number;
  longestStreak: number;
  freezeCount: number;
  freezesUsed: number;
  lastActiveDate: string;
  usedFreezes: number;
  earnedFreeze: boolean;
  reset: boolean;
}

/**
 * Advance the daily streak exactly once per calendar day.
 *
 * - Same day: no change.
 * - Consecutive day: +1.
 * - Gap: consume one freeze per missed day if available, otherwise reset to 1.
 * - Every 7th day of the current streak earns a freeze (max 3).
 */
export function advanceStreak(profile: Profile, today = todayKey()): StreakUpdate {
  const base = {
    streak: profile.streak,
    longestStreak: profile.longestStreak,
    freezeCount: profile.freezeCount,
    freezesUsed: profile.freezesUsed,
    lastActiveDate: profile.lastActiveDate ?? today,
  };

  if (profile.lastActiveDate === today) {
    return {
      changed: false,
      ...base,
      usedFreezes: 0,
      earnedFreeze: false,
      reset: false,
    };
  }

  let streak = profile.streak;
  let freezeCount = profile.freezeCount;
  let freezesUsed = profile.freezesUsed;
  let usedFreezes = 0;
  let reset = false;

  if (!profile.lastActiveDate) {
    streak = 1;
  } else {
    const gap = daysBetweenKeys(profile.lastActiveDate, today);
    if (gap <= 0) {
      return {
        changed: false,
        ...base,
        usedFreezes: 0,
        earnedFreeze: false,
        reset: false,
      };
    }
    if (gap === 1) {
      streak = Math.max(1, streak) + 1;
    } else {
      const missed = gap - 1;
      if (freezeCount >= missed) {
        freezeCount -= missed;
        freezesUsed += missed;
        usedFreezes = missed;
        streak = Math.max(1, streak) + 1;
      } else {
        streak = 1;
        reset = true;
      }
    }
  }

  let earnedFreeze = false;
  if (!reset && streak > profile.streak && streak % FREEZE_EARN_STREAK === 0) {
    if (freezeCount < MAX_FREEZES) {
      freezeCount += 1;
      earnedFreeze = true;
    }
  }

  return {
    changed: true,
    streak,
    longestStreak: Math.max(profile.longestStreak, streak),
    freezeCount,
    freezesUsed,
    lastActiveDate: today,
    usedFreezes,
    earnedFreeze,
    reset,
  };
}

export function dailyXp(events: XpEvent[], day = todayKey()): number {
  return events
    .filter((event) => dateKey(event.createdAt) === day)
    .reduce((sum, event) => sum + event.amount, 0);
}

export function dailyGoalPercent(earned: number, goal: number): number {
  if (goal <= 0) return 100;
  return Math.min(100, Math.round((earned / goal) * 100));
}

export function streakMessage(profile: Profile, earnedToday: boolean): string {
  if (earnedToday) {
    if (profile.streak >= 7) return `${profile.streak}-day streak secured. Beautifully steady.`;
    return `${profile.streak}-day streak. Keep the rhythm going.`;
  }
  if (profile.streak === 0) return "A fresh start. One small session is enough.";
  if (profile.freezeCount > 0) {
    return `${profile.streak}-day streak. ${profile.freezeCount} freeze${
      profile.freezeCount === 1 ? "" : "s"
    } ready if life happens.`;
  }
  return `${profile.streak}-day streak. A short review keeps it alive.`;
}

export function reminderCopy(profile: Profile): { title: string; body: string } {
  if (profile.streak > 0) {
    return {
      title: `Keep your ${profile.streak}-day stride alive`,
      body: "A 5-minute review is enough to count today. Your saved notes are ready offline.",
    };
  }
  return {
    title: "Your notes are ready when you are",
    body: "One short quiz today starts a new stride. No pressure, just a few minutes.",
  };
}
