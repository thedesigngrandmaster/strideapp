import { isoNow } from "@/lib/date";
import { sentences } from "@/lib/study/retrieval";
import type { Chunk, Citation, Quiz, QuizQuestion, StudyDocument, Topic } from "@/lib/types";
import { uid } from "@/lib/utils";

const COMMON_WORDS = new Set([
  "about", "above", "after", "again", "against", "also", "although", "among", "another",
  "answer", "because", "before", "being", "below", "between", "could", "describe", "does",
  "during", "each", "either", "example", "first", "following", "found", "from", "given",
  "however", "important", "include", "including", "into", "itself", "might", "more", "most",
  "must", "other", "ought", "over", "same", "should", "since", "some", "such", "than",
  "that", "their", "there", "these", "they", "this", "those", "through", "under", "until",
  "using", "very", "what", "when", "where", "which", "while", "with", "within", "would",
  "your", "yours", "study", "source", "document", "material", "notes", "page", "topic",
]);

interface Candidate {
  chunk: Chunk;
  sentence: string;
  blanked: string;
  answer: string;
}

function sentenceCandidates(chunks: Chunk[]): Candidate[] {
  const seen = new Set<string>();
  const candidates: Candidate[] = [];

  for (const chunk of chunks) {
    for (const sentence of sentences(chunk.text)) {
      const normalized = sentence.toLowerCase().replace(/\s+/g, " ").trim();
      if (normalized.length < 45 || normalized.length > 300) continue;
      if (seen.has(normalized)) continue;

      const words = sentence.match(/\b[A-Za-z][A-Za-z0-9'-]{4,}\b/g) ?? [];
      const ranked = words
        .map((word) => {
          const lower = word.toLowerCase();
          let score = word.length;
          if (/^[A-Z]/.test(word)) score += 1.5;
          if (COMMON_WORDS.has(lower)) score -= 8;
          if (/^\d/.test(word)) score -= 4;
          return { word, score };
        })
        .filter((item) => item.score >= 5)
        .sort((a, b) => b.score - a.score);

      const best = ranked[0];
      if (!best) continue;

      const escaped = best.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const blanked = sentence.replace(new RegExp(`\\b${escaped}\\b`), "_____");
      if (!blanked.includes("_____")) continue;

      seen.add(normalized);
      candidates.push({ chunk, sentence, blanked, answer: best.word });
    }
  }

  return candidates;
}

function poolFrom(candidates: Candidate[]): string[] {
  const values = candidates
    .map((candidate) => candidate.answer)
    .filter((value) => value.length >= 4);
  return Array.from(new Map(values.map((value) => [value.toLowerCase(), value])).values());
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function citationFor(document: StudyDocument, chunk: Chunk, snippet: string): Citation {
  return {
    chunkId: chunk.id,
    documentId: document.id,
    documentName: document.name,
    page: chunk.page,
    heading: chunk.heading,
    snippet,
  };
}

export interface GeneratedQuiz {
  quiz: Quiz;
  questions: QuizQuestion[];
}

export function generateQuizForDocument(
  document: StudyDocument,
  chunks: Chunk[],
  topic: Topic,
  requestedCount = 8,
): GeneratedQuiz | null {
  if (chunks.length === 0) return null;

  const candidates = sentenceCandidates(chunks);
  if (candidates.length === 0) return null;

  const pool = poolFrom(candidates);
  if (pool.length < 4) return null;

  const selected = shuffle(candidates).slice(0, Math.min(requestedCount, 10));
  const questions: QuizQuestion[] = [];

  for (const candidate of selected) {
    const distractors = pool
      .filter((term) => term.toLowerCase() !== candidate.answer.toLowerCase())
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    if (distractors.length < 3) continue;

    const options = shuffle([candidate.answer, ...distractors]);
    const correctIndex = options.findIndex(
      (option) => option.toLowerCase() === candidate.answer.toLowerCase(),
    );
    if (correctIndex < 0) continue;

    questions.push({
      id: uid("q"),
      quizId: "",
      prompt: `From “${document.name}” (p. ${candidate.chunk.page}): “${candidate.blanked}”`,
      options,
      correctIndex,
      explanation: `Your source says: “${candidate.sentence}”`,
      topic: topic.name,
      difficulty: 2,
      citation: citationFor(document, candidate.chunk, candidate.sentence),
    });
  }

  if (questions.length < 3) return null;

  const quiz: Quiz = {
    id: uid("quiz"),
    title: `${document.name} — source check`,
    topic: topic.name,
    description: `Generated from ${questions.length} passages in ${document.name}. Every answer is tied to a page or slide in your source.`,
    documentId: document.id,
    difficulty: 2,
    createdAt: isoNow(),
    estimatedMinutes: Math.max(3, Math.ceil(questions.length * 0.75)),
  };

  return {
    quiz,
    questions: questions.map((question) => ({ ...question, quizId: quiz.id })),
  };
}

export function generateQuizFromChunks(input: {
  chunks: Chunk[];
  documents: StudyDocument[];
  title: string;
  topic: string;
  documentId?: string;
  count?: number;
}): GeneratedQuiz | null {
  const { chunks, documents, title, topic, documentId, count = 8 } = input;
  if (chunks.length === 0) return null;
  const candidates = sentenceCandidates(chunks);
  const pool = poolFrom(candidates);
  if (pool.length < 4) return null;
  const selected = shuffle(candidates).slice(0, Math.min(count, 10));
  const questions: QuizQuestion[] = [];
  for (const candidate of selected) {
    const document = documents.find((item) => item.id === candidate.chunk.documentId);
    if (!document) continue;
    const distractors = pool
      .filter((term) => term.toLowerCase() !== candidate.answer.toLowerCase())
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    if (distractors.length < 3) continue;
    const options = shuffle([candidate.answer, ...distractors]);
    const correctIndex = options.findIndex(
      (option) => option.toLowerCase() === candidate.answer.toLowerCase(),
    );
    if (correctIndex < 0) continue;
    questions.push({
      id: uid("q"),
      quizId: "",
      prompt: `From “${document.name}” (p. ${candidate.chunk.page}): “${candidate.blanked}”`,
      options,
      correctIndex,
      explanation: `Your source says: “${candidate.sentence}”`,
      topic,
      difficulty: 2,
      citation: citationFor(document, candidate.chunk, candidate.sentence),
    });
  }
  if (questions.length < 3) return null;
  const quiz: Quiz = {
    id: uid("quiz"),
    title,
    topic,
    description: `Generated from ${questions.length} passages in your own sources. Every answer is tied to a page or slide.`,
    documentId,
    difficulty: 2,
    createdAt: isoNow(),
    estimatedMinutes: Math.max(3, Math.ceil(questions.length * 0.75)),
  };
  return {
    quiz,
    questions: questions.map((question) => ({ ...question, quizId: quiz.id })),
  };
}

export function generateTopicForDocument(
  document: StudyDocument,
  index: number,
  course?: { id: string; code: string; title: string },
): Topic {
  const accents: Topic["accent"][] = ["mint", "butter", "lavender", "coral"];
  const title = document.name.replace(/\.[a-z0-9]+$/i, "").trim();
  return {
    id: uid("topic"),
    name: title || "Untitled source",
    course: course?.code || course?.title || "Personal library",
    courseId: course?.id ?? document.courseId,
    courseCode: course?.code,
    mastery: 0,
    attempts: 0,
    correct: 0,
    ease: 2.5,
    intervalDays: 1,
    accent: accents[index % accents.length],
    documentIds: [document.id],
  };
}
