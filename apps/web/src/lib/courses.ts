import { isoNow } from "@/lib/date";
import type { Course, CourseType } from "@/lib/types";
import { uid } from "@/lib/utils";

export const COURSE_TYPES: CourseType[] = ["Compulsory", "Required", "Elective"];

export const COURSE_TYPE_WEIGHT: Record<CourseType, number> = {
  Compulsory: 1.35,
  Required: 1.1,
  Elective: 0.8,
};

export const COURSE_ACCENTS: NonNullable<Course["color"]>[] = [
  "mint",
  "butter",
  "lavender",
  "coral",
];

export function blankCourse(index = 0): Course {
  return {
    id: uid("course"),
    code: "",
    title: "",
    type: "Required",
    units: 3,
    documentIds: [],
    color: COURSE_ACCENTS[index % COURSE_ACCENTS.length],
    createdAt: isoNow(),
    updatedAt: isoNow(),
  };
}

/** Old snapshots only had code/title. Normalize once at the data boundary. */
export function normalizeCourse(course: Partial<Course> & { id: string }): Course {
  const type = COURSE_TYPES.includes(course.type as CourseType)
    ? (course.type as CourseType)
    : "Required";
  const units = Number.isFinite(course.units)
    ? Math.max(1, Math.min(12, Math.round(Number(course.units))))
    : 3;
  return {
    id: course.id,
    code: (course.code ?? "").trim(),
    title: (course.title ?? "").trim(),
    type,
    units,
    documentIds: Array.isArray(course.documentIds) ? course.documentIds : [],
    driveFolderId: course.driveFolderId,
    driveFolderName: course.driveFolderName,
    driveFolderUrl: course.driveFolderUrl,
    color: course.color ?? "mint",
    createdAt: course.createdAt ?? isoNow(),
    updatedAt: course.updatedAt ?? isoNow(),
  };
}

export function normalizeCourses(courses: Course[] | undefined): Course[] {
  return (courses ?? []).map((course) => normalizeCourse(course));
}

export function courseLabel(course: Pick<Course, "code" | "title">): string {
  return [course.code, course.title].filter(Boolean).join(" · ") || "Untitled course";
}

export function courseShortLabel(course: Pick<Course, "code" | "title">): string {
  return course.code || course.title || "Course";
}

export function courseWeight(course: Course): number {
  return Math.max(1, course.units || 1) * COURSE_TYPE_WEIGHT[course.type] * 60;
}

export function findCourseByCode(courses: Course[] | undefined, code: string): Course | undefined {
  const needle = code.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!needle) return undefined;
  return normalizeCourses(courses).find((course) => {
    const haystack = course.code.trim().toLowerCase().replace(/[\s_-]+/g, "");
    return haystack === needle || (haystack.length > 0 && needle.includes(haystack));
  });
}

/**
 * Parses "@CSC425" or "@CSC 425" from a question. Returns the original mention
 * so the UI can keep it visible, plus a clean question for retrieval.
 */
export function parseCourseMention(
  question: string,
  courses: Course[] | undefined,
): { course?: Course; mention?: string; cleanQuestion: string } {
  const normalized = normalizeCourses(courses);
  const matches = Array.from(question.matchAll(/@([A-Za-z]{2,8}\s?[-_]?\s?\d{2,4}[A-Za-z]?)/g));
  for (const match of matches) {
    const mention = match[0];
    const course = findCourseByCode(normalized, match[1]);
    if (course) {
      return {
        course,
        mention,
        cleanQuestion: question.replace(mention, " ").replace(/\s+/g, " ").trim(),
      };
    }
  }
  return { cleanQuestion: question.trim() };
}

export function courseDocuments(course: Course, documentIds: Iterable<string>): Set<string> {
  return new Set([...(course.documentIds ?? []), ...documentIds]);
}
