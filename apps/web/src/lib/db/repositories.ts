import { addDays } from "date-fns";
import { DAILY_GOAL_DEFAULT, MASTERY, XP } from "@/lib/constants";
import { dateKey, isoNow, todayKey } from "@/lib/date";
import { advanceStreak, levelFromXp, type StreakUpdate } from "@/lib/gamification";
import { db } from "@/lib/db/database";
import type {
  AttemptAnswer,
  Chunk,
  LearningPath,
  OutboxItem,
  PathStep,
  Profile,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  StudyAnswer,
  StudyDocument,
  Topic,
  XpEvent,
} from "@/lib/types";
import { clamp, uid } from "@/lib/utils";

export async function getProfile(): Promise<Profile | undefined> {
  return db.profile.get("me");
}

export async function updateProfile(patch: Partial<Profile>): Promise<void> {
  await db.profile.update("me", patch);
}

export async function listDocuments(): Promise<StudyDocument[]> {
  return db.documents.orderBy("modifiedAt").reverse().toArray();
}

export async function getDocument(id: string): Promise<StudyDocument | undefined> {
  return db.documents.get(id);
}

export async function toggleDocumentPin(id: string): Promise<void> {
  const document = await db.documents.get(id);
  if (!document) return;
  await db.documents.update(id, { pinned: !document.pinned });
}

export async function listChunks(): Promise<Chunk[]> {
  return db.chunks.toArray();
}

export async function getDocumentChunks(documentId: string): Promise<Chunk[]> {
  return db.chunks.where("documentId").equals(documentId).sortBy("page");
}

export async function listAnswers(): Promise<StudyAnswer[]> {
  return db.answers.orderBy("createdAt").reverse().toArray();
}

export async function getAnswer(id: string): Promise<StudyAnswer | undefined> {
  return db.answers.get(id);
}

export async function saveAnswer(answer: StudyAnswer): Promise<void> {
  await db.answers.put(answer);
}

export async function toggleAnswerPin(id: string): Promise<void> {
  const answer = await db.answers.get(id);
  if (!answer) return;
  await db.answers.update(id, { pinned: !answer.pinned });
}

export async function deleteAnswer(id: string): Promise<void> {
  await db.answers.delete(id);
}

export async function listQuizzes(): Promise<Quiz[]> {
  return db.quizzes.orderBy("createdAt").reverse().toArray();
}

export async function getQuiz(id: string): Promise<Quiz | undefined> {
  return db.quizzes.get(id);
}

export async function getQuizQuestions(quizId: string): Promise<QuizQuestion[]> {
  return db.questions.where("quizId").equals(quizId).toArray();
}

export async function listAttempts(): Promise<QuizAttempt[]> {
  return db.attempts.orderBy("completedAt").reverse().toArray();
}

export async function listTopics(): Promise<Topic[]> {
  return db.topics.toArray();
}

export async function listXpEvents(): Promise<XpEvent[]> {
  return db.xpEvents.orderBy("createdAt").reverse().toArray();
}

export async function getPath(): Promise<LearningPath | undefined> {
  return db.paths.get("active");
}

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

async function awardXpAndStreak(
  amount: number,
  reason: string,
): Promise<{ awarded: number; bonus: number; streak: StreakUpdate }> {
  const profile = await db.profile.get("me");
  if (!profile) throw new Error("Profile not initialized");

  const events = await db.xpEvents.toArray();
  const earnedToday = events
    .filter((event) => dateKey(event.createdAt) === todayKey())
    .reduce((sum, event) => sum + event.amount, 0);

  const goal = profile.dailyGoalXp || DAILY_GOAL_DEFAULT;
  const bonus = earnedToday < goal && earnedToday + amount >= goal ? XP.dailyGoal : 0;
  const streak = advanceStreak(profile);
  const now = isoNow();

  await db.profile.update("me", {
    xp: profile.xp + amount + bonus,
    streak: streak.streak,
    longestStreak: streak.longestStreak,
    lastActiveDate: streak.lastActiveDate,
    freezeCount: streak.freezeCount,
    freezesUsed: streak.freezesUsed,
  });

  await db.xpEvents.put({
    id: uid("xp"),
    amount,
    reason,
    createdAt: now,
  });
  if (bonus > 0) {
    await db.xpEvents.put({
      id: uid("xp"),
      amount: bonus,
      reason: "Daily goal reached",
      createdAt: now,
    });
  }

  return { awarded: amount + bonus, bonus, streak };
}

