import { isoNow } from "@/lib/date";
import { db } from "@/lib/db/database";
import { addSessionAttachment, getCourse, regeneratePath } from "@/lib/db/repositories";
import {
  ExtractError,
  extractFile,
  extractLink,
  type ExtractedPage,
  type ExtractedSource,
} from "@/lib/documents/extract";
import type { DriveFile } from "@/lib/drive/google-drive";
import { generateQuizForDocument, generateTopicForDocument } from "@/lib/study/generate";
import type {
  Chunk,
  Course,
  ReadingSession,
  SessionAttachment,
  StudyDocument,
  Topic,
} from "@/lib/types";
import { uid } from "@/lib/utils";

const ACCENTS: StudyDocument["accent"][] = ["mint", "butter", "lavender", "coral"];

function splitPageText(text: string, maxLength = 1300): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLength) return [clean];

  const parts: string[] = [];
  const sentences = clean.split(/(?<=[.!?])\s+/);
  let current = "";

  for (const sentence of sentences) {
    if (current && current.length + sentence.length + 1 > maxLength) {
      parts.push(current.trim());
      current = "";
    }
    current += `${sentence} `;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function chunksFromPages(documentId: string, pages: ExtractedPage[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const page of pages) {
    for (const [index, text] of splitPageText(page.text).entries()) {
      chunks.push({
        id: uid(`chunk_${documentId}_${page.page}_${index}`),
        documentId,
        page: page.page,
        heading: page.heading || `Page ${page.page}`,
        text,
      });
    }
  }
  return chunks;
}

async function nextAccent(): Promise<StudyDocument["accent"]> {
  const count = await db.documents.count();
  return ACCENTS[count % ACCENTS.length];
}

export interface ImportOptions {
  courseId?: string;
  sessionId?: string;
  temporary?: boolean;
  sourceKind?: StudyDocument["sourceKind"];
  folder?: string;
  name?: string;
}

async function createShell(input: {
  name: string;
  mimeType: string;
  sizeBytes: number;
  modifiedAt: string;
  folder: string;
  tags: string[];
  sourceUrl?: string;
  sourceKind: "upload" | "link" | "drive" | "ocr" | "session" | "chat";
  driveFileId?: string;
  courseId?: string;
  sessionId?: string;
  temporary?: boolean;
}): Promise<StudyDocument> {
  const document: StudyDocument = {
    id: uid("doc"),
    driveFileId: input.driveFileId,
    name: input.name,
    mimeType: input.mimeType,
    folder: input.folder,
    sizeBytes: input.sizeBytes,
    modifiedAt: input.modifiedAt,
    pageCount: 0,
    status: "indexing",
    progress: 12,
    tags: input.tags,
    pinned: false,
    sourceUrl: input.sourceUrl,
    sourceKind: input.sourceKind,
    accent: await nextAccent(),
    courseId: input.courseId,
    sessionId: input.sessionId,
    temporary: input.temporary,
    createdAt: isoNow(),
  };
  await db.documents.put(document);
  return document;
}

async function findOrCreateTopic(
  document: StudyDocument,
  course?: Course,
): Promise<Topic> {
  const name = document.name.replace(/\.[a-z0-9]+$/i, "").trim() || "Untitled source";
  const existing = await db.topics.where("name").equals(name).first();
  if (existing) {
    const documentIds = Array.from(new Set([...existing.documentIds, document.id]));
    const updated = { ...existing, documentIds };
    await db.topics.put(updated);
    return updated;
  }

  const topic = generateTopicForDocument(document, await db.topics.count(), course);
  await db.topics.put(topic);
  return topic;
}

async function indexExtracted(
  document: StudyDocument,
  source: ExtractedSource,
): Promise<StudyDocument> {
  const chunks = chunksFromPages(document.id, source.pages);
  if (chunks.length === 0) {
    throw new ExtractError("No readable text was found in this source.");
  }

  const readyDocument: StudyDocument = {
    ...document,
    name: source.name || document.name,
    mimeType: source.mimeType || document.mimeType,
    folder: source.folder,
    sizeBytes: source.sizeBytes,
    pageCount: source.pageCount,
    status: "ready",
    progress: 100,
    tags: source.tags.length > 0 ? source.tags : document.tags,
    lastIndexedAt: isoNow(),
    error: undefined,
  };

  const course = readyDocument.courseId
    ? await getCourse(readyDocument.courseId)
    : undefined;

  await db.transaction(
    "rw",
    [db.documents, db.chunks, db.topics, db.quizzes, db.questions],
    async () => {
      await db.documents.put(readyDocument);
      await db.chunks.bulkPut(chunks);

      if (readyDocument.temporary) return;
      const topic = await findOrCreateTopic(readyDocument, course);
      const generated = generateQuizForDocument(readyDocument, chunks, topic);
      if (generated) {
        await db.quizzes.put(generated.quiz);
        await db.questions.bulkPut(generated.questions);
      }
    },
  );

  if (!readyDocument.temporary) await regeneratePath();
  return readyDocument;
}

async function markFailed(document: StudyDocument, error: unknown): Promise<void> {
  const message =
    error instanceof ExtractError
      ? error.message
      : error instanceof Error
        ? error.message
        : "StrideApp could not read this source.";
  await db.documents.update(document.id, {
    status: "error",
    progress: 0,
    error: message,
  });
}

export async function importFile(
  file: File,
  options: ImportOptions = {},
): Promise<StudyDocument> {
  const document = await createShell({
    name: options.name ?? file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    modifiedAt: new Date(file.lastModified || Date.now()).toISOString(),
    folder:
      options.folder ??
      (options.sessionId ? "Reading session" : options.temporary ? "Temporary context" : "Uploads"),
    tags: options.temporary ? ["Temporary"] : [],
    sourceKind:
      options.sourceKind ??
      (options.sessionId ? "session" : options.temporary ? "chat" : "upload"),
    courseId: options.courseId,
    sessionId: options.sessionId,
    temporary: options.temporary,
  });

  try {
    await db.documents.update(document.id, { progress: 30 });
    const extracted = await extractFile(file);
    await db.documents.update(document.id, { progress: 72 });
    return await indexExtracted(document, extracted);
  } catch (error) {
    await markFailed(document, error);
    throw error;
  }
}

function pagesFromText(text: string, title: string): ExtractedPage[] {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/).filter((part) => part.trim());
  const pages: ExtractedPage[] = [];
  let buffer: string[] = [];
  let length = 0;
  const flush = () => {
    const body = buffer.join("\n\n").trim();
    if (!body) return;
    pages.push({
      page: pages.length + 1,
      heading: title,
      text: body,
    });
    buffer = [];
    length = 0;
  };
  for (const paragraph of paragraphs.length > 0 ? paragraphs : [clean]) {
    if (length > 0 && length + paragraph.length > 1800) flush();
    buffer.push(paragraph);
    length += paragraph.length + 2;
  }
  flush();
  return pages;
}

