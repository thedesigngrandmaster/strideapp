import { useRef, useState, type ReactNode } from "react";
import {
  AnimatePresence,
  cubicBezier,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { Link } from "@/lib/router";
import {
  ArrowRight,
  BookOpen,
  Check,
  CloudOff,
  Compass,
  Download,
  FileText,
  Flame,
  Github,
  GraduationCap,
  Library,
  ListChecks,
  Lock,
  Menu,
  Quote,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
  WifiOff,
  X,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";
const EASE = cubicBezier(0.22, 1, 0.36, 1);

function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 30 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16, margin: "0px 0px -64px 0px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const features = [
  {
    icon: ShieldCheck,
    title: "Answers with receipts",
    body: "Every response is built from your documents and shows the page it came from. If your notes don't cover it, StrideApp says so.",
    tint: "bg-primary-soft text-primary",
  },
  {
    icon: Compass,
    title: "A path that adapts",
    body: "Mastery per topic, spaced review dates, and a daily plan that puts your weakest areas first — not a generic syllabus.",
    tint: "bg-lavender text-[#4a3f72]",
  },
  {
    icon: WifiOff,
    title: "Offline by default",
    body: "Answers, quizzes, paths, and progress live on your device. The app opens and works when the campus Wi-Fi doesn't.",
    tint: "bg-butter text-[#8a6a1f]",
  },
  {
    icon: Flame,
    title: "Gentle accountability",
    body: "Streaks, XP, daily goals, and streak freezes. Encouraging nudges, not guilt trips. One small session counts.",
    tint: "bg-coral-soft text-destructive",
  },
];

const steps = [
  {
    number: "01",
    title: "Add your sources",
    body: "Upload a PDF, slides, past questions, or notes under 3 MB. For a larger textbook, paste a public Drive or file link.",
  },
  {
    number: "02",
    title: "Index the text, not the files",
    body: "StrideApp extracts readable text in your browser and keeps page-aware passages. The original file is not stored on a server.",
  },
  {
    number: "03",
    title: "Ask, practice, repeat",
    body: "Ask cited questions, take generated quizzes, review flashcards, and follow a plan that updates as your mastery changes.",
  },
];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const { scrollY } = useScroll();
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroVisualY = useTransform(heroProgress, [0, 1], [0, 78]);
  const heroVisualScale = useTransform(heroProgress, [0, 1], [1, 0.965]);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 10;
    setScrolled((current) => (current === next ? current : next));
  });

  return (
    <div className="min-h-dvh bg-background">
      <motion.header
        initial={reduceMotion ? false : { opacity: 0, y: -18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE }}
        className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4"
      >
        <div
          className={cn(
            "mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-full border px-2.5 py-2 backdrop-blur-2xl transition-[background-color,border-color,box-shadow] duration-500 sm:px-3.5",
            scrolled
              ? "border-white/75 bg-white/78 shadow-[0_18px_60px_-18px_rgba(66,44,70,0.5)]"
              : "border-white/55 bg-white/52 shadow-[0_12px_40px_-22px_rgba(66,44,70,0.4)]",
          )}
        >
          <Link href="/" aria-label="StrideApp home" className="shrink-0">
            <Logo />
          </Link>
          <nav
            className="hidden items-center gap-0.5 text-[12.5px] text-muted-foreground md:flex"
            aria-label="Marketing"
          >
            {[
              { href: "#how", label: "How it works" },
              { href: "#grounded", label: "Grounded answers" },
              { href: "#offline", label: "Offline" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-full px-3 py-2 transition-colors hover:bg-black/[0.045] hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/download/"
              prefetch
              className="rounded-full px-3 py-2 transition-colors hover:bg-black/[0.045] hover:text-foreground"
            >
              Download
            </Link>
          </nav>
          <div className="flex items-center gap-1 sm:gap-1.5">
            <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
              <Link href="/login/" prefetch>
                Sign in
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-full px-4 shadow-soft">
              <Link href="/today/" prefetch>
                Open app
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full md:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>
        </div>
        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="mx-auto mt-2 max-w-6xl rounded-[1.5rem] border border-white/70 bg-white/80 p-2 text-[13px] text-muted-foreground shadow-[0_24px_70px_-24px_rgba(66,44,70,0.55)] backdrop-blur-2xl md:hidden"
              aria-label="Mobile marketing"
            >
              <div className="grid gap-0.5">
                <a href="#how" onClick={() => setMenuOpen(false)} className="rounded-2xl px-3 py-2.5 hover:bg-black/[0.045] hover:text-foreground">How it works</a>
                <a href="#grounded" onClick={() => setMenuOpen(false)} className="rounded-2xl px-3 py-2.5 hover:bg-black/[0.045] hover:text-foreground">Grounded answers</a>
                <a href="#offline" onClick={() => setMenuOpen(false)} className="rounded-2xl px-3 py-2.5 hover:bg-black/[0.045] hover:text-foreground">Offline</a>
                <Link href="/download/" prefetch onClick={() => setMenuOpen(false)} className="rounded-2xl px-3 py-2.5 hover:bg-black/[0.045] hover:text-foreground">Download</Link>
                <Link href="/login/" prefetch onClick={() => setMenuOpen(false)} className="rounded-2xl px-3 py-2.5 font-medium text-primary hover:bg-primary-soft/60">Sign in</Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>

      <main>
        {/* Hero */}
        <section
          ref={heroRef}
          className="hero-glow relative overflow-hidden border-b border-border/60"
        >
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.18]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-4 pb-20 pt-28 sm:px-6 sm:pt-32 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-10 lg:px-8 lg:pb-28 lg:pt-36">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, ease: EASE, delay: 0.06 }}
            >
              <Badge variant="mint" className="gap-1.5 px-3 py-1.5">
                <Sparkles className="size-3.5" />
                Source-grounded study companion
              </Badge>
              <h1 className="mt-5 max-w-xl text-balance text-[44px] leading-[0.98] tracking-[-0.035em] sm:text-[62px] lg:text-[68px]">
                Your notes.
                <br />
                Your pace.
                <br />
                <span className="text-primary">Your stride.</span>
              </h1>
              <p className="reading mt-5 text-[16px] leading-relaxed text-muted-foreground sm:text-[18px]">
                Ask your own lecture notes and PDFs. Get answers with page-level citations,
                adaptive quizzes, and a daily study path that works offline.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <Link href="/today/" prefetch>
                    Start studying
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                  <Link href="/download/" prefetch>
                    <Download className="size-4" />
                    Download the app
                  </Link>
                </Button>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-muted-foreground">
                {["Works offline", "Cites every answer", "Upload or paste a link"].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </motion.div>

            <motion.div
              style={{
                y: reduceMotion ? 0 : heroVisualY,
                scale: reduceMotion ? 1 : heroVisualScale,
              }}
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.16 }}
              className="relative mx-auto w-full max-w-md lg:max-w-none"
            >
              <div className="card-soft relative z-10 overflow-hidden p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <Badge variant="mint" className="gap-1.5">
                    <ShieldCheck className="size-3" />
                    Grounded
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">Your source · p. 14</span>
                </div>
                <div className="mt-5 flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lavender text-[#4a3f72]">
                    <Quote className="size-4" />
                  </span>
                  <div>
                    <p className="font-display text-[19px] leading-snug">
                      What does my source say about this topic?
                    </p>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                      StrideApp retrieves the strongest matching passage from your own material and
                      writes the answer around it — with the page attached.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge variant="outline">Source · p. 14</Badge>
                      <Badge variant="outline">Source · p. 21</Badge>
                    </div>
                  </div>
                </div>
                <div className="mt-5 rounded-2xl border border-border bg-muted/50 p-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="size-3.5 text-primary" />
                      Topic mastery
                    </span>
                    <span>Building</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-card">
                    <div className="h-full w-[38%] rounded-full bg-coral" />
                  </div>
                </div>
              </div>

              <div className="card-soft absolute -bottom-8 -left-4 z-20 hidden w-44 p-4 sm:block">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-accent-soft text-[#b26a1b]">
                    <Flame className="size-4" />
                  </span>
                  <div>
                    <p className="font-display text-lg leading-none">Your streak</p>
                    <p className="text-[10px] text-muted-foreground">small sessions count</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <Snowflake className="size-3 text-primary" />Freeze days available
                </div>
              </div>

              <div className="card-soft absolute -right-3 -top-6 z-20 hidden w-40 p-3.5 sm:block">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Today&apos;s plan</p>
                <p className="mt-1 font-display text-[13px] leading-snug">Review your weakest topic</p>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-primary">
                  <Target className="size-3" />
                  Short · grounded
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Feature grid */}
        <section className="mx-auto max-w-6xl scroll-mt-28 px-4 py-20 sm:px-6 lg:px-8" id="how">
          <Reveal className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Built for the way you actually study
            </p>
            <h2 className="mt-2 text-balance text-[32px] leading-[1.08] sm:text-[44px]">
              Less rereading. More knowing what you know.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              StrideApp is not another chatbot with a textbook attached. It is a personal
              study loop: retrieve, answer, practice, adapt.
            </p>
          </Reveal>
          <div className="mt-9 grid gap-4 sm:grid-cols-2">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <Reveal
                  key={feature.title}
                  delay={index * 0.06}
                  className="card-soft p-5 transition-shadow hover:shadow-lift sm:p-6"
                >
                  <span className={`grid size-11 place-items-center rounded-2xl ${feature.tint}`}>
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-[19px]">{feature.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{feature.body}</p>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* Grounded */}
        <section className="scroll-mt-28 border-y border-border/70 bg-card/60" id="grounded">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8">
            <Reveal>
              <Badge variant="mint" className="gap-1.5">
                <ShieldCheck className="size-3.5" />
                Source grounding
              </Badge>
              <h2 className="mt-4 text-balance text-[32px] leading-[1.08] sm:text-[42px]">
                If it isn&apos;t in your notes, it doesn&apos;t get said.
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
                Retrieval happens before generation. The answer is composed only from the
                passages that matched your question, and every claim points back to a document,
                page, and snippet you can open.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Numbered citations on every grounded answer",
                  "A clear refusal when the library has no support",
                  "PDF, DOCX, PPTX, XLSX, text, and link imports",
                  "Indexing happens in your browser by default",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-muted-foreground">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                      <Check className="size-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.08} className="card-soft overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3">
                <span className="font-display text-[13px]">Ask your library</span>
                <Badge variant="mint">Your sources</Badge>
              </div>
              <div className="space-y-4 p-5">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-[13px] text-primary-foreground">
                  What does my source say about this process?
                </div>
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-muted px-4 py-3">
                  <p className="text-[13px] leading-relaxed">
                    The answer is composed only from the passages that match your question.
                    Nothing outside your library is added.{" "}
                    <span className="font-medium text-primary">[1]</span>
                  </p>
                  <div className="mt-3 rounded-xl border border-border bg-card p-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Source 1 · Your document, p. 16
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                      “The matching passage appears here, with the page and snippet it came from…”
                    </p>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-6xl scroll-mt-28 px-4 py-20 sm:px-6 lg:px-8">
          <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                From source to study
              </p>
              <h2 className="mt-2 text-balance text-[32px] leading-[1.08] sm:text-[42px]">
                Add the material. Keep the understanding.
              </h2>
            </div>
            <Button asChild variant="outline" className="shrink-0">
              <Link href="/download/" prefetch>
                See how it runs
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </Reveal>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <Reveal
                key={step.number}
                delay={index * 0.07}
                className="card-soft relative overflow-hidden p-6"
              >
                <span className="font-display text-[38px] leading-none text-primary/15">{step.number}</span>
                <h3 className="mt-3 text-[19px]">{step.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{step.body}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Offline + accountability */}
        <section className="scroll-mt-28 border-y border-border/70 bg-primary-soft/40" id="offline">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-2 lg:px-8">
            <Reveal className="card-soft p-6 sm:p-8">
              <span className="grid size-11 place-items-center rounded-2xl bg-butter text-[#8a6a1f]">
                <CloudOff className="size-5" />
              </span>
              <h2 className="mt-4 text-[26px] leading-tight">The library stays open when the network closes.</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                Your saved answers, generated quizzes, learning path, XP, and streak are stored
                locally. Adding a new file is local; opening a new Drive link needs a connection.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Badge variant="outline"><WifiOff className="size-3" />Offline reading</Badge>
                <Badge variant="outline"><ListChecks className="size-3" />Offline quizzes</Badge>
                <Badge variant="outline"><Lock className="size-3" />On-device data</Badge>
              </div>
            </Reveal>
            <Reveal delay={0.08} className="card-soft p-6 sm:p-8">
              <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-[#b26a1b]">
                <Flame className="size-5" />
              </span>
              <h2 className="mt-4 text-[26px] leading-tight">Accountability that feels like a friend.</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                One gentle reminder a day, a visible streak, and freezes for the days life
                happens. No streak-shaming, no noisy leaderboard — just a reason to come back.
              </p>
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
                <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-[#b26a1b]">
                  <Flame className="size-5" />
                </span>
                <div className="flex-1">
                  <p className="font-display text-sm">Your stride</p>
                  <p className="text-[11px] text-muted-foreground">A 5-minute review keeps it alive.</p>
                </div>
                <Badge variant="honey"><Snowflake className="size-3" />Freeze</Badge>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <Reveal className="hero-glow relative overflow-hidden rounded-[2rem] border border-border px-6 py-12 text-center sm:px-12 sm:py-16">
            <div className="dot-grid pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
                <GraduationCap className="size-6" />
              </span>
              <h2 className="mt-4 text-balance text-[34px] leading-[1.05] sm:text-[46px]">
                Study like you mean it. Gently.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
                Add your first source, then ask, practice, and review. Everything you create stays
                available offline.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <Link href="/today/" prefetch>
                    Open StrideApp
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                  <Link href="/download/" prefetch>
                    <Download className="size-4" />
                    Download
                  </Link>
                </Button>
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground">
                Free personal MVP · No credit card · Text stays on this device by default
              </p>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-border bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div>
            <Logo />
            <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-muted-foreground">
              An offline-first, source-grounded study companion for university students.
              Built as a personal MVP first.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[12px] text-muted-foreground">
            <Link href="/today/" className="hover:text-foreground">Open app</Link>
            <Link href="/download/" prefetch className="hover:text-foreground">Download</Link>
            <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms/" className="hover:text-foreground">Terms</Link>
            <Link href="/settings/" className="hover:text-foreground">Settings</Link>
            <a href={GITHUB_URL} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Github className="size-3.5" />
              GitHub
            </a>
          </div>
        </div>
        <div className="border-t border-border/60 py-4 text-center text-[11px] text-muted-foreground">
          © {new Date().getFullYear()} StrideApp. Grounded answers, not confident guesses.
        </div>
      </footer>
    </div>
  );
}
