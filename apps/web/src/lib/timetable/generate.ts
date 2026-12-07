import { dateKey, isoNow } from "@/lib/date";
import { courseWeight, normalizeCourses } from "@/lib/courses";
import type { Course, StudyBlockKind, TimetablePlan, TimetableSlot } from "@/lib/types";
import { clamp, uid } from "@/lib/utils";

export const BLOCK_MINUTES = 45;
export const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface TimetablePreferences {
  studyDays?: number[];
  startHour?: number;
  endHour?: number;
  weeklyMinutes?: number;
  generatedAt?: string;
}

export interface GeneratedTimetable {
  plan: TimetablePlan;
  slots: TimetableSlot[];
}

function candidateTimes(startHour: number, endHour: number): number[] {
  const times: number[] = [];
  for (let minute = startHour * 60; minute + BLOCK_MINUTES <= endHour * 60; minute += BLOCK_MINUTES) {
    times.push(minute);
  }
  return times;
}

function kindFor(index: number, total: number): StudyBlockKind {
  if (total <= 1) return "reading";
  const ratio = index / total;
  if (ratio < 0.62) return "reading";
  if (ratio < 0.85) return "review";
  return "practice";
}

/**
 * Deterministic, explainable scheduler. More units and compulsory courses earn
 * a larger share of the week; every course still gets at least one block.
 */
export function generateTimetable(
  coursesInput: Course[],
  preferences: TimetablePreferences = {},
): GeneratedTimetable {
  const courses = normalizeCourses(coursesInput).filter(
    (course) => course.code.trim() || course.title.trim(),
  );
  const studyDays = (preferences.studyDays?.length
    ? preferences.studyDays
    : [0, 1, 2, 3, 4, 5]
  )
    .filter((day) => day >= 0 && day <= 6)
    .sort((a, b) => a - b);
  const startHour = clamp(preferences.startHour ?? 17, 0, 22);
  const endHour = clamp(preferences.endHour ?? 21, startHour + 1, 23);
  const times = candidateTimes(startHour, endHour);
  const capacity = studyDays.length * times.length;
  const totalUnits = courses.reduce((sum, course) => sum + Math.max(1, course.units), 0);
  const targetMinutes = Math.round(
    preferences.weeklyMinutes ??
      clamp(totalUnits > 0 ? totalUnits * 42 : 0, 270, Math.max(270, capacity * BLOCK_MINUTES)),
  );
  const totalBlocks = Math.min(
    capacity,
    courses.length > 0 ? Math.max(courses.length, Math.round(targetMinutes / BLOCK_MINUTES)) : 0,
  );

  const weights = courses.map((course) => ({
    course,
    weight: courseWeight(course),
  }));
  const weightTotal = weights.reduce((sum, item) => sum + item.weight, 0);

  const allocations = weights
    .map(({ course, weight }) => {
      const ideal = totalBlocks * (weight / Math.max(1, weightTotal));
      return {
        course,
        weight,
        blocks: Math.max(1, Math.floor(ideal)),
        remainder: ideal - Math.floor(ideal),
      };
    })
    .sort((a, b) => b.remainder - a.remainder);

  let assigned = allocations.reduce((sum, item) => sum + item.blocks, 0);
  // Remove extra blocks from the lowest-priority courses before adding remainders.
  while (assigned > totalBlocks) {
    const candidate = [...allocations].sort((a, b) => a.weight - b.weight)[0];
    if (!candidate || candidate.blocks <= 1) break;
    candidate.blocks -= 1;
    assigned -= 1;
  }
  for (const item of [...allocations].sort((a, b) => b.remainder - a.remainder)) {
    if (assigned >= totalBlocks) break;
    item.blocks += 1;
    assigned += 1;
  }

  const queue: Array<{ course: Course; weight: number }> = [];
  for (const allocation of allocations) {
    for (let index = 0; index < allocation.blocks; index += 1) {
      queue.push({ course: allocation.course, weight: allocation.weight });
    }
  }
  queue.sort((a, b) => b.weight - a.weight);

  const perDay = new Map<number, { minutes: Set<number>; count: number }>();
  for (const day of studyDays) {
    perDay.set(day, { minutes: new Set(), count: 0 });
  }
  const perCoursePerDay = new Map<string, number>();
  const slots: TimetableSlot[] = [];
  let dayPointer = 0;

  for (let index = 0; index < queue.length; index += 1) {
    const item = queue[index];
    let placed = false;
    for (let attempt = 0; attempt < studyDays.length * 2; attempt += 1) {
      const day = studyDays[(dayPointer + attempt) % studyDays.length];
      const dayState = perDay.get(day);
      if (!dayState || dayState.count >= times.length) continue;
      const dayKey = `${item.course.id}:${day}`;
      const existingForCourse = perCoursePerDay.get(dayKey) ?? 0;
      // Prefer one block per course per day, but allow a second when needed.
      if (existingForCourse >= 2) continue;

      const time = times.find((minute) => !dayState.minutes.has(minute));
      if (time === undefined) continue;

      dayState.minutes.add(time);
      dayState.count += 1;
      perCoursePerDay.set(dayKey, existingForCourse + 1);
      slots.push({
        id: uid("slot"),
        courseId: item.course.id,
        day,
        startMinute: time,
        endMinute: time + BLOCK_MINUTES,
        kind: kindFor(index, queue.length),
        priority: Math.round(item.weight),
        source: "auto",
        createdAt: isoNow(),
      });
      dayPointer = (studyDays.indexOf(day) + 1) % studyDays.length;
      placed = true;
      break;
    }
    if (!placed) break;
  }

  const weeklyMinutes = slots.reduce((sum, slot) => sum + (slot.endMinute - slot.startMinute), 0);
  return {
    plan: {
      id: "active",
      generatedAt: preferences.generatedAt ?? isoNow(),
      updatedAt: isoNow(),
      weeklyMinutes,
      studyDays,
      startHour,
      endHour,
    },
    slots,
  };
}

export function formatMinute(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export function formatSlotTime(slot: TimetableSlot): string {
  return `${formatMinute(slot.startMinute)} – ${formatMinute(slot.endMinute)}`;
}

export function dayIndexForDate(date = new Date()): number {
  const jsDay = date.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function slotsForToday(slots: TimetableSlot[], date = new Date()): TimetableSlot[] {
  return slots
    .filter((slot) => slot.day === dayIndexForDate(date))
    .sort((a, b) => a.startMinute - b.startMinute);
}

export function currentOrNextSlot(
  slots: TimetableSlot[],
  date = new Date(),
): TimetableSlot | undefined {
  const today = slotsForToday(slots, date);
  const minute = date.getHours() * 60 + date.getMinutes();
  return today.find((slot) => slot.endMinute > minute) ?? today[0];
}

export function isSlotActive(slot: TimetableSlot, date = new Date()): boolean {
  const minute = date.getHours() * 60 + date.getMinutes();
  return slot.day === dayIndexForDate(date) && minute >= slot.startMinute && minute < slot.endMinute;
}

export function slotDate(slot: TimetableSlot, date = new Date()): string {
  const result = new Date(date);
  const delta = slot.day - dayIndexForDate(date);
  result.setDate(result.getDate() + delta);
  return dateKey(result);
}

export function weeklyMinutesLabel(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} hr${hours === 1 ? "" : "s"} / week`;
}
