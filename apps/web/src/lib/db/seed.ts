import { META_SEED_KEY, SEED_VERSION } from "@/lib/constants";
import { db, openDatabase } from "@/lib/db/database";

/**
 * IndexedDB starts empty. There is intentionally no sample library here:
 * every answer, quiz, flashcard, and path must come from a source the learner
 * added themselves.
 *
 * Older builds seeded a demo library. This migration removes those rows once
 * and leaves the account intact so existing users can keep signing in.
 */
export async function ensureSeed(): Promise<void> {
  await openDatabase();
  const meta = await db.meta.get(META_SEED_KEY);
  if (meta?.value === SEED_VERSION) return;

  await removeLegacyDemoData();
  await db.meta.put({ key: META_SEED_KEY, value: SEED_VERSION });
}

async function removeLegacyDemoData(): Promise<void> {
  const demoDocumentIds = ["doc_cell", "doc_linear", "doc_memory", "doc_chem"];
  const demoQuizIds = ["quiz_cell", "quiz_eigen", "quiz_memory"];
  const demoTopicIds = [
    "topic_cell",
    "topic_glyc",
    "topic_eigen",
    "topic_memory",
    "topic_sleep",
    "topic_chem",
  ];

  await db.transaction(
    "rw",
    [
      db.profile,
      db.documents,
      db.chunks,
      db.answers,
      db.quizzes,
      db.questions,
      db.attempts,
      db.topics,
      db.paths,
      db.xpEvents,
      db.meta,
    ],
    async () => {
      const profile = await db.profile.get("me");
      if (profile && !profile.passwordHash) {
        // The original seeded profile was never a real account.
        await db.profile.delete("me");
      }

      await db.documents.bulkDelete(demoDocumentIds);
      await db.chunks.where("documentId").anyOf(demoDocumentIds).delete();
      await db.quizzes.bulkDelete(demoQuizIds);
      await db.questions.where("quizId").anyOf(demoQuizIds).delete();
      await db.topics.bulkDelete(demoTopicIds);
      await db.attempts.where("quizId").anyOf(demoQuizIds).delete();

      // Answers, attempts, and XP created from the old demo library cannot be
      // verified against real sources, so they are cleared once during upgrade.
      await db.answers.clear();
      await db.attempts.clear();
      await db.xpEvents.clear();
      await db.paths.delete("active");

      const profiles = await db.profile.toArray();
      for (const row of profiles) {
        if ("demoMode" in row) {
          const clean = { ...row };
          delete (clean as { demoMode?: boolean }).demoMode;
          await db.profile.put(clean);
        }
      }
    },
  );
}

/** Clears study material while keeping the account and preferences. */
export async function clearStudyData(): Promise<void> {
  await openDatabase();
  await db.transaction(
    "rw",
    [
      db.documents,
      db.chunks,
      db.answers,
      db.quizzes,
      db.questions,
      db.attempts,
      db.topics,
      db.paths,
      db.xpEvents,
    ],
    async () => {
      await Promise.all([
        db.documents.clear(),
        db.chunks.clear(),
        db.answers.clear(),
        db.quizzes.clear(),
        db.questions.clear(),
        db.attempts.clear(),
        db.topics.clear(),
        db.paths.clear(),
        db.xpEvents.clear(),
      ]);
    },
  );
}
