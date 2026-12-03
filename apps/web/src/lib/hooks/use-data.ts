
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";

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
    return { profile, documents, answers, path, topics, attempts, xpEvents, outbox };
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
    const [answers, documents, chunks, profile] = await Promise.all([
      db.answers.orderBy("createdAt").reverse().toArray(),
      db.documents.toArray(),
      db.chunks.toArray(),
      db.profile.get("me"),
    ]);
    return { answers, documents, chunks, profile };
  }, []);
}
