import Dexie, { type Table } from "dexie";
import { DB_NAME } from "@/lib/constants";
import type {
  AgentMemory,
  Chunk,
  LearningPath,
  MetaRow,
  OutboxItem,
  Profile,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  ReadingSession,
  SessionAttachment,
  StudyAnswer,
  StudyDocument,
  TimetablePlan,
  TimetableSlot,
  Topic,
  XpEvent,
} from "@/lib/types";

/**
 * IndexedDB is the web source of truth. Keep this schema append-only:
 * add tables/indexes in a new version, never mutate an old version.
 */
export class StrideDatabase extends Dexie {
  profile!: Table<Profile, string>;
  documents!: Table<StudyDocument, string>;
  chunks!: Table<Chunk, string>;
  answers!: Table<StudyAnswer, string>;
  quizzes!: Table<Quiz, string>;
  questions!: Table<QuizQuestion, string>;
  attempts!: Table<QuizAttempt, string>;
  topics!: Table<Topic, string>;
  paths!: Table<LearningPath, string>;
  xpEvents!: Table<XpEvent, string>;
  outbox!: Table<OutboxItem, string>;
  meta!: Table<MetaRow, string>;
  timetableSlots!: Table<TimetableSlot, string>;
  timetablePlans!: Table<TimetablePlan, string>;
  readingSessions!: Table<ReadingSession, string>;
  sessionAttachments!: Table<SessionAttachment, string>;
  agentMemory!: Table<AgentMemory, string>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      profile: "id",
      documents: "id, status, modifiedAt, pinned, folder, driveFileId",
      chunks: "id, documentId, page, [documentId+page]",
      answers: "id, createdAt, pinned, topic",
      quizzes: "id, topic, createdAt",
      questions: "id, quizId, topic, [quizId+difficulty]",
      attempts: "id, quizId, completedAt, topic",
      topics: "id, name, mastery, nextReviewAt",
      paths: "id",
      xpEvents: "id, createdAt",
      outbox: "id, createdAt",
      meta: "key",
    });
    this.version(2).stores({
      documents:
        "id, status, modifiedAt, pinned, folder, driveFileId, courseId, sessionId, temporary",
      timetableSlots: "id, courseId, day, [day+startMinute], [courseId+day]",
      timetablePlans: "id",
      readingSessions: "id, courseId, date, status, [courseId+date], [date+status]",
      sessionAttachments: "id, sessionId, courseId, documentId, temporary",
      agentMemory: "id",
    });
  }
}

export const db = new StrideDatabase();

const CLOUD_DIRTY_KEY = "strideapp.cloud-dirty";
let cloudDirty = false;

/** Records that the local cache has changes the cloud snapshot does not have. */
export function markCloudDirty(): void {
  cloudDirty = true;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLOUD_DIRTY_KEY, "1");
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
}

export function isCloudDirty(): boolean {
  if (cloudDirty) return true;
  if (typeof window === "undefined") return false;
  try {
    cloudDirty = window.localStorage.getItem(CLOUD_DIRTY_KEY) === "1";
  } catch {
    cloudDirty = false;
  }
  return cloudDirty;
}

export function clearCloudDirty(): void {
  cloudDirty = false;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CLOUD_DIRTY_KEY);
  } catch {
    // Ignore storage failures; the in-memory flag is already clear.
  }
}

// Snapshot sync only needs to know whether something changed. Hooking the
// data tables is cheaper and more reliable than hashing the whole database.
for (const table of db.tables) {
  if (table.name === "meta") continue;
  const mark = () => markCloudDirty();
  table.hook("creating", mark);
  table.hook("updating", mark);
  table.hook("deleting", mark);
}

export async function openDatabase(): Promise<void> {
  if (!db.isOpen()) {
    await db.open();
  }
}
