import { api } from "@/lib/api/client";
import { findCourseByCode, parseCourseMention } from "@/lib/courses";
import { db } from "@/lib/db/database";
import {
  getAgentMemory,
  makeSessionAttachmentPermanent,
  recordAgentQuestion,
  recordWeakAreas,
  saveAgentMemory,
  saveAnswer,
  saveCourse,
  saveTimetable,
} from "@/lib/db/repositories";
import { isoNow } from "@/lib/date";
import { answerFromLibrary, groundedFlashcards } from "@/lib/study/local-answer";
import { generateQuizFromChunks } from "@/lib/study/generate";
import {
  createTextDocument,
  importFile,
  importSessionAttachment,
} from "@/lib/study/import";
import { currentOrNextSlot, generateTimetable } from "@/lib/timetable/generate";
import type {
  AgentAskInput,
  AgentAskResult,
  AgentAttachmentOptions,
  AgentCapability,
  AgentContext,
  AgentTimetableResult,
  AgentVideoResult,
  AgentScope,
} from "@/lib/agent/types";
import type {
  ChatAttachment,
  Course,
  ReadingSession,
  RequestType,
  StudyAnswer,
  StudyDocument,
  TimetableSlot,
  WeakArea,
} from "@/lib/types";
import { uid } from "@/lib/utils";

const VIDEO_QUERY_NOISE = new Set([
  "please", "explain", "tell", "about", "what", "when", "where", "which", "with",
  "from", "that", "this", "your", "notes", "course", "material", "materials",
  "using", "give", "summarize", "summary", "practice", "questions", "quiz",
]);

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

function courseDocuments(course: Course, documents: StudyDocument[]): StudyDocument[] {
  return documents.filter(
    (document) =>
      document.courseId === course.id || course.documentIds.includes(document.id),
  );
}

function resolveScope(context: AgentContext, input: AgentAskInput): AgentScope {
  const parsed = parseCourseMention(input.question, context.courses);
  const course =
    (input.courseCode ? findCourseByCode(context.courses, input.courseCode) : undefined) ??
    parsed.course;
  const activeSession =
    context.sessions.find((session) => !course || session.courseId === course.id) ??
    (input.sessionId ? context.sessions.find((session) => session.id === input.sessionId) : undefined);
  const attachmentIds = new Set(
    (input.attachments ?? [])
      .map((attachment) => attachment.documentId)
      .filter((id): id is string => Boolean(id)),
  );
  for (const attachment of context.sessionAttachments) {
    if (attachment.documentId) attachmentIds.add(attachment.documentId);
  }

  const allowed = new Set<string>();
  const ready = context.documents.filter((document) => document.status === "ready");
  for (const document of ready) {
    const belongsToCourse = course
      ? document.courseId === course.id || course.documentIds.includes(document.id)
      : !document.temporary;
    const belongsToSession = Boolean(
      document.sessionId && activeSession?.id === document.sessionId,
    );
    if (belongsToCourse || belongsToSession || attachmentIds.has(document.id)) {
      allowed.add(document.id);
    }
  }
  for (const id of input.documentIds ?? []) allowed.add(id);
  for (const id of attachmentIds) allowed.add(id);

  return {
    course,
    documentIds: allowed,
    label: course?.code || course?.title || (activeSession ? "this reading block" : "your library"),
    activeSession,
  };
}

function quizTitle(course: Course | undefined, requestType: RequestType): string {
  const scope = course?.code || course?.title || "My material";
  return requestType === "practice"
    ? `${scope} — practice questions`
    : `${scope} — grounded quiz`;
}

function buildVideoQuery(question: string, course?: Course): string {
  const terms = question
    .replace(/@[A-Za-z]{2,8}\s?[-_]?\s?\d{2,4}/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !VIDEO_QUERY_NOISE.has(word))
    .slice(0, 8);
  return [course?.title, ...terms].filter(Boolean).join(" ");
}

function weakAreasFromContext(context: AgentContext, topics: WeakArea[]): WeakArea[] {
  const merged = new Map(context.memory.weakAreas.map((area) => [area.id, area]));
  for (const area of topics) merged.set(area.id, area);
  return Array.from(merged.values()).sort((a, b) => a.mastery - b.mastery).slice(0, 24);
}

export class StudyAgent {
  readonly context: AgentContext;

  constructor(context: AgentContext) {
    this.context = context;
  }

