import type { Chunk, StudyDocument } from "@/lib/types";

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "because", "by", "can", "could", "did", "do",
  "does", "for", "from", "had", "has", "have", "how", "i", "if", "in", "into", "is", "it",
  "its", "me", "my", "of", "on", "or", "our", "please", "should", "so", "that", "the", "their",
  "them", "then", "there", "these", "they", "this", "to", "was", "we", "were", "what", "when",
  "where", "which", "who", "why", "will", "with", "would", "you", "your", "about", "explain",
  "tell", "give", "according", "notes", "note", "material", "materials", "document", "documents",
  "say", "says", "said", "mean", "means", "meaning", "work", "works", "using", "use",
  "app", "application", "called", "name", "title", "chatbot", "assistant", "stride", "strideapp",
  "current", "date", "day", "now", "time", "today",
]);

export interface ScoredChunk {
  chunk: Chunk;
  score: number;
  matchedTerms: string[];
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^['-]+|['-]+$/g, ""))
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word))
    .map(stem);
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function tokenCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokenize(text)) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

export function scoreChunks(question: string, chunks: Chunk[]): ScoredChunk[] {
  const terms = Array.from(new Set(tokenize(question)));
  if (terms.length === 0) return [];

  const phrase = question.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

  return chunks
    .map((chunk) => {
      const text = `${chunk.heading} ${chunk.text}`.toLowerCase();
      const counts = tokenCounts(text);
      const headingCounts = tokenCounts(chunk.heading);
      let score = 0;
      const matchedTerms: string[] = [];

      for (const term of terms) {
        const occurrences = counts.get(term) ?? 0;
        if (occurrences > 0) {
          matchedTerms.push(term);
          score += 1 + Math.log(occurrences);
        }
        if ((headingCounts.get(term) ?? 0) > 0) {
          score += 1.4;
        }
      }

      if (phrase.length > 8 && text.includes(phrase)) {
        score += 4;
      }

      // Reward chunks that cover more of the question's vocabulary.
      const coverage = matchedTerms.length / terms.length;
      score += coverage * 2;

      return { chunk, score, matchedTerms };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20);
}

export function bestSentences(
  chunk: Chunk,
  question: string,
  count = 2,
): string[] {
  const terms = Array.from(new Set(tokenize(question)));
  const list = sentences(chunk.text);
  if (list.length === 0) return [chunk.text.slice(0, 260)];

  const scored = list.map((sentence, index) => {
    const sentenceTerms = new Set(tokenize(sentence));
    let score = 0;
    for (const term of terms) {
      if (sentenceTerms.has(term)) score += 1;
    }
    if (/because|therefore|thus|so that|results in|means/i.test(sentence)) score += 0.6;
    if (index === 0) score += 0.3;
    return { sentence, score, index };
  });

  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
}

export function documentForChunk(
  chunk: Chunk,
  documents: StudyDocument[],
): StudyDocument | undefined {
  return documents.find((document) => document.id === chunk.documentId);
}

export function snippetFor(chunk: Chunk, question: string): string {
  const [first] = bestSentences(chunk, question, 1);
  return (first ?? chunk.text).slice(0, 260);
}
