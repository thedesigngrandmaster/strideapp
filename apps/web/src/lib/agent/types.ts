import type {
  AgentMemory,
  ChatAttachment,
  Chunk,
  Course,
  Flashcard,
  Profile,
  Quiz,
  QuizQuestion,
  ReadingSession,
  RequestType,
  SessionAttachment,
  StudyAnswer,
  StudyDocument,
  TimetablePlan,
  TimetableSlot,
  VideoRecommendation,
  YouTubeSearchResponse,
} from "@/lib/types";

export interface AgentContext {
  profile: Profile;
  courses: Course[];
  documents: StudyDocument[];
  chunks: Chunk[];
  timetable?: TimetablePlan;
  slots: TimetableSlot[];
  sessions: ReadingSession[];
  sessionAttachments: SessionAttachment[];
  memory: AgentMemory;
}

export interface AgentAskInput {
  question: string;
  requestType?: RequestType;
  courseCode?: string;
  attachments?: ChatAttachment[];
  sessionId?: string;
  documentIds?: string[];
}

export interface AgentScope {
  course?: Course;
  documentIds: Set<string>;
  label: string;
  activeSession?: ReadingSession;
}

export interface AgentAskResult {
  answer: StudyAnswer;
  quiz?: Quiz;
  questions?: QuizQuestion[];
  scope: AgentScope;
  videoQuery?: string;
  shouldRecommendVideos: boolean;
}

export interface AgentAttachmentOptions {
  courseId?: string;
  sessionId?: string;
  permanent?: boolean;
}

export interface AgentTimetableResult {
  plan: TimetablePlan;
  slots: TimetableSlot[];
}

export interface AgentVideoResult extends YouTubeSearchResponse {
  recommendations: VideoRecommendation[];
}

export interface AgentCapability {
  id: string;
  label: string;
  description: string;
  onlineRequired: boolean;
}

export interface AgentGenerationInput {
  requestType: RequestType;
  question: string;
  courseCode?: string;
  documentIds?: string[];
  attachments?: ChatAttachment[];
}

export interface AgentCardResult {
  answer: StudyAnswer;
  cards: Flashcard[];
}