export async function awardQuestionXp(): Promise<{
  xpEarned: number;
  streak: StreakUpdate;
} | null> {
  return db.transaction("rw", [db.profile, db.xpEvents], async () => {
    const profile = await db.profile.get("me");
    if (!profile) return null;
    const result = await awardXpAndStreak(XP.askQuestion, "Asked a grounded question");
    return { xpEarned: result.awarded, streak: result.streak };
  });
}

export interface AttemptResult {
  attempt: QuizAttempt;
  xpEarned: number;
  bonusXp: number;
  levelBefore: number;
  levelAfter: number;
  streak: StreakUpdate;
  topicsUpdated: Topic[];
}

export async function recordQuizAttempt(input: {
  quiz: Quiz;
  questions: QuizQuestion[];
  answers: AttemptAnswer[];
  startedAt: string;
}): Promise<AttemptResult> {
  const { quiz, questions, answers, startedAt } = input;
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const score = answers.filter((answer) => answer.correct).length;
  const total = questions.length;
  const baseXp =
    score * XP.correctAnswer + XP.quizComplete + (score === total && total > 0 ? XP.perfectQuiz : 0);
  const now = isoNow();
  const profileBefore = await db.profile.get("me");
  const levelBefore = levelFromXp(profileBefore?.xp ?? 0);

  return db.transaction(
    "rw",
    [db.attempts, db.topics, db.paths, db.profile, db.xpEvents],
    async () => {
      const attempt: QuizAttempt = {
        id: uid("attempt"),
        quizId: quiz.id,
        quizTitle: quiz.title,
        topic: quiz.topic,
        startedAt,
        completedAt: now,
        score,
        total,
        answers,
        xpEarned: baseXp,
      };
      await db.attempts.put(attempt);

      // Aggregate per topic so one quiz only touches a topic once.
      const perTopic = new Map<string, { correct: number; total: number; difficulty: number }>();
      for (const answer of answers) {
        const question = questionMap.get(answer.questionId);
        if (!question) continue;
        const current = perTopic.get(question.topic) ?? {
          correct: 0,
          total: 0,
          difficulty: 0,
        };
        current.correct += answer.correct ? 1 : 0;
        current.total += 1;
        current.difficulty += question.difficulty;
        perTopic.set(question.topic, current);
      }

      const topicsUpdated: Topic[] = [];
      for (const [topicName, stats] of perTopic) {
        const topic = await db.topics.where("name").equals(topicName).first();
        if (!topic) continue;

        const accuracy = stats.total > 0 ? stats.correct / stats.total : 0;
        const avgDifficulty = stats.total > 0 ? stats.difficulty / stats.total : 1;
        const gain = MASTERY.correctGain + (avgDifficulty - 1) * 1.5;
        const loss = MASTERY.wrongLoss - (avgDifficulty - 1) * 1.5;
        const delta = stats.correct * gain - (stats.total - stats.correct) * loss;
        const perfectBonus = stats.correct === stats.total ? MASTERY.perfectBonus : 0;
        const mastery = clamp(topic.mastery + delta + perfectBonus);
        const ease = clamp(
          topic.ease + (accuracy >= 0.7 ? 0.1 : -0.15),
          1.3,
          2.8,
        );
        const intervalDays =
          accuracy >= 0.7
            ? Math.min(30, Math.max(1, Math.round(topic.intervalDays * ease)))
            : 1;

        const updated: Topic = {
          ...topic,
          mastery,
          attempts: topic.attempts + stats.total,
          correct: topic.correct + stats.correct,
          lastReviewedAt: now,
          nextReviewAt: addDays(new Date(), intervalDays).toISOString(),
          ease,
          intervalDays,
          accent: mastery < 45 ? "coral" : mastery < 75 ? "butter" : "mint",
        };
        await db.topics.put(updated);
        topicsUpdated.push(updated);
      }

      // Completing a quiz completes the matching path step.
      const path = await db.paths.get("active");
      if (path) {
        let changed = false;
        const steps = path.steps.map((step) => {
          if (step.status === "todo" && step.quizId === quiz.id) {
            changed = true;
            return { ...step, status: "done" as const };
          }
          return step;
        });
        if (changed) {
          await db.paths.put({ ...path, steps, updatedAt: now });
        }
      }

      const xp = await awardXpAndStreak(baseXp, `Completed ${quiz.title}`);
      const profileAfter = await db.profile.get("me");

      return {
        attempt,
        xpEarned: xp.awarded,
        bonusXp: xp.bonus,
        levelBefore,
        levelAfter: levelFromXp(profileAfter?.xp ?? 0),
        streak: xp.streak,
        topicsUpdated,
      };
    },
  );
}

