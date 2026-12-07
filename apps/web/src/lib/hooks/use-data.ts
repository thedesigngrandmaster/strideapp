
import { useLiveQuery } from "dexie-react-hooks";
import { normalizeCourses } from "@/lib/courses";
import { db } from "@/lib/db/database";
import { todayKey } from "@/lib/date";

export function useDashboardData() {
  return useLiveQuery(async () => {
    const [profile, documents, answers, path, topics, attempts, xpEvents, outbox] =
      await Promise.all([
        db.profile.get("me"),
        db.documents.toArray(),
        db.answers.orderBy("createdAt").reverse().limit(4).toArray(),
        db.paths.get("active"),
        db.topics.toArray(),
        db.attempts.orderBy("completedAt").reverse().limit(5).toArray(),
        db.xpEvents.toArray(),
        db.outbox.count(),
      ]);
    return {
      profile: profile ? { ...profile, courses: normalizeCourses(profile.courses) } : profile,
      documents,
      answers,
      path,
      topics,
      attempts,
      xpEvents,
      outbox,
    };
  }, []);
}

export function useTimetableData() {
  return useLiveQuery(async () => {
    const [profile, courses, slots, plan, sessions, attachments] = await Promise.all([
      db.profile.get("me"),
      db.profile.get("me").then((row) => normalizeCourses(row?.courses)),
      db.timetableSlots.toArray(),
      db.timetablePlans.get("active"),
      db.readingSessions.where("date").equals(todayKey()).toArray(),
      db.sessionAttachments.toArray(),
    ]);
    return {
      profile: profile ? { ...profile, courses: normalizeCourses(profile.courses) } : profile,
      courses,
      slots: slots.sort((a, b) => a.day - b.day || a.startMinute - b.startMinute),
      plan,
      sessions,
      attachments,
    };
  }, []);
}

export function useAgentData() {
  return useLiveQuery(async () => {
    const [profile, documents, chunks, courses] = await Promise.all([
      db.profile.get("me"),
      db.documents.toArray(),
      db.chunks.toArray(),
      db.profile.get("me").then((row) => normalizeCourses(row?.courses)),
    ]);
    return {
      profile: profile ? { ...profile, courses: normalizeCourses(profile.courses) } : profile,
      documents,
      chunks,
      courses,
    };
  }, []);
}

export function useLibraryData() {
  return useLiveQuery(async () => {
    const [documents, chunkCount, profile] = await Promise.all([
      db.documents.toArray(),
      db.chunks.count(),
      db.profile.get("me"),
    ]);
    return { documents, chunkCount, profile };
  }, []);
}

export function useStudyData() {
  return useLiveQuery(async () => {
    const [path, topics, quizzes, documents] = await Promise.all([
      db.paths.get("active"),
      db.topics.toArray(),
      db.quizzes.toArray(),
      db.documents.toArray(),
    ]);
    return { path, topics, quizzes, documents };
  }, []);
}

export function useProgressData() {
  return useLiveQuery(async () => {
    const [profile, topics, attempts, xpEvents, documents, answers] = await Promise.all([
      db.profile.get("me"),
      db.topics.toArray(),
      db.attempts.orderBy("completedAt").reverse().toArray(),
      db.xpEvents.toArray(),
      db.documents.toArray(),
      db.answers.toArray(),
    ]);
    return { profile, topics, attempts, xpEvents, documents, answers };
  }, []);
}

export function useQuizList() {
  return useLiveQuery(async () => {
    const [quizzes, topics, attempts, questions] = await Promise.all([
      db.quizzes.toArray(),
      db.topics.toArray(),
      db.attempts.orderBy("completedAt").reverse().toArray(),
      db.questions.toArray(),
    ]);
    return { quizzes, topics, attempts, questions };
  }, []);
}

export function useQuizSession(quizId?: string) {
  return useLiveQuery(async () => {
    if (!quizId) return { quiz: undefined, questions: [] };
    const [quiz, questions] = await Promise.all([
      db.quizzes.get(quizId),
      db.questions.where("quizId").equals(quizId).toArray(),
    ]);
    return { quiz, questions };
  }, [quizId]);
}

export function useAnswerList() {
  return useLiveQuery(async () => {
    const [answers, documents, chunks, profile, sessions, attachments] = await Promise.all([
      db.answers.orderBy("createdAt").reverse().toArray(),
      db.documents.toArray(),
      db.chunks.toArray(),
      db.profile.get("me"),
      db.readingSessions.where("date").equals(todayKey()).toArray(),
      db.sessionAttachments.toArray(),
    ]);
    return {
      answers,
      documents,
      chunks,
      profile: profile ? { ...profile, courses: normalizeCourses(profile.courses) } : profile,
      courses: normalizeCourses(profile?.courses),
      sessions: sessions.filter((session) => session.status === "active"),
      sessionAttachments: attachments,
    };
  }, []);
}
