import type { ReactNode } from "react";
import { Link, usePathname } from "@/lib/router";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Github,
  Mail,
  ShieldCheck,
  type IconType,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GITHUB_URL =
  import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";

interface LegalPageProps {
  eyebrow: string;
  title: string;
  summary: string;
  updated: string;
  icon: IconType;
  toc: Array<{ id: string; title: string }>;
  other: { href: string; label: string };
  children: ReactNode;
}

function LegalNavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const base = href.replace(/\/$/, "");
  const active = pathname === base || pathname === href || pathname.startsWith(`${base}/`);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full px-2.5 py-1.5 text-[11.5px] transition-colors sm:px-3",
        active
          ? "bg-primary-soft font-medium text-primary"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

export function LegalPage({
  eyebrow,
  title,
  summary,
  updated,
  icon: Icon,
  toc,
  other,
  children,
}: LegalPageProps) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="StrideApp home" className="shrink-0">
            <Logo />
          </Link>
          <nav className="flex items-center gap-0.5" aria-label="Legal pages">
            <LegalNavLink href="/privacy/">Privacy</LegalNavLink>
            <LegalNavLink href="/terms/">Terms</LegalNavLink>
            <Button asChild size="sm" variant="outline" className="ml-1 hidden sm:inline-flex">
              <Link href="/">
                <ArrowLeft className="size-3.5" />
                Home
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-border/70">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(106,76,110,0.14),transparent_34%),radial-gradient(circle_at_88%_20%,rgba(242,193,78,0.14),transparent_34%)]"
            aria-hidden="true"
          />
          <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.12]" aria-hidden="true" />
          <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 border-primary/20 bg-card/70 px-3 py-1.5">
                <Icon className="size-3.5 text-primary" />
                {eyebrow}
              </Badge>
              <span className="text-[11px] text-muted-foreground">Last updated {updated}</span>
            </div>
            <h1 className="mt-5 max-w-3xl text-balance text-[38px] leading-[0.98] tracking-[-0.035em] sm:text-[50px]">
              {title}
            </h1>
            <p className="reading mt-4 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground sm:text-[14.5px]">
              {summary}
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8 lg:py-14">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  On this page
                </p>
                <nav className="mt-3" aria-label="On this page">
                  <ol className="space-y-1">
                    {toc.map((item, index) => (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          className="group flex items-start gap-2 rounded-xl px-2 py-1.5 text-[11.5px] leading-snug text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                        >
                          <span className="mt-px w-4 shrink-0 font-mono text-[9.5px] text-primary/60 group-hover:text-primary">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {item.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </div>

              <div className="rounded-2xl border border-border/80 bg-card/70 p-4">
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium">
                  <Mail className="size-3.5 text-primary" />
                  Questions or requests?
                </p>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                  Open an issue on GitHub. For a hosted instance, use the operator&apos;s contact
                  address.
                </p>
                <a
                  href={`${GITHUB_URL}/issues`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-[10.5px] font-medium text-primary hover:underline"
                >
                  GitHub issues
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          </aside>

          <article className="min-w-0 max-w-3xl">
            {children}

            <div className="mt-9 rounded-3xl border border-border/80 bg-primary-soft/20 p-5">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                <ShieldCheck className="size-4" />
                Keep reading
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Link
                  href={other.href}
                  className="inline-flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-2.5 text-[12px] font-medium transition-colors hover:border-primary/30 hover:bg-card/80 sm:justify-start"
                >
                  {other.label}
                  <ArrowRight className="size-3.5 text-primary" />
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-2.5 text-[12px] font-medium transition-colors hover:border-primary/30 hover:bg-card/80 sm:justify-start"
                >
                  Back to StrideApp
                  <ArrowLeft className="size-3.5 text-primary" />
                </Link>
              </div>
            </div>
          </article>
        </div>
      </main>

      <footer className="border-t border-border bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-9 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div>
            <Logo />
            <p className="mt-2 max-w-sm text-[11.5px] leading-relaxed text-muted-foreground">
              An offline-first, source-grounded study companion. Your notes, your pace, your stride.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[11.5px] text-muted-foreground">
            <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms/" className="hover:text-foreground">Terms</Link>
            <Link href="/download/" className="hover:text-foreground">Download</Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-foreground"
            >
              <Github className="size-3.5" />
              GitHub
            </a>
          </div>
        </div>
        <div className="border-t border-border/60 py-4 text-center text-[10.5px] text-muted-foreground">
          © {new Date().getFullYear()} StrideApp. Grounded answers, not confident guesses.
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border/60 pt-6 first:border-t-0 first:pt-0">
      <h2 className="font-display text-[19px] leading-tight tracking-[-0.01em]">{title}</h2>
      <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2.5">
          <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