export async function completePathStep(stepId: string): Promise<{
  xpEarned: number;
  streak: StreakUpdate;
  path: LearningPath;
} | null> {
  return db.transaction("rw", [db.paths, db.profile, db.xpEvents], async () => {
    const path = await db.paths.get("active");
    if (!path) return null;
    const step = path.steps.find((item) => item.id === stepId);
    if (!step || step.status === "done") return null;

    const steps = path.steps.map((item) =>
      item.id === stepId ? { ...item, status: "done" as const } : item,
    );
    const updatedPath: LearningPath = { ...path, steps, updatedAt: isoNow() };
    await db.paths.put(updatedPath);
    const xp = await awardXpAndStreak(XP.pathStep, `Finished: ${step.title}`);
    return { xpEarned: xp.awarded, streak: xp.streak, path: updatedPath };
  });
}

export async function skipPathStep(stepId: string): Promise<void> {
  const path = await db.paths.get("active");
  if (!path) return;
  const steps = path.steps.map((step) =>
    step.id === stepId ? { ...step, status: "skipped" as const } : step,
  );
  await db.paths.put({ ...path, steps, updatedAt: isoNow() });
}

function buildStep(topic: Topic, quiz: Quiz | undefined, order: number, previous?: PathStep): PathStep {
  const due = topic.nextReviewAt ? new Date(topic.nextReviewAt) <= new Date() : true;
  let type: PathStep["type"] = "review";
  let title = `Review ${topic.name}`;
  let description = "A short retrieval session to keep this topic warm.";
  let reason = `${topic.name} is at ${Math.round(topic.mastery)}% mastery.`;

  if (topic.mastery < 45 && quiz) {
    type = "quiz";
    title = `Practice ${topic.name} with a short quiz`;
    description = quiz.description;
    reason = `${topic.name} is one of your weakest topics at ${Math.round(topic.mastery)}%.`;
  } else if (topic.mastery < 65 && quiz) {
    type = "quiz";
    title = `Check your ${topic.name} recall`;
    description = quiz.description;
    reason = `You are getting there — a quick check will confirm what stuck.`;
  } else if (due && topic.mastery < 80) {
    type = "review";
    title = `Refresh ${topic.name}`;
    description = "It is due for review, so a short pass now saves time later.";
    reason = `Scheduled review for ${topic.name}.`;
  } else if (topic.mastery < 80) {
    type = "ask";
    title = `Explain ${topic.name} in your own words`;
    description = "Ask a question, then check the cited source.";
    reason = `Explaining ${topic.name} is the fastest way to expose a gap.`;
  } else {
    type = "read";
    title = `Keep ${topic.name} fresh`;
    description = "Skim the source and note one thing you want to remember.";
    reason = `You are strong here — a light touch keeps it that way.`;
  }

  return {
    id: previous?.id ?? `step_${topic.id}`,
    topicId: topic.id,
    quizId: type === "quiz" ? quiz?.id : undefined,
    title,
    description,
    type,
    status: previous?.status === "done" ? "done" : "todo",
    estimatedMinutes: type === "quiz" ? 8 : type === "ask" ? 6 : 7,
    reason,
    order,
  };
}

