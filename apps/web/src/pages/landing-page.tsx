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
  Quote,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
  WifiOff,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";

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
    title: "Connect a Drive folder",
    body: "Pick the folder where your PDFs and notes already live. No re-uploading, no duplicate library.",
  },
  {
    number: "02",
    title: "Index the text, not the files",
    body: "StrideApp streams each document, keeps the extracted text and page map, then discards the binary. Your disk stays free.",
  },
  {
    number: "03",
    title: "Ask, practice, repeat",
    body: "Ask cited questions, take short quizzes, and follow a plan that updates as your mastery changes.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="StrideApp home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] text-muted-foreground md:flex" aria-label="Marketing">
            <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#grounded" className="transition-colors hover:text-foreground">Grounded answers</a>
            <a href="#offline" className="transition-colors hover:text-foreground">Offline</a>
            <Link href="/download/" prefetch className="transition-colors hover:text-foreground">Download</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login/" prefetch className="hidden sm:block">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/download/" prefetch className="hidden sm:block">
              <Button variant="ghost" size="sm">
                <Download className="size-4" />
                Get the app
              </Button>
            </Link>
            <Link href="/today/" prefetch>
              <Button size="sm">
                Open app
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="hero-glow relative overflow-hidden border-b border-border/60">
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.18]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-10 lg:px-8 lg:pb-28 lg:pt-24">
            <div className="animate-fade-up">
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
                <Link href="/today/" prefetch>
                  <Button size="lg" className="w-full sm:w-auto">
                    Start studying
                    <ArrowRight className="size-4" />
                  </Button>
                </Link>
                <Link href="/download/" prefetch>
                  <Button size="lg" variant="outline" className="w-full sm:w-auto">
                    <Download className="size-4" />
                    Download the app
                  </Button>
                </Link>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-muted-foreground">
                {["Works offline", "Cites every answer", "No bulk Drive downloads"].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:120ms] lg:max-w-none">
              <div className="card-soft relative z-10 overflow-hidden p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <Badge variant="mint" className="gap-1.5">
                    <ShieldCheck className="size-3" />
                    Grounded
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">Cell Biology · p. 14</span>
                </div>
                <div className="mt-5 flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lavender text-[#4a3f72]">
                    <Quote className="size-4" />
                  </span>
                  <div>
                    <p className="font-display text-[19px] leading-snug">Why do cells need oxygen?</p>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                      Oxygen is the final electron acceptor in the electron transport chain.
                      Without it, NADH cannot be reoxidized and cells make far less ATP.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge variant="outline">Ch. 7 · p. 14</Badge>
                      <Badge variant="outline">Ch. 7 · p. 21</Badge>
                    </div>
                  </div>
                </div>
                <div className="mt-5 rounded-2xl border border-border bg-muted/50 p-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="size-3.5 text-primary" />
                      Cellular Respiration
                    </span>
                    <span>38% mastery</span>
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
                    <p className="font-display text-lg leading-none">6 days</p>
                    <p className="text-[10px] text-muted-foreground">current streak</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <Snowflake className="size-3 text-primary" />2 freezes ready
                </div>
              </div>

              <div className="card-soft absolute -right-3 -top-6 z-20 hidden w-40 p-3.5 sm:block">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Today&apos;s plan</p>
                <p className="mt-1 font-display text-[13px] leading-snug">Rebuild the respiration big picture</p>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] text-primary">
                  <Target className="size-3" />
                  12 min · weak area
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature grid */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8" id="how">
          <div className="max-w-2xl">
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
          </div>
          <div className="stagger mt-9 grid gap-4 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="card-soft p-5 transition-shadow hover:shadow-lift sm:p-6">
                  <span className={`grid size-11 place-items-center rounded-2xl ${feature.tint}`}>
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-[19px]">{feature.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{feature.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Grounded */}
        <section className="border-y border-border/70 bg-card/60" id="grounded">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8">
            <div>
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
                  "Your documents are never used to train a model",
                  "Server mode keeps the same citation contract",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-muted-foreground">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                      <Check className="size-3" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="card-soft overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3">
                <span className="font-display text-[13px]">Ask your library</span>
                <Badge variant="mint">2 sources</Badge>
              </div>
              <div className="space-y-4 p-5">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-[13px] text-primary-foreground">
                  What is the difference between proactive and retroactive interference?
                </div>
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-muted px-4 py-3">
                  <p className="text-[13px] leading-relaxed">
                    Proactive interference is when older learning blocks new learning.
                    Retroactive interference is the reverse: new learning disrupts older
                    memories. <span className="font-medium text-primary">[1]</span>
                  </p>
                  <div className="mt-3 rounded-xl border border-border bg-card p-3">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Source 1 · Cognitive Psychology, p. 16
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                      “Proactive interference occurs when old learning blocks new learning…”
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Drive without the disk tax
              </p>
              <h2 className="mt-2 text-balance text-[32px] leading-[1.08] sm:text-[42px]">
                Keep the library in Drive. Keep the knowledge here.
              </h2>
            </div>
            <Link href="/download/" prefetch className="shrink-0">
              <Button variant="outline">
                See how it runs
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.number} className="card-soft relative overflow-hidden p-6">
                <span className="font-display text-[38px] leading-none text-primary/15">{step.number}</span>
                <h3 className="mt-3 text-[19px]">{step.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Offline + accountability */}
        <section className="border-y border-border/70 bg-primary-soft/40" id="offline">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-2 lg:px-8">
            <div className="card-soft p-6 sm:p-8">
              <span className="grid size-11 place-items-center rounded-2xl bg-butter text-[#8a6a1f]">
                <CloudOff className="size-5" />
              </span>
              <h2 className="mt-4 text-[26px] leading-tight">The library stays open when the network closes.</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                Your saved answers, generated quizzes, learning path, XP, and streak are stored
                locally. New Drive indexing waits for a connection; everything you already made
                is still yours.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Badge variant="outline"><WifiOff className="size-3" />Offline reading</Badge>
                <Badge variant="outline"><ListChecks className="size-3" />Offline quizzes</Badge>
                <Badge variant="outline"><Lock className="size-3" />On-device data</Badge>
              </div>
            </div>
            <div className="card-soft p-6 sm:p-8">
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
                  <p className="font-display text-sm">6-day stride</p>
                  <p className="text-[11px] text-muted-foreground">A 5-minute review keeps it alive.</p>
                </div>
                <Badge variant="honey"><Snowflake className="size-3" />2</Badge>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="hero-glow relative overflow-hidden rounded-[2rem] border border-border px-6 py-12 text-center sm:px-12 sm:py-16">
            <div className="dot-grid pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
                <GraduationCap className="size-6" />
              </span>
              <h2 className="mt-4 text-balance text-[34px] leading-[1.05] sm:text-[46px]">
                Study like you mean it. Gently.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
                Start with the demo library, then connect your Drive folder when you are ready.
                Everything you create stays available offline.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href="/today/" prefetch>
                  <Button size="lg" className="w-full sm:w-auto">
                    Open StrideApp
                    <ArrowRight className="size-4" />
                  </Button>
                </Link>
                <Link href="/download/" prefetch>
                  <Button size="lg" variant="outline" className="w-full sm:w-auto">
                    <Download className="size-4" />
                    Download
                  </Button>
                </Link>
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground">
                Free personal MVP · No credit card · Your data stays on your device
              </p>
            </div>
          </div>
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
