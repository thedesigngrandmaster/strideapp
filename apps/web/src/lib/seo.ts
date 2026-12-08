export interface RouteSeo {
  label: string;
  title: string;
  description: string;
}

const NOT_FOUND: RouteSeo = {
  label: "Page not found",
  title: "Page not found — StrideApp",
  description:
    "The page you requested doesn't exist. Return to StrideApp to continue studying.",
};

const ROUTES: Array<{ path: string } & RouteSeo> = [
  {
    path: "/",
    label: "StrideApp",
    title: "StrideApp — Source-grounded study companion",
    description:
      "Ask your own notes, get cited answers, and follow an adaptive study path. Offline-first and built for one student at a time.",
  },
  {
    path: "/download",
    label: "Download",
    title: "Download StrideApp for phone, tablet, and desktop",
    description:
      "Install StrideApp on iPhone, Android, Mac, Windows, or Linux. Your library, quizzes, and progress stay available offline.",
  },
  {
    path: "/offline",
    label: "Offline",
    title: "Offline — StrideApp",
    description:
      "StrideApp is offline. Open your saved library, quizzes, answers, and study progress without a connection.",
  },
  {
    path: "/privacy",
    label: "Privacy",
    title: "Privacy policy — StrideApp",
    description:
      "How StrideApp handles your study data: offline storage, synchronized Stride Cloud accounts, Google Drive access, OCR, AI, and n8n integrations.",
  },
  {
    path: "/terms",
    label: "Terms",
    title: "Terms of use — StrideApp",
    description:
      "The ground rules for using StrideApp, including accounts, your content, acceptable use, AI limits, and availability.",
  },
  {
    path: "/login",
    label: "Sign in",
    title: "Sign in — StrideApp",
    description:
      "Sign in to StrideApp to open your cited notes, adaptive study path, quizzes, and progress on this device.",
  },
  {
    path: "/signup",
    label: "Create account",
    title: "Create your account — StrideApp",
    description:
      "Create your StrideApp account and turn your course notes into cited answers, quizzes, and a study plan.",
  },
  {
    path: "/onboarding",
    label: "Finish setup",
    title: "Finish setup — StrideApp",
    description:
      "Finish setting up StrideApp with your school, level, and study preferences so your plan fits your semester.",
  },
  {
    path: "/welcome/courses",
    label: "Your courses",
    title: "Add your courses — StrideApp",
    description:
      "Add your courses to StrideApp so your library, quizzes, and study path match what you're taking this term.",
  },
  {
    path: "/today",
    label: "Today",
    title: "Today's study plan — StrideApp",
    description:
      "See today's study plan, streak, XP, and the next best step in StrideApp.",
  },
  {
    path: "/ask",
    label: "Ask your library",
    title: "Ask your library — StrideApp",
    description:
      "Ask questions from your own notes and get answers with page-level citations. StrideApp refuses when your library has no support.",
  },
  {
    path: "/library",
    label: "Library",
    title: "Your document library — StrideApp",
    description:
      "Browse and index your course documents in StrideApp. Every answer and quiz is grounded in these sources.",
  },
  {
    path: "/study",
    label: "Study path",
    title: "Adaptive study path — StrideApp",
    description:
      "Follow an adaptive study path built from your mastery, review dates, and course documents.",
  },
  {
    path: "/quiz",
    label: "Quizzes",
    title: "Practice quizzes — StrideApp",
    description:
      "Practice with quizzes generated from your indexed notes and target the topics you're weakest in.",
  },
  {
    path: "/progress",
    label: "Progress",
    title: "Progress and mastery — StrideApp",
    description:
      "Track mastery, streaks, XP, and review schedules across your StrideApp courses.",
  },
  {
    path: "/settings",
    label: "Settings",
    title: "Settings — StrideApp",
    description:
      "Manage your StrideApp profile, study preferences, AI mode, and connected services.",
  },
];

function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "/";
  if (path.length > 1) return path.replace(/\/+$/, "");
  return path || "/";
}

export function routeSeo(pathname: string): RouteSeo {
  const path = normalizePath(pathname);
  return ROUTES.find((route) => route.path === path) ?? NOT_FOUND;
}
