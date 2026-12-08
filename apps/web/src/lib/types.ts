export type ID = string;

export type DocumentStatus = "queued" | "indexing" | "ready" | "error";
export type AnswerMode = "local" | "server";
export type Confidence = "high" | "medium" | "low" | "none";
export type StepType = "review" | "quiz" | "read" | "ask";
export type StepStatus = "todo" | "done" | "skipped";

export type EmailPreference = "school" | "personal";
export type CourseType = "Compulsory" | "Required" | "Elective";
export type StudyBlockKind = "reading" | "review" | "practice";
export type ReadingSessionStatus = "active" | "completed";
export type RequestType = "explain" | "flashcards" | "quiz" | "summary" | "practice";
export type AttachmentKind = "document" | "image" | "ocr" | "note";

export interface Course {
  id: ID;
  code: string;
  title: string;
  type: CourseType;
  units: number;
  documentIds: ID[];
  driveFolderId?: string;
  driveFolderName?: string;
  driveFolderUrl?: string;
  color?: "mint" | "butter" | "lavender" | "coral";
  createdAt: string;
  updatedAt: string;
}

export type ThemePreference = "off-white" | "soft-dark";

export interface Profile {
  id: "me";
  name: string;
  email: string;
  /** Compressed data URL or image URL. Empty/missing shows the default grey owl. */
  avatarUrl?: string;
  university: string;
  level?: string;
  faculty?: string;
  department?: string;
  courseOfStudy?: string;
  courses?: Course[];
  schoolEmail?: string;
  personalEmail?: string;
  preferredEmail?: EmailPreference;
  passwordHash?: string;
  passwordSalt?: string;
  cloudAccount?: boolean;
  cloudUserId?: string;
  xp: number;
  streak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  freezeCount: number;
  freezesUsed: number;
  dailyGoalXp: number;
  notificationsEnabled: boolean;
  reminderHour: number;
  createdAt: string;
  onboarded: boolean;
  backendUrl: string;
  driveFolderId?: string;
  aiMode: "local" | "server";
  storagePersisted: boolean;
  theme: ThemePreference;
}

export interface StudyDocument {
  id: ID;
  driveFileId?: string;
  name: string;
  mimeType: string;
  folder: string;
  sizeBytes: number;
  modifiedAt: string;
  pageCount: number;
  status: DocumentStatus;
  progress: number;
  tags: string[];
  pinned: boolean;
  lastIndexedAt?: string;
  error?: string;
  sourceUrl?: string;
  sourceKind?: "upload" | "link" | "drive" | "ocr" | "session" | "chat";
  accent: "mint" | "butter" | "lavender" | "coral";
  /** Material ownership. Session/chat documents are only visible in their scope. */
  courseId?: ID;
  sessionId?: ID;
  temporary?: boolean;
  createdAt?: string;
  extractedText?: string;
}

export interface Chunk {
  id: ID;
  documentId: ID;
  page: number;
  heading: string;
  text: string;
}

export interface Citation {
  chunkId: ID;
  documentId: ID;
  documentName: string;
  page: number;
  heading?: string;
  snippet: string;
}

export interface StudyAnswer {
  id: ID;
  question: string;
  answer: string;
  citations: Citation[];
  createdAt: string;
  pinned: boolean;
  mode: AnswerMode;
  confidence: Confidence;
  topic?: string;
  sourceCount: number;
  courseId?: ID;
  courseCode?: string;
  requestType?: RequestType;
  attachments?: ChatAttachment[];
  flashcards?: Flashcard[];
  quizId?: ID;
  videoRecommendations?: VideoRecommendation[];
  agentNote?: string;
}

export interface ChatAttachment {
  id: ID;
  name: string;
  kind: AttachmentKind;
  mimeType?: string;
  documentId?: ID;
  text?: string;
  temporary: boolean;
  createdAt: string;
}

export interface Flashcard {
  id: ID;
  front: string;
  back: string;
  citation?: Citation;
}

export interface VideoRecommendation {
  id: string;
  title: string;
  url: string;
  channel: string;
  thumbnail?: string;
  views: number;
  likeRatio: number;
  publishedAt?: string;
  score: number;
  reason: string;
}

export interface TimetableSlot {
  id: ID;
  courseId: ID;
  day: number;
  startMinute: number;
  endMinute: number;
  kind: StudyBlockKind;
  priority: number;
  source: "auto" | "manual";
  createdAt: string;
}

export interface TimetablePlan {
  id: "active";
  generatedAt: string;
  updatedAt: string;
  weeklyMinutes: number;
  studyDays: number[];
  startHour: number;
  endHour: number;
}

