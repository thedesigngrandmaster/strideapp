import type { Citation, StudyAnswer } from "@/lib/types";

const STOPWORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "because",
  "been",
  "before",
  "being",
  "between",
  "could",
  "does",
  "each",
  "from",
  "have",
  "into",
  "more",
  "most",
  "other",
  "over",
  "such",
  "than",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "under",
  "using",
  "what",
  "when",
  "where",
  "which",
  "while",
  "with",
  "would",
  "your",
]);

const DEFINITION_CUE =
  /\b(is|are|means|refers to|is called|defined as|occurs when|happens when|because|so that|used to)\b/i;

export interface SimpleTerm {
  term: string;
  meaning: string;
  citation: Citation | undefined;
}

export interface SimpleExplanation {
  summary: string;
  steps: string[];
  terms: SimpleTerm[];
  citations: Citation[];
}

function sentences(value: string): string[] {
  return value
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 12);
}

function sourceText(answer: StudyAnswer, citations: Citation[]): string {
  const fromAnswer = answer.answer
    .replace(/^[^\n]*\n\n/, "")
    .replace(/\s*\[\d+\]\s*/g, " ")
    .trim();
  const fromSources = citations.map((citation) => citation.snippet).join(" ");
  return `${fromAnswer} ${fromSources}`.trim();
}

function keyTerms(answer: StudyAnswer, citations: Citation[]): string[] {
  const text = `${answer.question} ${citations.map((citation) => citation.heading ?? "").join(" ")}`;
  const counts = new Map<string, number>();
  for (const raw of text.split(/[^A-Za-z0-9-]+/)) {
    const word = raw.trim().toLowerCase();
    if (word.length < 4 || word.length > 28 || STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || right[0].length - left[0].length)
    .slice(0, 4)
    .map(([word]) => word);
}

function cleanSentence(sentence: string): string {
  return sentence
    .replace(/\s*\[\d+\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Builds a plain-language breakdown from the answer and the exact passages it
 * cited. This is deliberately extractive: it cannot invent a friendlier fact
 * that the learner's material does not contain.
 */
export function explainSimply(
  answer: StudyAnswer,
  citations: Citation[],
): SimpleExplanation {
  const text = sourceText(answer, citations);
  const all = sentences(text);
  const definitions = all.filter((sentence) => DEFINITION_CUE.test(sentence));
  const chosen = [...definitions, ...all].filter(
    (sentence, index, list) =>
      list.findIndex((candidate) => candidate.toLowerCase() === sentence.toLowerCase()) ===
      index,
  );

  const summary =
    cleanSentence(definitions[0] ?? all[0] ?? answer.answer.split("\n")[0]) ||
    "There is no supporting passage to simplify.";

  const steps = chosen
    .filter((sentence) => cleanSentence(sentence) !== summary)
    .slice(0, 3)
    .map((sentence) => cleanSentence(sentence));

  const terms = keyTerms(answer, citations)
    .map((term) => {
      const match = all.find((sentence) =>
        sentence.toLowerCase().includes(term),
      );
      if (!match) return null;
      return {
        term,
        meaning: cleanSentence(match),
        citation: citations.find((citation) =>
          citation.snippet.toLowerCase().includes(term),
        ),
      } satisfies SimpleTerm;
    })
    .filter((term): term is SimpleTerm => Boolean(term))
    .slice(0, 3);

  return {
    summary,
    steps,
    terms,
    citations,
  };
}
