import { isoNow } from "@/lib/date";
import type { Chunk, Citation, Confidence, StudyAnswer, StudyDocument } from "@/lib/types";
import { uid } from "@/lib/utils";
import {
  bestSentences,
  documentForChunk,
  scoreChunks,
  snippetFor,
} from "@/lib/study/retrieval";

export const SUGGESTED_QUESTIONS = [
  "Why do cells need oxygen?",
  "What is an eigenvector, in plain language?",
  "Why do we forget things we studied?",
  "How does glycolysis produce ATP?",
  "What is the difference between proactive and retroactive interference?",
  "What does the evidence say about spacing and testing?",
];

interface CuratedAnswer {
  keys: string[];
  answer: string;
  chunkIds: string[];
  confidence: Confidence;
}

const CURATED: CuratedAnswer[] = [
  {
    keys: ["why do cells need oxygen", "why do cells need oxygen to make atp", "why is oxygen important in cellular respiration"],
    answer:
      "Oxygen is the final electron acceptor in the electron transport chain, which sits in the inner mitochondrial membrane. NADH and FADH2 pass electrons through complexes I–IV to oxygen, and oxygen combines with electrons and protons to form water. That electron flow pumps protons into the intermembrane space, and ATP synthase uses the resulting gradient to make ATP. Without oxygen, the chain backs up, NADH cannot be reoxidized, and the cell makes far less ATP — which is why fermentation is only a short-term fallback.",
    chunkIds: ["chunk_cell_3", "chunk_cell_4"],
    confidence: "high",
  },
  {
    keys: ["what is an eigenvector", "what is an eigenvector in plain language", "define eigenvector", "eigenvector meaning"],
    answer:
      "An eigenvector is a direction that a matrix does not rotate. For a square matrix A, a nonzero vector v is an eigenvector when Av = λv. The matrix may stretch or shrink v, but it keeps it on the same line. The scalar λ is the eigenvalue: the factor by which that direction is scaled. The zero vector is excluded by definition.",
    chunkIds: ["chunk_linear_1"],
    confidence: "high",
  },
  {
    keys: ["why do we forget things we studied", "why do we forget", "why do we forget things", "causes of forgetting"],
    answer:
      "Your notes describe forgetting as several different processes rather than one. Decay theory says traces fade over time. Interference theory says other memories get in the way: proactive interference is old learning blocking new learning, while retroactive interference is new learning disrupting old memories. Retrieval failure is different again — the memory may still be stored, but the right cue is missing. Matching context and state at encoding and retrieval can reduce cue-dependent forgetting.",
    chunkIds: ["chunk_memory_3"],
    confidence: "high",
  },
  {
    keys: ["how does glycolysis produce atp", "what is glycolysis", "how does glycolysis work", "net atp from glycolysis"],
    answer:
      "Glycolysis takes place in the cytosol and splits one glucose molecule into two pyruvate molecules. It uses two ATP to prime the sugar and later produces four ATP, for a net gain of two ATP, plus two NADH. The pathway does not require oxygen. Phosphofructokinase-1 is the main rate-limiting enzyme: ATP and citrate inhibit it, while AMP and fructose-2,6-bisphosphate activate it.",
    chunkIds: ["chunk_cell_1"],
    confidence: "high",
  },
  {
    keys: ["what is the krebs cycle", "what does the krebs cycle produce", "citric acid cycle", "what happens in the krebs cycle"],
    answer:
      "Pyruvate is first oxidized to acetyl-CoA by pyruvate dehydrogenase, releasing CO2 and producing NADH. The Krebs cycle then oxidizes acetyl-CoA and produces NADH, FADH2, and GTP or ATP. Per glucose, the cycle turns twice. The cycle itself produces only two ATP equivalents per glucose; most of the energy is carried by NADH and FADH2 to the electron transport chain.",
    chunkIds: ["chunk_cell_2"],
    confidence: "high",
  },
  {
    keys: ["what is the best way to study", "how do i study better", "how should i study", "spacing and testing", "active recall"],
    answer:
      "The evidence in your notes points to short, repeated sessions with active recall. The spacing effect shows that material studied across multiple sessions is remembered better than the same total time in one session. The testing effect shows that retrieving information strengthens memory more than rereading it. Interleaving related topics also improves discrimination and transfer. In practice: spread the work out, quiz yourself, and mix related topics rather than highlighting passively.",
    chunkIds: ["chunk_memory_4"],
    confidence: "high",
  },
  {
    keys: ["what is working memory", "how many chunks can working memory hold", "working memory capacity"],
    answer:
      "Working memory is a limited-capacity system for holding and manipulating information over short periods. Baddeley's model includes a central executive, a phonological loop, a visuospatial sketchpad, and an episodic buffer. Capacity is often described as about four chunks, not seven. Chunking and rehearsal expand effective capacity by grouping information into meaningful units.",
    chunkIds: ["chunk_memory_2"],
    confidence: "high",
  },
  {
    keys: ["does sleep help memory", "sleep and memory", "sleep and consolidation", "why is sleep important for studying"],
    answer:
      "Sleep supports memory consolidation, especially during slow-wave sleep. During consolidation, hippocampal traces are gradually integrated into neocortical networks. Sleep deprivation impairs encoding and increases susceptibility to false memories. Studying immediately before sleep can benefit retention, but only when the material has been encoded with attention.",
    chunkIds: ["chunk_memory_5"],
    confidence: "high",
  },
];

function normalize(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  return document?.tags[0];
}

function curatedAnswer(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
): StudyAnswer | null {
  const normalized = normalize(question);
  const match = CURATED.find(
    (item) =>
      item.keys.includes(normalized) ||
      item.keys.some((key) => normalized.includes(key)),
  );
  if (!match) return null;

  const citations = match.chunkIds
    .map((id) => chunks.find((chunk) => chunk.id === id))
    .filter((chunk): chunk is Chunk => Boolean(chunk))
    .map((chunk) => citationFor(chunk, documents, question))
    .filter((citation): citation is Citation => Boolean(citation));

  if (citations.length === 0) return null;

  return {
    id: uid("ans"),
    question,
    answer: match.answer,
    citations,
    createdAt: isoNow(),
    pinned: false,
    mode: "local",
    confidence: match.confidence,
    topic: topicFor(
      citations
        .map((citation) => chunks.find((chunk) => chunk.id === citation.chunkId))
        .filter((chunk): chunk is Chunk => Boolean(chunk)),
      documents,
    ),
    sourceCount: citations.length,
  };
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
        "I couldn't find a passage in your library that answers that yet. Try using a term from your notes, or index the relevant document first. I won't answer from outside your sources.",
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

/**
 * Answers strictly from cached chunks. No network, no model, no outside knowledge.
 * Curated answers exist only to make the seeded demo read naturally; they are still
 * backed by real chunk ids and are discarded if those chunks are missing.
 */
export function answerFromLibrary(
  question: string,
  chunks: Chunk[],
  documents: StudyDocument[],
): StudyAnswer {
  return (
    curatedAnswer(question, chunks, documents) ??
    extractiveAnswer(question, chunks, documents)
  );
}
