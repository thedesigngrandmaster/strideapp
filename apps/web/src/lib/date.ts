import {
  addDays,
  differenceInCalendarDays,
  format,
  isSameDay,
  parseISO,
  startOfDay,
  subDays,
} from "date-fns";

export function dateKey(date: Date | string = new Date()): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return format(value, "yyyy-MM-dd");
}

export function todayKey(): string {
  return dateKey(new Date());
}

export function startOfToday(): Date {
  return startOfDay(new Date());
}

export function fromKey(key: string): Date {
  return parseISO(`${key}T12:00:00`);
}

export function daysBetweenKeys(from: string, to: string): number {
  return differenceInCalendarDays(fromKey(to), fromKey(from));
}

export function addDaysKey(key: string, amount: number): string {
  return dateKey(addDays(fromKey(key), amount));
}

export function lastNDays(n: number, end: Date = new Date()): Date[] {
  return Array.from({ length: n }, (_, index) => subDays(startOfDay(end), n - 1 - index));
}

export function isToday(value?: string | null): boolean {
  if (!value) return false;
  return isSameDay(new Date(value), new Date());
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function formatDay(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return format(value, "EEEE, MMM d");
}

export function formatShort(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return format(value, "MMM d");
}

export function formatTime(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return format(value, "h:mm a");
}

export function relativeTime(value: string): string {
  const then = new Date(value).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return formatShort(value);
}

export function weekdayLetter(date: Date): string {
  return format(date, "EEEEE");
}

export function isoNow(): string {
  return new Date().toISOString();
}

export function startOfDayIso(date: Date): string {
  return startOfDay(date).toISOString();
}