export async function createTextDocument(input: {
  name: string;
  text: string;
  mimeType?: string;
  courseId?: string;
  sessionId?: string;
  temporary?: boolean;
  sourceKind?: StudyDocument["sourceKind"];
}): Promise<StudyDocument> {
  const document = await createShell({
    name: input.name,
    mimeType: input.mimeType ?? "text/plain",
    sizeBytes: new Blob([input.text]).size,
    modifiedAt: isoNow(),
    folder: input.sessionId ? "Reading session" : input.temporary ? "Chat context" : "Notes",
    tags: input.temporary ? ["Temporary", "OCR"] : ["OCR"],
    sourceKind: input.sourceKind ?? "ocr",
    courseId: input.courseId,
    sessionId: input.sessionId,
    temporary: input.temporary,
  });

  try {
    const pages = pagesFromText(input.text, input.name);
    if (pages.length === 0) throw new ExtractError("No readable text was found.");
    const extracted: ExtractedSource = {
      name: input.name,
      mimeType: input.mimeType ?? "text/plain",
      sizeBytes: new Blob([input.text]).size,
      pageCount: pages.length,
      pages,
      folder: input.sessionId ? "Reading session" : "Chat context",
      tags: input.temporary ? ["Temporary", "OCR"] : ["OCR"],
      sourceKind: "upload",
    };
    const ready = await indexExtracted(document, extracted);
    return { ...ready, extractedText: input.text };
  } catch (error) {
    await markFailed(document, error);
    throw error;
  }
}

export async function importSessionAttachment(
  file: File,
  session: ReadingSession,
): Promise<{ document: StudyDocument; attachment: SessionAttachment }> {
  const document = await importFile(file, {
    courseId: session.courseId,
    sessionId: session.id,
    temporary: true,
    sourceKind: "session",
    folder: "Reading session",
  });
  const attachment: SessionAttachment = {
    id: uid("attach"),
    sessionId: session.id,
    courseId: session.courseId,
    documentId: document.id,
    name: document.name,
    kind: file.type.startsWith("image/") ? "image" : "document",
    temporary: true,
    createdAt: isoNow(),
  };
  await addSessionAttachment(attachment);
  return { document, attachment };
}

