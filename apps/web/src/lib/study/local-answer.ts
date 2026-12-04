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

function extractiveAnswer(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
): StudyAnswer {
  const ranked = scoreChunks(question, chunks);
  const top = ranked.filter((item) => item.score >= 2.2).slice(0, 3);

  if (top.length === 0) {
    return {
      id: uid("ans"),
      question,
      answer:
        "I couldn't find a passage in your library that answers that yet. Try using a term from your notes, or add the relevant document first. I won't answer from outside your sources.",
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
    confidence === "low"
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
): StudyAnswer {
  return extractiveAnswer(question, chunks, documents);
}
