
import { useEffect, useState } from "react";
import { Link } from "@/lib/router";
import {
  Apple,
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Github,
  Globe,
  Laptop,
  Monitor,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/lib/hooks/use-install-prompt";

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/thedesigngrandmaster/strideapp";
const RELEASES_URL =
  import.meta.env.VITE_DESKTOP_DOWNLOAD_URL ||
  (GITHUB_URL !== "https://github.com/thedesigngrandmaster/strideapp" ? `${GITHUB_URL}/releases/latest` : "");

type Platform = "ios" | "android" | "mac" | "windows" | "linux" | "other";

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  if (/macintosh|mac os x/.test(ua)) return "mac";
  if (/windows/.test(ua)) return "windows";
  if (/linux/.test(ua)) return "linux";
  return "other";
}

const installSteps: Record<Platform, { title: string; steps: string[] }> = {
  ios: {
    title: "Install on iPhone or iPad",
    steps: [
      "Open this page in Safari.",
      "Tap the Share button in the toolbar.",
      "Choose “Add to Home Screen”, then tap Add.",
    ],
  },
  android: {
    title: "Install on Android",
    steps: [
      "Open this page in Chrome.",
      "Tap the three-dot menu.",
      "Choose “Install app” or “Add to Home screen”.",
    ],
  },
  mac: {
    title: "Install on Mac",
    steps: [
      "Open this page in Chrome or Edge.",
      "Click the install icon in the address bar.",
      "Confirm “Install”.",
    ],
  },
  windows: {
    title: "Install on Windows",
    steps: [
      "Open this page in Chrome or Edge.",
      "Click the install icon in the address bar.",
      "Confirm “Install”.",
    ],
  },
  linux: {
    title: "Install on Linux",
    steps: [
      "Open this page in Chrome or Chromium.",
      "Click the install icon in the address bar.",
      "Confirm “Install”.",
    ],
  },
  other: {
    title: "Install StrideApp",
    steps: [
      "Open this page in Chrome, Edge, or Safari.",
      "Use the browser’s Install / Add to Home Screen option.",
      "Launch StrideApp from your apps like any other app.",
    ],
  },
};

export default function DownloadPage() {
  const install = useInstallPrompt();
  const [platform, setPlatform] = useState<Platform>("other");
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setPlatform(detectPlatform());
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
  }, []);

  const guide = installSteps[platform];

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="StrideApp home">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="hidden text-[13px] text-muted-foreground hover:text-foreground sm:block">
              Back to home
            </Link>
            <Button asChild size="sm">
<Link href="/today/" prefetch>
                Open app
                <ArrowRight className="size-4" />
              </Link>
</Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="mint" className="gap-1.5">
            <Download className="size-3.5" />
            Download & install
          </Badge>
          <h1 className="mt-4 text-balance text-[38px] leading-[1.02] sm:text-[54px]">
            Take your study companion with you.
          </h1>
          <p className="reading mt-4 text-[15px] leading-relaxed text-muted-foreground sm:text-[17px]">
            StrideApp is a Progressive Web App: install it from your browser and it opens like a
            native app, works offline, and keeps your library on your device. A packaged desktop
            build is on the roadmap.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* PWA install */}
          <section className="card-soft relative overflow-hidden p-6 sm:p-8">
            <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary-soft blur-2xl" />
            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
                  <Globe className="size-6" />
                </span>
                <Badge variant="success" className="gap-1.5">
                  <Check className="size-3" />
                  Recommended
                </Badge>
              </div>
              <h2 className="mt-4 text-[26px] leading-tight">Install the PWA</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                No app store, no download queue. Install from your browser and StrideApp gets its
                own icon, window, and offline cache.
              </p>

              <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-4">
                <p className="font-display text-[14px] font-medium">{guide.title}</p>
                <ol className="mt-2 space-y-1.5">
                  {guide.steps.map((step, index) => (
                    <li key={step} className="flex gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card text-[10px] font-medium text-primary">
                        {index + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                {install.canInstall ? (
                  <Button onClick={() => void install.install()} size="lg" className="w-full sm:w-auto">
                    <Download className="size-4" />
                    Install StrideApp
                  </Button>
                ) : (
                  <Button asChild size="lg" className="w-full sm:w-auto">
                    <Link href="/today/" prefetch>
                      Open the web app
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                )}
                <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
<Link href="/today/" prefetch>
                    Use in browser
                  </Link>
</Button>
              </div>

              {install.installed || installed ? (
                <p className="mt-3 flex items-center gap-1.5 text-[12px] text-success">
                  <Check className="size-3.5" />
                  StrideApp is already installed on this device.
                </p>
              ) : (
                <p className="mt-3 text-[11px] text-muted-foreground">
                  Installation availability depends on your browser. The web app always works
                  without installing.
                </p>
              )}
            </div>
          </section>

          {/* Desktop */}
          <section className="card-soft flex flex-col p-6 sm:p-8">
            <span className="grid size-12 place-items-center rounded-2xl bg-lavender text-[#4a3f72]">
              <Laptop className="size-6" />
            </span>
            <h2 className="mt-4 text-[26px] leading-tight">Desktop app</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              A Tauri build will add local file imports, a native SQLite store, and background
              Drive indexing. It is not published yet.
            </p>

            <div className="mt-5 space-y-2">
              {[
                { icon: Monitor, label: "Windows", note: "Coming soon" },
                { icon: Apple, label: "macOS", note: "Coming soon" },
                { icon: Laptop, label: "Linux", note: "Coming soon" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-muted/30 px-3.5 py-2.5"
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    <span className="flex-1 text-[13px] font-medium">{item.label}</span>
                    <span className="text-[11px] text-muted-foreground">{item.note}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-auto pt-5">
              {RELEASES_URL ? (
                <Button asChild variant="outline" className="w-full">
                  <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                    <Github className="size-4" />
                    Follow desktop releases
                    <ExternalLink className="size-3.5" />
                  </a>
                </Button>
              ) : (
                <Button variant="outline" className="w-full" disabled>
                  <Github className="size-4" />
                  Desktop builds coming soon
                </Button>
              )}
            </div>
          </section>
        </div>

        {/* Trust row */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            {
              icon: WifiOff,
              title: "Offline after first load",
              body: "The app shell and saved study data stay available without a network.",
            },
            {
              icon: ShieldCheck,
              title: "Offline-ready by design",
              body: "Answers, quizzes, paths, and progress are cached on this device and sync through Stride Cloud.",
            },
            {
              icon: Smartphone,
              title: "One library, any screen",
              body: "Install on your laptop and phone; sign in once and your library follows you.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="rounded-3xl border border-border bg-card p-4">
                <Icon className="size-4 text-primary" />
                <p className="mt-2 font-display text-[14px] font-medium">{item.title}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-10 rounded-3xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[22px]">Prefer to self-host or build from source?</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                The web app is a React + Vite static app; the API is Go + SQLite. Both live in the
                same repository.
              </p>
            </div>
            <Button asChild variant="outline" className="shrink-0">
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                <Github className="size-4" />
                View source
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          </div>
        </div>
      </main>

      <footer className="border-t border-border py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 text-[12px] text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} StrideApp</span>
          <div className="flex gap-5">
            <Link href="/" className="hover:text-foreground">Home</Link>
            <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms/" className="hover:text-foreground">Terms</Link>
            <Link href="/today/" className="hover:text-foreground">Open app</Link>
            <a href={GITHUB_URL} className="inline-flex items-center gap-1.5 hover:text-foreground">
              <Github className="size-3.5" />
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