  get capabilities(): AgentCapability[] {
    return [
      {
        id: "grounded-answer",
        label: "Grounded answers",
        description: "Answers from your indexed course material only, with page citations.",
        onlineRequired: false,
      },
      {
        id: "timetable",
        label: "Weekly timetable",
        description: "Builds reading blocks weighted by course type and units.",
        onlineRequired: false,
      },
      {
        id: "reading-context",
        label: "Reading context",
        description: "Adds temporary past questions or notes to one reading block.",
        onlineRequired: false,
      },
      {
        id: "study-generation",
        label: "Flashcards, quizzes, summaries",
        description: "Scoped to a course, document, or the active reading block.",
        onlineRequired: false,
      },
      {
        id: "ocr",
        label: "Photo and sketch OCR",
        description: "Reads printed or handwritten questions, then grounds them.",
        onlineRequired: true,
      },
      {
        id: "youtube",
        label: "Video explainers",
        description: "Searches for high-quality explainers after a grounded answer.",
        onlineRequired: true,
      },
    ];
  }

  scopeFor(input: AgentAskInput): AgentScope {
    return resolveScope(this.context, input);
  }

  async ask(input: AgentAskInput): Promise<AgentAskResult> {
    const requestType = input.requestType ?? "explain";
    const scope = this.scopeFor(input);
    const parsed = parseCourseMention(input.question, this.context.courses);
    const cleanQuestion = input.courseCode
      ? input.question
      : parsed.cleanQuestion || input.question;

    const scopedChunks = this.context.chunks.filter((chunk) =>
      scope.documentIds.has(chunk.documentId),
    );
    const scopedDocuments = this.context.documents.filter((document) =>
      scope.documentIds.has(document.id),
    );

    let quiz;
    let questions;
    if (requestType === "quiz" || requestType === "practice") {
      const generated = generateQuizFromChunks({
        chunks: scopedChunks,
        documents: scopedDocuments,
        title: quizTitle(scope.course, requestType),
        topic: scope.course?.code || scope.course?.title || "My material",
        documentId:
          scopedDocuments.length === 1 ? scopedDocuments[0].id : undefined,
        count: requestType === "practice" ? 10 : 8,
      });
      if (generated) {
        quiz = generated.quiz;
        questions = generated.questions;
        await db.transaction("rw", [db.quizzes, db.questions], async () => {
          await db.quizzes.put(generated.quiz);
          await db.questions.bulkPut(generated.questions);
        });
      }
    }

    let answer = answerFromLibrary(cleanQuestion, scopedChunks, scopedDocuments, {
      documentIds: scope.documentIds,
      scopeLabel: scope.label,
      requestType: requestType === "summary" ? "summary" : "explain",
    });

    if (
      answer.citations.length === 0 &&
      questions &&
      questions.length > 0 &&
      questions[0].citation
    ) {
      const citations = questions
        .map((question) => question.citation)
        .filter((citation): citation is NonNullable<typeof citation> => Boolean(citation))
        .slice(0, 3);
      answer = {
        ...answer,
        citations,
        sourceCount: citations.length,
        confidence: "medium",
        answer:
          "I built a source-backed practice set from your material. Every question points to the page or slide it came from.",
      };
    }

    if (requestType === "flashcards" && answer.citations.length > 0) {
      answer.flashcards = groundedFlashcards(
        cleanQuestion,
        scopedChunks,
        scopedDocuments,
        8,
      );
    }

    const shouldRecommendVideos =
      answer.citations.length > 0 &&
      (requestType === "explain" || requestType === "summary") &&
      (answer.confidence !== "high" ||
        cleanQuestion.split(/\s+/).length >= 7 ||
        answer.citations.length >= 2);

    answer = {
      ...answer,
      courseId: scope.course?.id,
      courseCode: scope.course?.code || undefined,
      requestType,
      attachments: input.attachments?.length ? input.attachments : undefined,
      quizId: quiz?.id,
      agentNote: scope.course
        ? `Scoped to ${scope.course.code || scope.course.title}${
            scope.activeSession ? " and your active reading block" : ""
          }.`
        : scope.activeSession
          ? "Using your active reading block plus your library."
          : "Using your indexed library.",
    };

    await saveAnswer(answer);
    await recordAgentQuestion(scope.course?.code);
    return {
      answer,
      quiz,
      questions,
      scope,
      videoQuery: buildVideoQuery(cleanQuestion, scope.course),
      shouldRecommendVideos,
    };
  }

  async attachFile(
    file: File,
    options: AgentAttachmentOptions = {},
  ): Promise<ChatAttachment> {
    const permanent = Boolean(options.permanent);
    const document = await importFile(file, {
      courseId: options.courseId,
      sessionId: options.sessionId,
      temporary: !permanent,
      sourceKind: permanent ? "upload" : "chat",
      folder: permanent ? "Course materials" : "Chat context",
    });
    if (permanent && options.courseId) {
      const course = this.context.courses.find((item) => item.id === options.courseId);
      if (course) {
        await saveCourse({
          ...course,
          documentIds: Array.from(new Set([...course.documentIds, document.id])),
        });
      }
    }
    return {
      id: uid("chat_attach"),
      name: document.name,
      kind: file.type.startsWith("image/") ? "image" : "document",
      mimeType: file.type,
      documentId: document.id,
      temporary: !permanent,
      createdAt: isoNow(),
    };
  }

