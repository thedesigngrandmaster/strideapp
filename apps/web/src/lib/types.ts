export type ID = string;

export type DocumentStatus = "queued" | "indexing" | "ready" | "error";
export type AnswerMode = "local" | "server";
export type Confidence = "high" | "medium" | "low" | "none";
export type StepType = "review" | "quiz" | "read" | "ask";
export type StepStatus = "todo" | "done" | "skipped";

export type EmailPreference = "school" | "personal";

export interface Course {
  id: ID;
  code: string;
  title: string;
}

export interface Profile {
  id: "me";
  name: string;
  email: string;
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
  theme: "light";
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
  sourceKind?: "upload" | "link" | "drive";
  accent: "mint" | "butter" | "lavender" | "coral";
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
    redirectUri: string;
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
