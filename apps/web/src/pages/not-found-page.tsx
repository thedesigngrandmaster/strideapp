import { Link } from "@/lib/router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  FileText,
  House,
  Library,
  ListChecks,
  Sparkles,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const quickLinks = [
  { href: "/today/", label: "Today", detail: "Your daily stride", icon: House },
  { href: "/library/", label: "Library", detail: "Indexed documents", icon: Library },
  { href: "/study/", label: "Study path", detail: "What to do next", icon: Compass },
  { href: "/quiz/", label: "Quizzes", detail: "Practice weak topics", icon: ListChecks },
];

export default function NotFound() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-background">
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.16]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-primary-soft/50 blur-3xl"
        aria-hidden="true"
      />

      <header className="relative z-10 mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="StrideApp home">
          <Logo />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back home
        </Link>
      </header>

      <section className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-4 pb-16 pt-10 text-center sm:px-6 sm:pb-24 sm:pt-16">
        <div className="relative animate-fade-up">
          <span
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-display text-[160px] leading-none tracking-[-0.09em] text-primary/[0.07] sm:text-[220px]"
            aria-hidden="true"
          >
            404
          </span>

          <div className="relative mx-auto grid size-36 place-items-center rounded-[42px] border border-border/80 bg-card shadow-[0_24px_60px_-28px_rgba(78,50,102,0.45)] sm:size-40">
            <span className="absolute inset-3 rounded-[34px] border border-dashed border-primary/20" aria-hidden="true" />
            <span className="absolute -right-2 -top-2 grid size-9 place-items-center rounded-2xl bg-butter text-[#8a6a1f] shadow-sm">
              <Sparkles className="size-4" />
            </span>
            <Compass className="size-16 text-primary sm:size-[72px]" strokeWidth={1.2} />
          </div>

          <div className="absolute -left-16 top-4 hidden animate-pulse-soft rounded-2xl border border-border/80 bg-card px-3 py-2 text-left shadow-sm sm:block">
            <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <FileText className="size-3 text-primary" />
              Page 14
            </p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">Source found</p>
          </div>

          <div className="absolute -right-16 bottom-2 hidden rounded-2xl border border-border/80 bg-card px-3 py-2 text-left shadow-sm sm:block">
            <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <BookOpen className="size-3 text-primary" />
              CSC 301
            </p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">Course card</p>
          </div>
        </div>

        <Badge variant="outline" className="mt-8 gap-1.5 border-primary/20 bg-card/70 px-3 py-1.5">
          <Compass className="size-3.5 text-primary" />
          Page not found
        </Badge>

        <h1 className="mt-4 text-balance text-[38px] leading-[1] tracking-[-0.03em] sm:text-[52px]">
          This page took a different stride.
        </h1>
        <p className="reading mx-auto mt-4 max-w-md text-[13.5px] leading-relaxed text-muted-foreground sm:text-[14px]">
          The page you&apos;re looking for doesn&apos;t exist or has been moved. Your library,
          saved answers, and progress are safe in Stride Cloud and cached on this device.
        </p>

        <div className="mt-7 flex w-full flex-col justify-center gap-2 sm:w-auto sm:flex-row">
          <Button asChild className="w-full sm:w-auto">
<Link href="/today/" prefetch>
              <House className="size-4" />
              Go to today
              <ArrowRight className="size-4" />
            </Link>
</Button>
          <Button asChild variant="outline" className="w-full sm:w-auto">
<Link href="/ask/" prefetch>
              <Sparkles className="size-4" />
              Ask your library
            </Link>
</Button>
        </div>

        <div className="mt-12 w-full max-w-xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Or pick up where you left off
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch
                  className="group rounded-2xl border border-border/80 bg-card/70 p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:bg-card hover:shadow-sm"
                >
                  <span className="grid size-8 place-items-center rounded-xl bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="size-4" />
                  </span>
                  <span className="mt-2 block text-[11.5px] font-medium">{link.label}</span>
                  <span className="mt-0.5 block text-[9.5px] leading-snug text-muted-foreground">
                    {link.detail}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <p className="mt-10 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
          Offline-first. Your data is cached on this device.
        </p>
      </section>
    </main>
  );
}
