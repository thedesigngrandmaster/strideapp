import { Link } from "@/lib/router";
import { Check, ShieldCheck, Sparkles, WifiOff } from "@/components/icons";
import { Logo } from "@/components/brand/logo";

const points = [
  {
    icon: ShieldCheck,
    title: "Answers with receipts",
    body: "Every answer is built from your own notes, with the page it came from.",
  },
  {
    icon: WifiOff,
    title: "Ready when the network is not",
    body: "Your saved answers, quizzes, path, and progress are cached here and sync through Stride Cloud.",
  },
  {
    icon: Sparkles,
    title: "A plan that adapts",
    body: "Short steps, gentle goals, and practice aimed at your weakest topics.",
  },
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(106,76,110,0.14),transparent_36%),radial-gradient(circle_at_85%_85%,rgba(242,193,78,0.12),transparent_38%)]"
        aria-hidden="true"
      />
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.12]" aria-hidden="true" />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="StrideApp home" className="inline-flex">
            <Logo />
          </Link>
          <Link
            href="/download/"
            className="text-[12px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Install app
          </Link>
        </header>

        <main className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14 lg:py-10">
          <section className="hidden lg:block">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Your study space
            </p>
            <h1 className="mt-3 max-w-lg text-balance text-[46px] leading-[0.98] tracking-[-0.035em]">
              Your notes.
              <br />
              Your pace.
              <br />
              <span className="text-primary">Your stride.</span>
            </h1>
            <p className="reading mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Sign in first, then connect Google Drive. StrideApp indexes the text you choose and
              keeps an offline copy on this device and syncs it through Stride Cloud.
            </p>
            <ul className="mt-8 space-y-4">
              {points.map((point) => {
                const Icon = point.icon;
                return (
                  <li key={point.title} className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span>
                      <span className="block font-display text-[13.5px] font-medium">
                        {point.title}
                      </span>
                      <span className="mt-0.5 block max-w-sm text-[12px] leading-relaxed text-muted-foreground">
                        {point.body}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-8 flex items-center gap-2 text-[11px] text-muted-foreground">
              <Check className="size-3.5 text-primary" />
              Your account syncs through Stride Cloud; this browser keeps an offline copy.
            </p>
          </section>

          <section className="w-full max-w-md justify-self-center lg:justify-self-end">
            <div className="rounded-[2rem] border border-border bg-card/95 p-5 shadow-lift backdrop-blur-sm sm:p-7">
              {children}
            </div>
            <p className="mt-3 text-center text-[10.5px] leading-relaxed text-muted-foreground">
              Stride Cloud keeps your account and progress in sync across devices. This browser keeps an offline copy.
            </p>
            <div className="mt-2 flex justify-center gap-4 text-[10px] text-muted-foreground">
              <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
              <Link href="/terms/" className="hover:text-foreground">Terms</Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