export interface ReadingSession {
  id: ID;
  courseId: ID;
  slotId?: ID;
  date: string;
  status: ReadingSessionStatus;
  startedAt: string;
  endedAt?: string;
  attachmentDocumentIds: ID[];
  note?: string;
}

export interface SessionAttachment {
  id: ID;
  sessionId: ID;
  courseId: ID;
  documentId?: ID;
  name: string;
  kind: AttachmentKind;
  text?: string;
  temporary: boolean;
  createdAt: string;
}

export interface WeakArea {
  id: ID;
  courseId?: ID;
  courseCode?: string;
  topic: string;
  mastery: number;
  attempts: number;
  correct: number;
  lastSeenAt: string;
  reason: string;
}

export interface AgentMemory {
  id: "me";
  weakAreas: WeakArea[];
  lastQuestionAt?: string;
  lastTimetableAt?: string;
  lastVideoAt?: string;
  totalQuestions: number;
  updatedAt: string;
}

export interface Quiz {
  id: ID;
  title: string;
  topic: string;
  description: string;
  documentId?: ID;
  difficulty: 1 | 2 | 3;
  createdAt: string;
  estimatedMinutes: number;
}

export interface QuizQuestion {
  id: ID;
  quizId: ID;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: 1 | 2 | 3;
  citation?: Citation;
}

export interface AttemptAnswer {
  questionId: ID;
  selectedIndex: number;
  correct: boolean;
  timeMs?: number;
}

export interface QuizAttempt {
  id: ID;
  quizId: ID;
  quizTitle: string;
  topic: string;
  startedAt: string;
  completedAt: string;
  score: number;
  total: number;
  answers: AttemptAnswer[];
  xpEarned: number;
}

export interface Topic {
  id: ID;
  name: string;
  course: string;
  courseId?: ID;
  courseCode?: string;
  mastery: number;
  attempts: number;
  correct: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  ease: number;
  intervalDays: number;
  accent: "mint" | "butter" | "lavender" | "coral";
  documentIds: ID[];
}

export interface PathStep {
  id: ID;
  topicId: ID;
  quizId?: ID;
  title: string;
  description: string;
  type: StepType;
  status: StepStatus;
  estimatedMinutes: number;
  reason: string;
  order: number;
}

export interface LearningPath {
  id: "active";
  title: string;
  subtitle: string;
  createdAt: string;
  updatedAt: string;
  steps: PathStep[];
}

export interface XpEvent {
  id: ID;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface OutboxItem {
  id: ID;
  entity: string;
  operation: string;
  payload: unknown;
  createdAt: string;
  retries: number;
  lastError?: string;
  idempotencyKey: string;
}

export interface MetaRow {
  key: string;
  value: string;
}

export interface ServerStatus {
  ok: boolean;
  version?: string;
  driveConnected?: boolean;
  hasPassword?: boolean;
  user?: { id: string; name: string; email: string; picture?: string };
  lastSyncAt?: string;
  error?: string;
}

export interface ServerConfig {
  version: string;
  accounts: boolean;
  googleDrive: {
    configured: boolean;
    clientId?: string;
    redirectUri?: string;
  };
  youtube?: {
    configured: boolean;
  };
  orchestration?: {
    configured: boolean;
    callback: string;
  };
  maxDriveBytes: number;
  devAuth: boolean;
}

export interface CloudSnapshotMeta {
  exists: boolean;
  updatedAt?: string;
  bytes: number;
}

export interface AskRequest {
  question: string;
  documentIds?: ID[];
  courseCode?: string;
  requestType?: RequestType;
}

export type OrchestrationWorkflow =
  | "reminders"
  | "drive-index"
  | "document-upload"
  | "ocr"
  | "youtube"
  | "adaptive"
  | "weekly-summary"
  | "grounded-agent";

export interface OrchestrationJob {
  id: string;
  workflow: OrchestrationWorkflow | string;
  event: string;
  status: "queued" | "dispatched" | "completed" | "failed" | "dispatch_failed" | string;
  payload?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrchestrationSyncEvent {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  source: string;
  createdAt: string;
}

export interface YouTubeSearchRequest {
  query: string;
  courseCode?: string;
  limit?: number;
}

export interface YouTubeSearchResponse {
  configured: boolean;
  recommendations: VideoRecommendation[];
  message?: string;
}

export interface AskResponse {
  id: ID;
  question: string;
  answer: string;
  citations: Citation[];
  confidence: Confidence;
  mode: AnswerMode;
}

export interface QuizGenerationRequest {
  topic?: string;
  documentIds?: ID[];
  count: number;
}

export interface ApiError {
  error: string;
  code?: string;
}
