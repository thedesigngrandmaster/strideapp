import { reminderCopy } from "@/lib/gamification";
import { todayKey } from "@/lib/date";
import type { Profile } from "@/lib/types";

const REMINDER_KEY = "stride-reminder-sent";

export function notificationSupport(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationSupport()) return "unsupported";
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationSupport()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

export async function showLocalNotification(
  title: string,
  body: string,
  url = "/study/",
): Promise<boolean> {
  if (!notificationSupport() || Notification.permission !== "granted") return false;

  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: "stride-daily",
    data: { url },
  };

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(): Promise<boolean> {
  const permission = await requestNotificationPermission();
  if (permission !== "granted") return false;
  return showLocalNotification(
    "StrideApp is ready",
    "This is what a gentle accountability nudge will look like.",
    "/study/",
  );
}

/**
 * At most one reminder per day, only after the preferred hour, and never on a day
 * the user already studied. Web notifications require the PWA to be open or installed;
 * scheduled push is a Phase 3 addition.
 */
export async function maybeSendDailyReminder(
  profile: Profile | undefined,
  studiedToday: boolean,
): Promise<boolean> {
  if (!profile?.notificationsEnabled || studiedToday) return false;
  if (notificationPermission() !== "granted") return false;
  if (new Date().getHours() < profile.reminderHour) return false;

  const key = `${REMINDER_KEY}-${todayKey()}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
  } catch {
    // Private mode or blocked storage: still allow a single in-session attempt.
  }

  const copy = reminderCopy(profile);
  return showLocalNotification(copy.title, copy.body, "/study/");
}

export function startReminderLoop(
  getProfile: () => Promise<Profile | undefined>,
): () => void {
  const tick = async () => {
    const profile = await getProfile();
    if (!profile) return;
    await maybeSendDailyReminder(profile, profile.lastActiveDate === todayKey());
  };
  const timeout = window.setTimeout(() => void tick(), 8_000);
  const interval = window.setInterval(() => void tick(), 15 * 60 * 1000);
  return () => {
    window.clearTimeout(timeout);
    window.clearInterval(interval);
  };
}