export async function importLink(
  url: string,
  options: ImportOptions = {},
): Promise<StudyDocument> {
  const document = await createShell({
    name: options.name ?? "Linked source",
    mimeType: "",
    sizeBytes: 0,
    modifiedAt: isoNow(),
    folder: options.folder ?? "Linked sources",
    tags: ["Link"],
    sourceUrl: url.trim(),
    sourceKind: options.sourceKind ?? "link",
    courseId: options.courseId,
    sessionId: options.sessionId,
    temporary: options.temporary,
  });

  try {
    await db.documents.update(document.id, { progress: 30 });
    const extracted = await extractLink(url);
    await db.documents.update(document.id, { progress: 72 });
    return await indexExtracted(document, extracted);
  } catch (error) {
    await markFailed(document, error);
    throw error;
  }
}

export async function findCachedDriveDocument(
  driveFileId: string,
  modifiedTime: string,
): Promise<StudyDocument | null> {
  const existing = await db.documents
    .where("driveFileId")
    .equals(driveFileId)
    .first();
  if (
    existing &&
    existing.status === "ready" &&
    existing.modifiedAt === modifiedTime
  ) {
    return existing;
  }
  return null;
}

export interface DriveImportInput {
  file: DriveFile;
  blob: Blob;
  filename: string;
  mimeType: string;
  folderName?: string;
}

export async function importDriveDocument(
  input: DriveImportInput,
): Promise<StudyDocument> {
  const { file } = input;
  const cached = await findCachedDriveDocument(file.id, file.modifiedTime);
  if (cached) return cached;

  const previous = await db.documents
    .where("driveFileId")
    .equals(file.id)
    .first();

  const sourceFile = new File([input.blob], input.filename, {
    type: input.mimeType,
    lastModified: file.modifiedTime
      ? new Date(file.modifiedTime).getTime()
      : Date.now(),
  });

  const extension = input.filename.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase();
  const tags = ["Drive", ...(extension ? [extension] : [])];

  const document = await createShell({
    name: input.filename,
    mimeType: input.mimeType,
    sizeBytes: sourceFile.size,
    modifiedAt: file.modifiedTime || isoNow(),
    folder: input.folderName?.trim() || "Google Drive",
    tags,
    sourceUrl: file.webViewLink,
    sourceKind: "drive",
    driveFileId: file.id,
  });

  try {
    await db.documents.update(document.id, { progress: 30 });
    const extracted = await extractFile(sourceFile);
    await db.documents.update(document.id, { progress: 72 });
    const ready = await indexExtracted(document, extracted);
    if (previous && previous.id !== ready.id) {
      await deleteDocumentAndData(previous.id);
    }
    return ready;
  } catch (error) {
    await markFailed(document, error);
    throw error;
  }
}

export async function deleteDocumentAndData(documentId: string): Promise<void> {
  const documentQuizzes = await db.quizzes.toArray();
  const quizIds = documentQuizzes
    .filter((quiz) => quiz.documentId === documentId)
    .map((quiz) => quiz.id);

  const topics = await db.topics.toArray();
  const relatedTopics = topics.filter((topic) => topic.documentIds.includes(documentId));
  const removedTopicNames = relatedTopics
    .filter((topic) => topic.documentIds.length <= 1)
    .map((topic) => topic.name);

  const topicQuizIds = documentQuizzes
    .filter((quiz) => removedTopicNames.includes(quiz.topic))
    .map((quiz) => quiz.id);
  const allQuizIds = Array.from(new Set([...quizIds, ...topicQuizIds]));

  await db.transaction(
    "rw",
    [db.documents, db.chunks, db.quizzes, db.questions, db.topics, db.paths],
    async () => {
      await db.documents.delete(documentId);
      await db.chunks.where("documentId").equals(documentId).delete();
      if (allQuizIds.length > 0) {
        await db.quizzes.bulkDelete(allQuizIds);
        await db.questions.where("quizId").anyOf(allQuizIds).delete();
      }
      for (const topic of relatedTopics) {
        if (topic.documentIds.length <= 1) {
          await db.topics.delete(topic.id);
        } else {
          await db.topics.put({
            ...topic,
            documentIds: topic.documentIds.filter((id) => id !== documentId),
          });
        }
      }
    },
  );

  await regeneratePath();
}
