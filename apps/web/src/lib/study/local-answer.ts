import { isoNow } from "@/lib/date";
import type { Chunk, Citation, Confidence, StudyAnswer, StudyDocument } from "@/lib/types";
import { uid } from "@/lib/utils";
import {
  bestSentences,
  documentForChunk,
  scoreChunks,
  snippetFor,
} from "@/lib/study/retrieval";

/**
 * Suggestions are derived from the learner's own sources. There are no canned
 * subject questions, because an empty library should stay honestly empty.
 */
export function suggestedQuestions(
  chunks: Chunk[],
  documents: StudyDocument[],
  limit = 6,
): string[] {
  const questions: string[] = [];
  const seen = new Set<string>();

  const add = (question: string) => {
    const key = question.toLowerCase();
    if (questions.length >= limit || seen.has(key)) return;
    seen.add(key);
    questions.push(question);
  };

  for (const document of documents.filter((item) => item.status === "ready").slice(0, 3)) {
    add(`What are the key ideas in ${document.name}?`);
  }

  const headings = Array.from(
    new Set(
      chunks
        .map((chunk) => chunk.heading.trim())
        .filter(
          (heading) =>
            heading.length >= 5 &&
            heading.length <= 72 &&
            !/^page \d+$/i.test(heading) &&
            !heading.toLowerCase().endsWith(":"),
        ),
    ),
  );

  for (const heading of headings) {
    add(`What do my notes say about ${heading.replace(/[.?!]+$/, "")}?`);
    if (questions.length >= limit) break;
  }

  return questions;
}

function citationFor(
  chunk: Chunk,
  documents: StudyDocument[],
  question: string,
  snippet?: string,
): Citation | null {
  const document = documentForChunk(chunk, documents);
  if (!document) return null;
  return {
    chunkId: chunk.id,
    documentId: document.id,
    documentName: document.name,
    page: chunk.page,
    heading: chunk.heading,
    snippet: snippet ?? snippetFor(chunk, question),
  };
}

function topicFor(chunks: Chunk[], documents: StudyDocument[]): string | undefined {
  const first = chunks[0];
  if (!first) return undefined;
  const document = documentForChunk(first, documents);
  return document?.name.replace(/\.[a-z0-9]+$/i, "");
}

export interface AnswerScope {
  documentIds?: Set<string>;
  scopeLabel?: string;
  requestType?: "explain" | "summary";
}

function extractiveAnswer(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
  scope: AnswerScope = {},
): StudyAnswer {
  const scopedChunks = scope.documentIds
    ? chunks.filter((chunk) => scope.documentIds?.has(chunk.documentId))
    : chunks;
  const ranked = scoreChunks(question, scopedChunks);
  const top = ranked.filter((item) => item.score >= 2.2).slice(0, 3);

  if (top.length === 0) {
    return {
      id: uid("ans"),
      question,
      answer: scope.documentIds && scope.documentIds.size === 0
        ? "I couldn't find any indexed material for that scope yet. Add the course's PDFs, slides, or notes first. I won't answer from outside your sources."
        : `I couldn't find a passage in ${scope.scopeLabel ? `the ${scope.scopeLabel} material` : "your library"} that answers that yet. Try using a term from your notes, or add the relevant document first. I won't answer from outside your sources.`,
      citations: [],
      createdAt: isoNow(),
      pinned: false,
      mode: "local",
      confidence: "none",
      sourceCount: 0,
    };
  }

  const citations: Citation[] = [];
  const parts: string[] = [];

  top.forEach((item, index) => {
    const citation = citationFor(item.chunk, documents, question);
    if (!citation) return;
    citations.push(citation);
    const selected = bestSentences(item.chunk, question, index === 0 ? 2 : 1);
    if (selected.length > 0) {
      parts.push(`${selected.join(" ")} [${citations.length}]`);
    }
  });

  const coverage = top[0].matchedTerms.length;
  const confidence: Confidence =
    top[0].score >= 5 && coverage >= 2 ? "high" : top[0].score >= 3.4 ? "medium" : "low";

  const intro =
    scope.requestType === "summary"
      ? "Here is a grounded summary from the strongest passages in your material:"
      : confidence === "low"
        ? "This is the closest passage I found — it may only partially answer the question. Here is what your notes say:"
        : "Here is what your library says:";

  return {
    id: uid("ans"),
    question,
    answer: `${intro}\n\n${parts.join(" ")}`,
    citations,
    createdAt: isoNow(),
    pinned: false,
    mode: "local",
    confidence,
    topic: topicFor(top.map((item) => item.chunk), documents),
    sourceCount: citations.length,
  };
}

/** Answers strictly from cached chunks. No network, no model, no outside knowledge. */
export function answerFromLibrary(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
  scope: AnswerScope = {},
): StudyAnswer {
  return extractiveAnswer(question, chunks, documents, scope);
}

export function groundedFlashcards(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
  limit = 8,
): import("@/lib/types").Flashcard[] {
  const ranked = scoreChunks(question, chunks).slice(0, Math.max(limit, 4));
  const cards: import("@/lib/types").Flashcard[] = [];
  for (const item of ranked) {
    const document = documentForChunk(item.chunk, documents);
    if (!document) continue;
    const best = bestSentences(item.chunk, question, 2).join(" ");
    if (!best) continue;
    cards.push({
      id: uid("card"),
      front: item.chunk.heading && item.chunk.heading.length > 4
        ? `Explain: ${item.chunk.heading.replace(/[.?!]+$/, "")}`
        : `What does ${document.name} say about this?`,
      back: best.slice(0, 620),
      citation: {
        chunkId: item.chunk.id,
        documentId: document.id,
        documentName: document.name,
        page: item.chunk.page,
        heading: item.chunk.heading,
        snippet: best.slice(0, 260),
      },
    });
    if (cards.length >= limit) break;
  }
  return cards;
}
