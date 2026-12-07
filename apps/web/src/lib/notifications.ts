import { reminderCopy } from "@/lib/gamification";
import { todayKey } from "@/lib/date";
import type { Profile } from "@/lib/types";
import { formatSlotTime, slotsForToday } from "@/lib/timetable/generate";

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

const SLOT_REMINDER_KEY = "stride-slot-reminder-sent";

/**
 * Slot-aware nudge. It fires in the first ten minutes of a scheduled block, so
 * a delayed browser tick still catches the moment without repeating it.
 */
export async function maybeSendTimetableReminder(date = new Date()): Promise<boolean> {
  const { getProfile, listCourses, listTimetableSlots } = await import("@/lib/db/repositories");
  const profile = await getProfile();
  if (!profile?.notificationsEnabled) return false;
  if (notificationPermission() !== "granted") return false;
  const [slots, courses] = await Promise.all([listTimetableSlots(), listCourses()]);
  const minute = date.getHours() * 60 + date.getMinutes();
  const slot = slotsForToday(slots, date).find(
    (item) => minute >= item.startMinute && minute < item.startMinute + 10,
  );
  if (!slot) return false;
  const course = courses.find((item) => item.id === slot.courseId);
  const key = `${SLOT_REMINDER_KEY}-${todayKey()}-${slot.id}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
  } catch {
    // Still allow a single in-session nudge when storage is unavailable.
  }
  const label = course?.code || course?.title || "your course";
  return showLocalNotification(
    `It’s time for ${label} ${slot.kind} block`,
    `${formatSlotTime(slot)} is reserved for ${course?.title || label}. A short session is enough.`,
    `/today/?session=${slot.courseId}`,
  );
}

export function startReminderLoop(
  getProfile: () => Promise<Profile | undefined>,
): () => void {
  const tick = async () => {
    const profile = await getProfile();
    if (!profile) return;
    await maybeSendDailyReminder(profile, profile.lastActiveDate === todayKey());
    await maybeSendTimetableReminder();
  };
  const timeout = window.setTimeout(() => void tick(), 8_000);
  const interval = window.setInterval(() => void tick(), 5 * 60 * 1000);
  return () => {
    window.clearTimeout(timeout);
    window.clearInterval(interval);
  };
}