export async function regeneratePath(): Promise<LearningPath> {
  const [topics, quizzes, existing] = await Promise.all([
    db.topics.toArray(),
    db.quizzes.toArray(),
    db.paths.get("active"),
  ]);

  const sorted = [...topics].sort((a, b) => {
    const dueA = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0;
    const dueB = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0;
    if (a.mastery !== b.mastery) return a.mastery - b.mastery;
    return dueA - dueB;
  });

  const selected = sorted.slice(0, 5);
  const steps = selected.map((topic, index) => {
    const quiz = quizzes.find((item) => item.topic === topic.name);
    const previous = existing?.steps.find((step) => step.topicId === topic.id);
    return buildStep(topic, quiz, index, previous);
  });

  const path: LearningPath = {
    id: "active",
    title: "Your gentle plan for this week",
    subtitle: "Rebuilt around your current weak spots and review dates.",
    createdAt: existing?.createdAt ?? isoNow(),
    updatedAt: isoNow(),
    steps,
  };
  await db.paths.put(path);
  return path;
}

export async function listOutbox(): Promise<OutboxItem[]> {
  return db.outbox.orderBy("createdAt").toArray();
}

export async function enqueueOutbox(
  entity: string,
  operation: string,
  payload: unknown,
): Promise<OutboxItem> {
  const item: OutboxItem = {
    id: uid("out"),
    entity,
    operation,
    payload,
    createdAt: isoNow(),
    retries: 0,
    idempotencyKey: uid("idem"),
  };
  await db.outbox.put(item);
  return item;
}

export async function removeOutbox(id: string): Promise<void> {
  await db.outbox.delete(id);
}

export async function markOutboxError(id: string, error: string): Promise<void> {
  const item = await db.outbox.get(id);
  if (!item) return;
  await db.outbox.update(id, {
    retries: item.retries + 1,
    lastError: error,
  });
}

export async function clearOutbox(): Promise<void> {
  await db.outbox.clear();
}

export async function outboxCount(): Promise<number> {
  return db.outbox.count();
}

export async function getStorageEstimate(): Promise<{
  usage: number;
  quota: number;
  persisted: boolean;
} | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  const estimate = await navigator.storage.estimate();
  const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  return {
    usage: estimate.usage ?? 0,
    quota: estimate.quota ?? 0,
    persisted,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  return navigator.storage.persist();
}

export async function exportAllData(): Promise<Record<string, unknown>> {
  const tables: Record<string, unknown[]> = {};
  for (const table of db.tables) {
    tables[table.name] = await table.toArray();
  }
  return {
    app: "StrideApp",
    schemaVersion: db.verno,
    exportedAt: isoNow(),
    tables,
  };
}

export async function importAllData(payload: Record<string, unknown>): Promise<void> {
  if (payload.app !== "StrideApp" || typeof payload.tables !== "object" || !payload.tables) {
    throw new Error("This file is not a StrideApp export.");
  }
  const tables = payload.tables as Record<string, unknown[]>;
  const known = new Set(db.tables.map((table) => table.name));
  const unknown = Object.keys(tables).filter((name) => !known.has(name));
  if (unknown.length > 0) {
    throw new Error(`Unsupported tables: ${unknown.join(", ")}`);
  }

  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
      const rows = tables[table.name];
      if (Array.isArray(rows) && rows.length > 0) {
        await table.bulkPut(rows as never[]);
      }
    }
  });
}

export function defaultProfile(partial: Partial<Profile> = {}): Profile {
  return {
    id: "me",
    name: "Student",
    email: "",
    university: "",
    xp: 0,
    streak: 0,
    longestStreak: 0,
    lastActiveDate: null,
    freezeCount: 1,
    freezesUsed: 0,
    dailyGoalXp: DAILY_GOAL_DEFAULT,
    notificationsEnabled: false,
    reminderHour: 19,
    createdAt: isoNow(),
    onboarded: false,
    demoMode: true,
    backendUrl: "",
    aiMode: "local",
    storagePersisted: false,
    theme: "light",
    ...partial,
  };
}