  async attachText(input: {
    name: string;
    text: string;
    courseId?: string;
    sessionId?: string;
    permanent?: boolean;
  }): Promise<ChatAttachment> {
    const document = await createTextDocument({
      name: input.name,
      text: input.text,
      courseId: input.courseId,
      sessionId: input.sessionId,
      temporary: !input.permanent,
      sourceKind: "ocr",
    });
    if (input.permanent && input.courseId) {
      const course = this.context.courses.find((item) => item.id === input.courseId);
      if (course) {
        await saveCourse({
          ...course,
          documentIds: Array.from(new Set([...course.documentIds, document.id])),
        });
      }
    }
    return {
      id: uid("chat_attach"),
      name: input.name,
      kind: "ocr",
      mimeType: "text/plain",
      documentId: document.id,
      text: input.text,
      temporary: !input.permanent,
      createdAt: isoNow(),
    };
  }

  async attachToReadingSession(
    file: File,
    session: ReadingSession,
  ): Promise<ChatAttachment> {
    const { document } = await importSessionAttachment(file, session);
    return {
      id: uid("session_attach"),
      name: document.name,
      kind: file.type.startsWith("image/") ? "image" : "document",
      mimeType: file.type,
      documentId: document.id,
      temporary: true,
      createdAt: isoNow(),
    };
  }

  async keepAttachment(attachmentId: string, courseId: string): Promise<void> {
    await makeSessionAttachmentPermanent(attachmentId, courseId);
  }

  async planTimetable(): Promise<AgentTimetableResult> {
    const generated = generateTimetable(this.context.courses);
    await saveTimetable(generated.plan, generated.slots);
    const memory = await getAgentMemory();
    await saveAgentMemory({
      ...memory,
      lastTimetableAt: isoNow(),
    });
    return generated;
  }

  nextSlot(slots: TimetableSlot[] = this.context.slots): TimetableSlot | undefined {
    return currentOrNextSlot(slots);
  }

  async refreshWeakAreas(): Promise<WeakArea[]> {
    const [topics, attempts] = await Promise.all([
      db.topics.toArray(),
      db.attempts.toArray(),
    ]);
    const weak = topics
      .filter((topic) => topic.mastery < 60)
      .map((topic) => ({
        id: `weak_${topic.id}`,
        courseId: topic.courseId,
        courseCode: topic.courseCode,
        topic: topic.name,
        mastery: topic.mastery,
        attempts: topic.attempts,
        correct: topic.correct,
        lastSeenAt:
          attempts.find((attempt) => attempt.topic === topic.name)?.completedAt ??
          topic.lastReviewedAt ??
          isoNow(),
        reason:
          topic.mastery < 45
            ? "Low mastery in recent retrieval practice."
            : "Worth a short review this week.",
      }));
    const memory = await getAgentMemory();
    await recordWeakAreas(weak);
    await saveAgentMemory({
      ...memory,
      weakAreas: weakAreasFromContext(
        { ...this.context, memory: { ...memory, weakAreas: [...memory.weakAreas, ...weak] } },
        weak,
      ),
    });
    return weak.sort((a, b) => a.mastery - b.mastery);
  }

  async recommendVideos(input: {
    question: string;
    courseCode?: string;
    limit?: number;
    forced?: boolean;
  }): Promise<AgentVideoResult> {
    if (!isOnline() || !this.context.profile.backendUrl) {
      return {
        configured: false,
        recommendations: [],
        message: isOnline()
          ? "Add an API URL in Settings to enable video recommendations."
          : "Video recommendations need a connection. Your grounded answer is still available offline.",
      };
    }
    try {
      const response = await api.youtubeSearch(this.context.profile.backendUrl, {
        query: input.question,
        courseCode: input.courseCode,
        limit: input.limit ?? 3,
      });
      if (response.recommendations.length > 0) {
        const memory = await getAgentMemory();
        await saveAgentMemory({ ...memory, lastVideoAt: isoNow() });
      }
      return response;
    } catch (error) {
      return {
        configured: true,
        recommendations: [],
        message:
          error instanceof Error
            ? error.message
            : "Video recommendations are unavailable right now.",
      };
    }
  }

  summary(): string {
    const ready = this.context.documents.filter(
      (document) => document.status === "ready" && !document.temporary,
    ).length;
    return `${this.context.courses.length} courses · ${ready} ready sources · ${this.context.slots.length} weekly blocks`;
  }
}

export async function createStudyAgent(): Promise<StudyAgent | null> {
  const { loadAgentContext } = await import("@/lib/agent/context");
  const context = await loadAgentContext();
  return context ? new StudyAgent(context) : null;
}
