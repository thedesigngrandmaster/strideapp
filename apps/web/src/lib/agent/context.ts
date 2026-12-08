import { normalizeCourses } from "@/lib/courses";
import { db } from "@/lib/db/database";
import {
  getAgentMemory,
  getTimetablePlan,
  listTimetableSlots,
} from "@/lib/db/repositories";
import { todayKey } from "@/lib/date";
import type { AgentContext } from "@/lib/agent/types";

/** One intentional read boundary for the local agent. A server API can implement the same interface later. */
export async function loadAgentContext(): Promise<AgentContext | null> {
  const [profile, documents, chunks, plan, slots, sessions, memory] = await Promise.all([
    db.profile.get("me"),
    db.documents.toArray(),
    db.chunks.toArray(),
    getTimetablePlan(),
    listTimetableSlots(),
    db.readingSessions.where("date").equals(todayKey()).toArray(),
    getAgentMemory(),
  ]);
  if (!profile) return null;
  const activeSessions = sessions.filter((session) => session.status === "active");
  const sessionAttachments =
    activeSessions.length > 0
      ? await db.sessionAttachments
          .where("sessionId")
          .anyOf(activeSessions.map((session) => session.id))
          .toArray()
      : [];
  return {
    profile: { ...profile, courses: normalizeCourses(profile.courses) },
    courses: normalizeCourses(profile.courses),
    documents,
    chunks,
    timetable: plan,
    slots,
    sessions: activeSessions,
    sessionAttachments,
    memory,
  };
}
