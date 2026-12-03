import { API_URL, META_LAST_SYNC, META_SEED_KEY, SEED_VERSION } from "@/lib/constants";
import { dateKey } from "@/lib/date";
import { db, openDatabase } from "@/lib/db/database";
import type {
  Chunk,
  Citation,
  LearningPath,
  PathStep,
  Profile,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  StudyAnswer,
  StudyDocument,
  Topic,
  XpEvent,
} from "@/lib/types";

function at(daysAgo: number, hour = 19, minute = 12): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function agoHours(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function cite(
  chunk: Chunk,
  document: StudyDocument,
  snippet: string,
): Citation {
  return {
    chunkId: chunk.id,
    documentId: document.id,
    documentName: document.name,
    page: chunk.page,
    heading: chunk.heading,
    snippet,
  };
}

const profile: Profile = {
  id: "me",
  name: "Samuel Amanze",
  email: "officialsammy61@gmail.com",
  university: "Lagos State University",
  level: "400 Level",
  faculty: "Faculty of Science",
  department: "Department of Computer Science",
  courseOfStudy: "B.Sc. Computer Science",
  schoolEmail: "",
  personalEmail: "officialsammy61@gmail.com",
  preferredEmail: "personal",
  xp: 1240,
  streak: 6,
  longestStreak: 9,
  lastActiveDate: dateKey(new Date(Date.now() - 24 * 60 * 60 * 1000)),
  freezeCount: 2,
  freezesUsed: 1,
  dailyGoalXp: 60,
  notificationsEnabled: false,
  reminderHour: 19,
  createdAt: at(30, 9),
  onboarded: false,
  demoMode: true,
  backendUrl: API_URL,
  aiMode: "local",
  storagePersisted: false,
  theme: "light",
};

const documents: StudyDocument[] = [
  {
    id: "doc_cell",
    driveFileId: "drive_cell_7",
    name: "Cell Biology — Ch. 7 Cellular Respiration",
    mimeType: "application/pdf",
    folder: "Biology 201 / Lecture Notes",
    sizeBytes: 4_812_000,
    modifiedAt: at(5, 14),
    pageCount: 42,
    status: "ready",
    progress: 100,
    tags: ["Biology", "Midterm"],
    pinned: true,
    lastIndexedAt: at(5, 14, 32),
    accent: "mint",
  },
  {
    id: "doc_linear",
    driveFileId: "drive_linear_4",
    name: "Linear Algebra — Lecture 4: Eigenvalues",
    mimeType: "application/pdf",
    folder: "MATH 221 / Lectures",
    sizeBytes: 2_148_000,
    modifiedAt: at(9, 11),
    pageCount: 28,
    status: "ready",
    progress: 100,
    tags: ["Math", "Problem sets"],
    pinned: true,
    lastIndexedAt: at(9, 11, 24),
    accent: "lavender",
  },
  {
    id: "doc_memory",
    driveFileId: "drive_memory_3",
    name: "Cognitive Psychology — Memory & Forgetting",
    mimeType: "application/pdf",
    folder: "PSY 310 / Readings",
    sizeBytes: 6_402_000,
    modifiedAt: at(13, 16),
    pageCount: 35,
    status: "ready",
    progress: 100,
    tags: ["Psychology", "Final"],
    pinned: false,
    lastIndexedAt: at(13, 16, 51),
    accent: "butter",
  },
  {
    id: "doc_chem",
    driveFileId: "drive_chem_2",
    name: "Organic Chemistry — Reaction Mechanisms",
    mimeType: "application/pdf",
    folder: "CHEM 240 / Slides",
    sizeBytes: 8_920_000,
    modifiedAt: at(0, 8),
    pageCount: 64,
    status: "indexing",
    progress: 62,
    tags: ["Chemistry"],
    pinned: false,
    accent: "coral",
  },
];

const chunks: Chunk[] = [
  {
    id: "chunk_cell_1",
    documentId: "doc_cell",
    page: 3,
    heading: "Glycolysis",
    text: "Glycolysis takes place in the cytosol and splits one glucose molecule into two molecules of pyruvate. The pathway uses two ATP to prime the sugar and later produces four ATP, for a net gain of two ATP. NAD+ is reduced to NADH. Because oxygen is not required, glycolysis is anaerobic. The three regulatory enzymes are hexokinase, phosphofructokinase-1, and pyruvate kinase. Phosphofructokinase-1 is the main rate-limiting step and is inhibited by ATP and citrate, and activated by AMP and fructose-2,6-bisphosphate.",
  },
  {
    id: "chunk_cell_2",
    documentId: "doc_cell",
    page: 8,
    heading: "Mitochondria and the Krebs cycle",
    text: "Pyruvate is transported into the mitochondrial matrix and oxidized by pyruvate dehydrogenase to acetyl-CoA, releasing CO2 and producing NADH. The Krebs cycle, also called the citric acid cycle, oxidizes acetyl-CoA and produces NADH, FADH2, and GTP or ATP. Per glucose, the cycle turns twice. The cycle takes place in the mitochondrial matrix. Its intermediates include citrate, isocitrate, alpha-ketoglutarate, succinyl-CoA, succinate, fumarate, malate, and oxaloacetate. The cycle itself produces only two ATP equivalents per glucose; most of the energy is carried by NADH and FADH2.",
  },
  {
    id: "chunk_cell_3",
    documentId: "doc_cell",
    page: 14,
    heading: "Electron transport chain and oxygen",
    text: "The electron transport chain is embedded in the inner mitochondrial membrane. NADH and FADH2 donate electrons to complexes I and II, and the electrons pass through complexes III and IV to oxygen, the final electron acceptor. Oxygen combines with electrons and protons to form water. As electrons move, complexes I, III, and IV pump protons into the intermembrane space, creating a proton gradient. ATP synthase uses that gradient to make ATP by chemiosmosis. Without oxygen, the chain backs up, NADH cannot be reoxidized, and cells make far less ATP.",
  },
  {
    id: "chunk_cell_4",
    documentId: "doc_cell",
    page: 21,
    heading: "Fermentation",
    text: "When oxygen is unavailable, cells regenerate NAD+ through fermentation so glycolysis can continue. Muscle cells reduce pyruvate to lactate, while yeast converts pyruvate to ethanol and carbon dioxide. Fermentation yields no additional ATP beyond glycolysis, so it is a short-term strategy. Lactate is later transported to the liver and can be converted back to glucose through the Cori cycle.",
  },
  {
    id: "chunk_cell_5",
    documentId: "doc_cell",
    page: 27,
    heading: "ATP yield and regulation",
    text: "The complete oxidation of one glucose molecule yields about 30 to 32 ATP in eukaryotic cells: two from glycolysis, two from the Krebs cycle as GTP or ATP, and roughly 26 to 28 from oxidative phosphorylation. The exact number depends on the shuttle used for cytosolic NADH and on proton leak. Cells regulate respiration by feedback inhibition: high ATP and citrate slow glycolysis, while a low energy charge, meaning high AMP, and calcium signal demand.",
  },
  {
    id: "chunk_linear_1",
    documentId: "doc_linear",
    page: 5,
    heading: "Eigenvalues and eigenvectors",
    text: "An eigenvector of a square matrix A is a nonzero vector v such that Av = lambda v for some scalar lambda. The scalar lambda is the eigenvalue associated with v. Geometrically, an eigenvector is a direction that A stretches or compresses without rotating. The eigenvalue tells you the factor by which the vector is scaled. A matrix may have real or complex eigenvalues, and eigenvectors are never the zero vector.",
  },
  {
    id: "chunk_linear_2",
    documentId: "doc_linear",
    page: 9,
    heading: "The characteristic polynomial",
    text: "To find eigenvalues, solve det(A - lambda I) = 0, the characteristic equation. The left side is a polynomial of degree n for an n by n matrix. The eigenvalues are its roots. The algebraic multiplicity is the number of times a root appears; the geometric multiplicity is the dimension of the eigenspace ker(A - lambda I). Geometric multiplicity is always at least one and never exceeds algebraic multiplicity.",
  },
  {
    id: "chunk_linear_3",
    documentId: "doc_linear",
    page: 13,
    heading: "Diagonalization",
    text: "A matrix A is diagonalizable if A = P D P inverse, where D is diagonal and the columns of P are linearly independent eigenvectors. An n by n matrix with n distinct eigenvalues is always diagonalizable. Repeated eigenvalues may still diagonalize if there are enough independent eigenvectors. Symmetric real matrices are orthogonally diagonalizable, A = Q D Q transpose, with orthonormal eigenvectors.",
  },
  {
    id: "chunk_linear_4",
    documentId: "doc_linear",
    page: 18,
    heading: "Applications of eigenvalues",
    text: "Eigenvalues describe the long-run behavior of dynamical systems. For a Markov chain, the steady state is an eigenvector with eigenvalue one. In differential equations x prime equals A x, eigenvalues determine growth or decay. In data science, principal component analysis uses the eigenvectors of the covariance matrix; the largest eigenvalues capture the most variance.",
  },
  {
    id: "chunk_linear_5",
    documentId: "doc_linear",
    page: 22,
    heading: "Worked example",
    text: "For the matrix A with rows four, one and two, three, det(A - lambda I) equals (4 - lambda)(3 - lambda) - 2, which simplifies to lambda squared minus seven lambda plus ten, or (lambda - 5)(lambda - 2). The eigenvalues are five and two. For lambda equals five, solve (A - 5I)v = 0 to get v = (1, 1). For lambda equals two, solve to get v = (1, -2). These eigenvectors are independent, so A is diagonalizable.",
  },
  {
    id: "chunk_memory_1",
    documentId: "doc_memory",
    page: 4,
    heading: "Encoding, storage, and retrieval",
    text: "Memory is commonly divided into encoding, storage, and retrieval. Encoding is the process of transforming sensory information into a form the brain can store. Storage is the maintenance of that information over time. Retrieval is accessing it when needed. Failures can happen at any stage: divided attention impairs encoding, decay or interference disrupts storage, and retrieval cues may be insufficient.",
  },
  {
    id: "chunk_memory_2",
    documentId: "doc_memory",
    page: 9,
    heading: "Working memory",
    text: "Working memory is a limited-capacity system for holding and manipulating information over short periods. Baddeley's model includes a central executive, a phonological loop, a visuospatial sketchpad, and an episodic buffer. Capacity is often described as about four chunks, not seven. Chunking and rehearsal expand effective capacity by grouping information into meaningful units.",
  },
  {
    id: "chunk_memory_3",
    documentId: "doc_memory",
    page: 16,
    heading: "Theories of forgetting",
    text: "Forgetting is not a single process. Decay theory proposes that memory traces fade with time. Interference theory argues that other memories disrupt retrieval: proactive interference occurs when old learning blocks new learning, while retroactive interference occurs when new learning disrupts old memories. Retrieval failure occurs when the information is stored but the right cue is missing. Cue-dependent forgetting is reduced by matching the context and state at encoding and retrieval.",
  },
  {
    id: "chunk_memory_4",
    documentId: "doc_memory",
    page: 22,
    heading: "Spacing and retrieval practice",
    text: "The spacing effect shows that information studied across multiple sessions is remembered better than the same total time in one session. The testing effect shows that retrieving information strengthens memory more than rereading it. Interleaving related topics improves discrimination and transfer. These findings support short, repeated study sessions with active recall rather than passive review.",
  },
  {
    id: "chunk_memory_5",
    documentId: "doc_memory",
    page: 29,
    heading: "Sleep and consolidation",
    text: "Sleep supports memory consolidation, especially during slow-wave sleep. During consolidation, hippocampal traces are gradually integrated into neocortical networks. Sleep deprivation impairs encoding and increases susceptibility to false memories. Studying immediately before sleep can benefit retention, but only when the material has been encoded with attention.",
  },
];

const topics: Topic[] = [
  {
    id: "topic_cell",
    name: "Cellular Respiration",
    course: "Biology 201",
    mastery: 38,
    attempts: 6,
    correct: 14,
    lastReviewedAt: at(2, 18),
    nextReviewAt: at(1, 9),
    ease: 2.3,
    intervalDays: 2,
    accent: "coral",
    documentIds: ["doc_cell"],
  },
  {
    id: "topic_glyc",
    name: "Glycolysis & ATP",
    course: "Biology 201",
    mastery: 52,
    attempts: 4,
    correct: 9,
    lastReviewedAt: at(2, 18),
    nextReviewAt: at(0, 9),
    ease: 2.4,
    intervalDays: 3,
    accent: "butter",
    documentIds: ["doc_cell"],
  },
  {
    id: "topic_eigen",
    name: "Eigenvalues",
    course: "MATH 221",
    mastery: 46,
    attempts: 5,
    correct: 11,
    lastReviewedAt: at(4, 20),
    nextReviewAt: at(0, 9),
    ease: 2.2,
    intervalDays: 2,
    accent: "coral",
    documentIds: ["doc_linear"],
  },
  {
    id: "topic_memory",
    name: "Memory & Forgetting",
    course: "PSY 310",
    mastery: 64,
    attempts: 5,
    correct: 14,
    lastReviewedAt: at(1, 17),
    nextReviewAt: at(2, 9),
    ease: 2.5,
    intervalDays: 4,
    accent: "butter",
    documentIds: ["doc_memory"],
  },
  {
    id: "topic_sleep",
    name: "Sleep & Consolidation",
    course: "PSY 310",
    mastery: 78,
    attempts: 3,
    correct: 9,
    lastReviewedAt: at(3, 21),
    nextReviewAt: at(4, 9),
    ease: 2.7,
    intervalDays: 6,
    accent: "mint",
    documentIds: ["doc_memory"],
  },
  {
    id: "topic_chem",
    name: "Reaction Mechanisms",
    course: "CHEM 240",
    mastery: 31,
    attempts: 2,
    correct: 4,
    lastReviewedAt: at(11, 15),
    nextReviewAt: at(0, 9),
    ease: 2.1,
    intervalDays: 1,
    accent: "coral",
    documentIds: ["doc_chem"],
  },
];

const quizzes: Quiz[] = [
  {
    id: "quiz_cell",
    title: "Cellular Respiration Check-in",
    topic: "Cellular Respiration",
    description: "Five questions on glycolysis, the Krebs cycle, and why oxygen matters.",
    documentId: "doc_cell",
    difficulty: 2,
    createdAt: at(12, 10),
    estimatedMinutes: 8,
  },
  {
    id: "quiz_eigen",
    title: "Eigenvalues Quick Quiz",
    topic: "Eigenvalues",
    description: "Definitions, characteristic polynomials, and one worked example.",
    documentId: "doc_linear",
    difficulty: 2,
    createdAt: at(12, 11),
    estimatedMinutes: 6,
  },
  {
    id: "quiz_memory",
    title: "Memory & Forgetting",
    topic: "Memory & Forgetting",
    description: "Encoding, working memory, interference, and evidence-based study habits.",
    documentId: "doc_memory",
    difficulty: 1,
    createdAt: at(12, 12),
    estimatedMinutes: 6,
  },
];

const questions: QuizQuestion[] = [
  {
    id: "q_cell_1",
    quizId: "quiz_cell",
    prompt: "Where does glycolysis take place?",
    options: ["In the cytosol", "In the mitochondrial matrix", "On the inner mitochondrial membrane", "In the nucleus"],
    correctIndex: 0,
    explanation:
      "Glycolysis is a cytosolic pathway. It splits glucose into pyruvate without requiring oxygen.",
    topic: "Cellular Respiration",
    difficulty: 1,
    citation: cite(chunks[0], documents[0], "Glycolysis takes place in the cytosol and splits one glucose molecule into two molecules of pyruvate."),
  },
  {
    id: "q_cell_2",
    quizId: "quiz_cell",
    prompt: "What is the final electron acceptor in the electron transport chain?",
    options: ["Oxygen", "NAD+", "Pyruvate", "ATP synthase"],
    correctIndex: 0,
    explanation:
      "Electrons pass through complexes III and IV to oxygen. Oxygen combines with electrons and protons to form water.",
    topic: "Cellular Respiration",
    difficulty: 2,
    citation: cite(chunks[2], documents[0], "The electrons pass through complexes III and IV to oxygen, the final electron acceptor."),
  },
  {
    id: "q_cell_3",
    quizId: "quiz_cell",
    prompt: "Why does the electron transport chain stop without oxygen?",
    options: [
      "Oxygen cannot accept electrons, so NADH stays reduced and the chain backs up",
      "Glycolysis cannot produce pyruvate",
      "The Krebs cycle runs backwards",
      "ATP synthase stops pumping protons directly",
    ],
    correctIndex: 0,
    explanation:
      "Without oxygen as the terminal acceptor, electrons have nowhere to go. NADH cannot be reoxidized, so the chain backs up and ATP production falls.",
    topic: "Cellular Respiration",
    difficulty: 3,
    citation: cite(chunks[2], documents[0], "Without oxygen, the chain backs up, NADH cannot be reoxidized, and cells make far less ATP."),
  },
  {
    id: "q_cell_4",
    quizId: "quiz_cell",
    prompt: "What is the net ATP gain from glycolysis per glucose molecule?",
    options: ["2 ATP", "4 ATP", "30 ATP", "0 ATP"],
    correctIndex: 0,
    explanation:
      "Glycolysis uses 2 ATP and produces 4 ATP, for a net gain of 2 ATP (plus 2 NADH).",
    topic: "Cellular Respiration",
    difficulty: 2,
    citation: cite(chunks[0], documents[0], "The pathway uses two ATP to prime the sugar and later produces four ATP, for a net gain of two ATP."),
  },
  {
    id: "q_cell_5",
    quizId: "quiz_cell",
    prompt: "What happens to pyruvate before the Krebs cycle?",
    options: [
      "It is converted to acetyl-CoA, releasing CO2 and producing NADH",
      "It is converted directly to glucose",
      "It enters the electron transport chain unchanged",
      "It is reduced to lactate in the mitochondrial matrix",
    ],
    correctIndex: 0,
    explanation:
      "Pyruvate dehydrogenase oxidizes pyruvate to acetyl-CoA in the mitochondrial matrix, releasing CO2 and producing NADH.",
    topic: "Cellular Respiration",
    difficulty: 2,
    citation: cite(chunks[1], documents[0], "Pyruvate is transported into the mitochondrial matrix and oxidized by pyruvate dehydrogenase to acetyl-CoA, releasing CO2 and producing NADH."),
  },
  {
    id: "q_eigen_1",
    quizId: "quiz_eigen",
    prompt: "Which equation defines an eigenvector v of a matrix A?",
    options: ["Av = λv", "A + v = λ", "Av = 0", "Aᵀv = v"],
    correctIndex: 0,
    explanation:
      "An eigenvector is a nonzero vector whose direction is unchanged by A; A only scales it by the eigenvalue λ.",
    topic: "Eigenvalues",
    difficulty: 1,
    citation: cite(chunks[5], documents[1], "An eigenvector of a square matrix A is a nonzero vector v such that Av = lambda v for some scalar lambda."),
  },
  {
    id: "q_eigen_2",
    quizId: "quiz_eigen",
    prompt: "How do you find the eigenvalues of a square matrix A?",
    options: [
      "Solve det(A − λI) = 0",
      "Solve Av = 0",
      "Compute the transpose of A",
      "Multiply A by its inverse",
    ],
    correctIndex: 0,
    explanation:
      "The eigenvalues are the roots of the characteristic polynomial det(A − λI) = 0.",
    topic: "Eigenvalues",
    difficulty: 2,
    citation: cite(chunks[6], documents[1], "To find eigenvalues, solve det(A - lambda I) = 0, the characteristic equation."),
  },
  {
    id: "q_eigen_3",
    quizId: "quiz_eigen",
    prompt: "When is an n × n matrix guaranteed to be diagonalizable?",
    options: [
      "When it has n distinct eigenvalues",
      "When it has at least one eigenvector",
      "When its determinant is zero",
      "When it is triangular",
    ],
    correctIndex: 0,
    explanation:
      "Distinct eigenvalues guarantee independent eigenvectors, which form a basis and make A diagonalizable.",
    topic: "Eigenvalues",
    difficulty: 2,
    citation: cite(chunks[7], documents[1], "An n by n matrix with n distinct eigenvalues is always diagonalizable."),
  },
  {
    id: "q_eigen_4",
    quizId: "quiz_eigen",
    prompt: "For A = [[4, 1], [2, 3]], what are the eigenvalues?",
    options: ["5 and 2", "4 and 3", "1 and 2", "−5 and −2"],
    correctIndex: 0,
    explanation:
      "det(A − λI) = λ² − 7λ + 10 = (λ − 5)(λ − 2), so the eigenvalues are 5 and 2.",
    topic: "Eigenvalues",
    difficulty: 3,
    citation: cite(chunks[9], documents[1], "The eigenvalues are five and two."),
  },
  {
    id: "q_memory_1",
    quizId: "quiz_memory",
    prompt: "What is encoding in memory?",
    options: [
      "Transforming sensory information into a storable form",
      "Keeping information available over time",
      "Accessing information when needed",
      "Deleting irrelevant memories",
    ],
    correctIndex: 0,
    explanation:
      "Encoding is the first stage: converting sensory input into a representation the brain can store.",
    topic: "Memory & Forgetting",
    difficulty: 1,
    citation: cite(chunks[10], documents[2], "Encoding is the process of transforming sensory information into a form the brain can store."),
  },
  {
    id: "q_memory_2",
    quizId: "quiz_memory",
    prompt: "Approximately how many chunks can working memory hold?",
    options: ["About four", "About seven", "About twelve", "Unlimited"],
    correctIndex: 0,
    explanation:
      "Modern estimates put working-memory capacity at roughly four chunks, though chunking can expand effective capacity.",
    topic: "Memory & Forgetting",
    difficulty: 2,
    citation: cite(chunks[11], documents[2], "Capacity is often described as about four chunks, not seven."),
  },
  {
    id: "q_memory_3",
    quizId: "quiz_memory",
    prompt: "Proactive interference occurs when…",
    options: [
      "Older learning blocks new learning",
      "New learning disrupts older memories",
      "A memory trace simply fades with time",
      "A retrieval cue is missing",
    ],
    correctIndex: 0,
    explanation:
      "Proactive interference is old information getting in the way of new learning. Retroactive interference is the reverse.",
    topic: "Memory & Forgetting",
    difficulty: 2,
    citation: cite(chunks[12], documents[2], "Proactive interference occurs when old learning blocks new learning, while retroactive interference occurs when new learning disrupts old memories."),
  },
  {
    id: "q_memory_4",
    quizId: "quiz_memory",
    prompt: "Which study strategy is best supported by the research in your notes?",
    options: [
      "Short, spaced sessions with active recall",
      "One long rereading session before the exam",
      "Highlighting the whole chapter",
      "Studying only when you feel motivated",
    ],
    correctIndex: 0,
    explanation:
      "The spacing effect and testing effect both support short, repeated sessions with retrieval practice.",
    topic: "Memory & Forgetting",
    difficulty: 1,
    citation: cite(chunks[13], documents[2], "These findings support short, repeated study sessions with active recall rather than passive review."),
  },
];

const answers: StudyAnswer[] = [
  {
    id: "ans_oxygen",
    question: "Why do cells need oxygen?",
    answer:
      "Oxygen is the final electron acceptor in the electron transport chain, which sits in the inner mitochondrial membrane. NADH and FADH2 pass electrons through complexes I–IV to oxygen, and oxygen combines with electrons and protons to form water. That electron flow pumps protons into the intermembrane space, and ATP synthase uses the resulting gradient to make ATP. Without oxygen, the chain backs up, NADH cannot be reoxidized, and the cell makes far less ATP — which is why fermentation is only a short-term fallback.",
    citations: [
      cite(chunks[2], documents[0], "Without oxygen, the chain backs up, NADH cannot be reoxidized, and cells make far less ATP."),
      cite(chunks[3], documents[0], "When oxygen is unavailable, cells regenerate NAD+ through fermentation so glycolysis can continue."),
    ],
    createdAt: agoHours(2),
    pinned: true,
    mode: "local",
    confidence: "high",
    topic: "Cellular Respiration",
    sourceCount: 2,
  },
  {
    id: "ans_eigen",
    question: "What is an eigenvector, in plain language?",
    answer:
      "An eigenvector is a direction that a matrix does not rotate. For a square matrix A, a nonzero vector v is an eigenvector when Av = λv. The matrix may stretch or shrink v, but it keeps it on the same line. The scalar λ is the eigenvalue: it is the factor by which that direction is scaled. The zero vector is excluded by definition.",
    citations: [
      cite(chunks[5], documents[1], "Geometrically, an eigenvector is a direction that A stretches or compresses without rotating."),
    ],
    createdAt: agoHours(26),
    pinned: false,
    mode: "local",
    confidence: "high",
    topic: "Eigenvalues",
    sourceCount: 1,
  },
  {
    id: "ans_forget",
    question: "Why do we forget things we studied?",
    answer:
      "Your notes describe forgetting as several different processes rather than one. Decay theory says traces fade over time. Interference theory says other memories get in the way: proactive interference is old learning blocking new learning, while retroactive interference is new learning disrupting old memories. Retrieval failure is different again — the memory may still be stored, but the right cue is missing. Matching context and state at encoding and retrieval can reduce cue-dependent forgetting.",
    citations: [
      cite(chunks[12], documents[2], "Forgetting is not a single process. Decay theory proposes that memory traces fade with time."),
      cite(chunks[12], documents[2], "Retrieval failure occurs when the information is stored but the right cue is missing."),
    ],
    createdAt: at(3, 20),
    pinned: true,
    mode: "local",
    confidence: "high",
    topic: "Memory & Forgetting",
    sourceCount: 1,
  },
];

const attempts: QuizAttempt[] = [
  {
    id: "attempt_cell_1",
    quizId: "quiz_cell",
    quizTitle: "Cellular Respiration Check-in",
    topic: "Cellular Respiration",
    startedAt: at(5, 18, 2),
    completedAt: at(5, 18, 11),
    score: 1,
    total: 5,
    answers: [
      { questionId: "q_cell_1", selectedIndex: 0, correct: true },
      { questionId: "q_cell_2", selectedIndex: 1, correct: false },
      { questionId: "q_cell_3", selectedIndex: 2, correct: false },
      { questionId: "q_cell_4", selectedIndex: 1, correct: false },
      { questionId: "q_cell_5", selectedIndex: 3, correct: false },
    ],
    xpEarned: 30,
  },
  {
    id: "attempt_eigen_1",
    quizId: "quiz_eigen",
    quizTitle: "Eigenvalues Quick Quiz",
    topic: "Eigenvalues",
    startedAt: at(4, 20, 4),
    completedAt: at(4, 20, 12),
    score: 2,
    total: 4,
    answers: [
      { questionId: "q_eigen_1", selectedIndex: 0, correct: true },
      { questionId: "q_eigen_2", selectedIndex: 0, correct: true },
      { questionId: "q_eigen_3", selectedIndex: 2, correct: false },
      { questionId: "q_eigen_4", selectedIndex: 1, correct: false },
    ],
    xpEarned: 40,
  },
  {
    id: "attempt_cell_2",
    quizId: "quiz_cell",
    quizTitle: "Cellular Respiration Check-in",
    topic: "Cellular Respiration",
    startedAt: at(2, 18, 30),
    completedAt: at(2, 18, 39),
    score: 2,
    total: 5,
    answers: [
      { questionId: "q_cell_1", selectedIndex: 0, correct: true },
      { questionId: "q_cell_2", selectedIndex: 0, correct: true },
      { questionId: "q_cell_3", selectedIndex: 1, correct: false },
      { questionId: "q_cell_4", selectedIndex: 1, correct: false },
      { questionId: "q_cell_5", selectedIndex: 2, correct: false },
    ],
    xpEarned: 40,
  },
  {
    id: "attempt_memory_1",
    quizId: "quiz_memory",
    quizTitle: "Memory & Forgetting",
    topic: "Memory & Forgetting",
    startedAt: at(1, 17, 10),
    completedAt: at(1, 17, 18),
    score: 3,
    total: 4,
    answers: [
      { questionId: "q_memory_1", selectedIndex: 0, correct: true },
      { questionId: "q_memory_2", selectedIndex: 0, correct: true },
      { questionId: "q_memory_3", selectedIndex: 0, correct: true },
      { questionId: "q_memory_4", selectedIndex: 1, correct: false },
    ],
    xpEarned: 50,
  },
];

const xpEvents: XpEvent[] = [
  { id: "xp_1", amount: 80, reason: "Reviewed eigenvalues", createdAt: at(20, 19) },
  { id: "xp_2", amount: 90, reason: "Completed a memory quiz", createdAt: at(18, 20) },
  { id: "xp_3", amount: 100, reason: "Asked 4 grounded questions", createdAt: at(15, 18) },
  { id: "xp_4", amount: 80, reason: "Finished a study step", createdAt: at(13, 21) },
  { id: "xp_5", amount: 90, reason: "Completed a study step", createdAt: at(6, 19) },
  { id: "xp_6", amount: 120, reason: "Quiz + daily goal", createdAt: at(5, 18, 40) },
  { id: "xp_7", amount: 140, reason: "Eigenvalues practice", createdAt: at(4, 20, 15) },
  { id: "xp_8", amount: 80, reason: "Asked grounded questions", createdAt: at(3, 20, 5) },
  { id: "xp_9", amount: 210, reason: "Cellular respiration quiz", createdAt: at(2, 18, 45) },
  { id: "xp_10", amount: 250, reason: "Memory quiz + streak", createdAt: at(1, 17, 20) },
];

const pathSteps: PathStep[] = [
  {
    id: "step_cell",
    topicId: "topic_cell",
    quizId: "quiz_cell",
    title: "Rebuild the respiration big picture",
    description: "Start with the three stages, then connect oxygen to ATP production.",
    type: "review",
    status: "todo",
    estimatedMinutes: 12,
    reason: "You scored 40% on Cellular Respiration, and this topic is due for review.",
    order: 0,
  },
  {
    id: "step_eigen",
    topicId: "topic_eigen",
    quizId: "quiz_eigen",
    title: "Practice eigenvalues with a short quiz",
    description: "Focus on the characteristic polynomial and the worked 2×2 example.",
    type: "quiz",
    status: "todo",
    estimatedMinutes: 8,
    reason: "Eigenvalues are your weakest math topic at 46% mastery.",
    order: 1,
  },
  {
    id: "step_memory",
    topicId: "topic_memory",
    title: "Revisit interference vs. decay",
    description: "Make a one-line distinction between proactive and retroactive interference.",
    type: "read",
    status: "todo",
    estimatedMinutes: 7,
    reason: "Two recent misses involved theories of forgetting.",
    order: 2,
  },
  {
    id: "step_glyc",
    topicId: "topic_glyc",
    title: "Explain glycolysis in your own words",
    description: "Ask the library a question, then check the answer against page 3.",
    type: "ask",
    status: "todo",
    estimatedMinutes: 6,
    reason: "Explaining a process is the fastest way to expose a gap.",
    order: 3,
  },
  {
    id: "step_sleep",
    topicId: "topic_sleep",
    title: "Lock in sleep and consolidation",
    description: "A quick review of the consolidation findings before your next lecture.",
    type: "review",
    status: "done",
    estimatedMinutes: 5,
    reason: "You are close to strong here — a short review keeps it fresh.",
    order: 4,
  },
];

const path: LearningPath = {
  id: "active",
  title: "Your gentle plan for this week",
  subtitle: "Built from your last 7 days of study, with the weakest topics first.",
  createdAt: at(2, 8),
  updatedAt: at(0, 8),
  steps: pathSteps,
};

export async function ensureSeed(): Promise<void> {
  await openDatabase();
  const meta = await db.meta.get(META_SEED_KEY);
  if (meta?.value === SEED_VERSION) return;

  const existing = await db.profile.get("me");
  if (existing) {
    const isLegacyDemo =
      !existing.passwordHash &&
      (existing.email === "alex.morgan@northfield.edu" || existing.name === "Alex Morgan");
    if (isLegacyDemo) {
      await db.profile.update("me", {
        name: "Samuel Amanze",
        email: "officialsammy61@gmail.com",
        university: "Lagos State University",
        level: "400 Level",
        faculty: "Faculty of Science",
        department: "Department of Computer Science",
        courseOfStudy: "B.Sc. Computer Science",
        personalEmail: "officialsammy61@gmail.com",
        preferredEmail: "personal",
        onboarded: false,
      });
    }
    await db.meta.put({ key: META_SEED_KEY, value: SEED_VERSION });
    return;
  }

  await db.transaction(
    "rw",
    [
      db.profile,
      db.documents,
      db.chunks,
      db.answers,
      db.quizzes,
      db.questions,
      db.attempts,
      db.topics,
      db.paths,
      db.xpEvents,
      db.meta,
    ],
    async () => {
      await db.profile.put(profile);
      await db.documents.bulkPut(documents);
      await db.chunks.bulkPut(chunks);
      await db.answers.bulkPut(answers);
      await db.quizzes.bulkPut(quizzes);
      await db.questions.bulkPut(questions);
      await db.attempts.bulkPut(attempts);
      await db.topics.bulkPut(topics);
      await db.paths.put(path);
      await db.xpEvents.bulkPut(xpEvents);
      await db.meta.put({ key: META_SEED_KEY, value: SEED_VERSION });
      await db.meta.put({ key: META_LAST_SYNC, value: agoHours(2) });
    },
  );
}

export async function resetDemoData(): Promise<void> {
  const account = await db.profile.get("me");
  const preserved = account?.passwordHash
    ? {
        passwordHash: account.passwordHash,
        passwordSalt: account.passwordSalt,
        name: account.name,
        email: account.email,
        university: account.university,
        level: account.level,
        faculty: account.faculty,
        department: account.department,
        courseOfStudy: account.courseOfStudy,
        courses: account.courses,
        schoolEmail: account.schoolEmail,
        personalEmail: account.personalEmail,
        preferredEmail: account.preferredEmail,
        onboarded: true,
        backendUrl: account.backendUrl,
        driveFolderId: account.driveFolderId,
      }
    : null;

  await db.delete();
  await db.open();
  await ensureSeed();

  if (preserved) {
    await db.profile.update("me", preserved);
  }
}
