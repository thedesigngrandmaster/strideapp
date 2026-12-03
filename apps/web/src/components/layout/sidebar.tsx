
import { Link } from "@/lib/router";
import { usePathname } from "@/lib/router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Cloud,
  CloudOff,
  Download,
  Flame,
  Settings,
  Snowflake,
} from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db/database";
import { useAuth } from "@/lib/hooks/use-auth";
import { useOnline } from "@/lib/hooks/use-online";
import { useInstallPrompt } from "@/lib/hooks/use-install-prompt";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  const base = href.replace(/\/$/, "");
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const { profile, authenticated } = useAuth();
  const account = authenticated ? profile : undefined;
  const online = useOnline();
  const outbox = useLiveQuery(() => db.outbox.count(), []);
  const install = useInstallPrompt();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col border-r border-border bg-card/75 px-4 py-5 backdrop-blur-xl lg:flex">
      <Link href="/" prefetch className="px-2" aria-label="StrideApp home">
        <Logo />
      </Link>

      <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Main">
        <p className="px-3 pb-2 font-sans text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
          Study
        </p>
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              className={cn(
                "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[14px] transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-soft"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon className={cn("size-[18px]", active ? "text-primary-foreground" : "text-muted-foreground group-hover:text-primary")} />
              <span className="font-display font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3">
        <div className="rounded-3xl border border-border bg-accent-soft/70 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-display text-sm font-medium text-foreground">
              <Flame className="size-4 text-[#b26a1b]" />
              {account ? `${account.streak}-day streak` : "—"}
            </span>
            <Badge variant="honey" className="gap-1">
              <Snowflake className="size-3" />
              {account?.freezeCount ?? 0}
            </Badge>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
            {account?.lastActiveDate
              ? "One short session keeps today counted."
              : "Start with five gentle minutes."}
          </p>
          <Link
            href="/progress/"
            prefetch
            className="mt-2 inline-flex items-center gap-1 font-display text-[12px] font-medium text-primary hover:underline"
          >
            See progress
          </Link>
        </div>

        {install.canInstall && (
          <button
            onClick={() => void install.install()}
            className="flex w-full items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2.5 text-left text-[12px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
          >
            <Download className="size-4 text-primary" />
            <span>
              <span className="block font-display text-[13px] font-medium text-foreground">
                Install StrideApp
              </span>
              Works offline, opens like an app.
            </span>
          </button>
        )}

        <div className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground">
          {online ? (
            outbox && outbox > 0 ? (
              <>
                <Cloud className="size-3.5 text-primary" />
                {outbox} change{outbox === 1 ? "" : "s"} saved, waiting to sync
              </>
            ) : (
              <>
                <Cloud className="size-3.5 text-primary" />
                All work saved on this device
              </>
            )
          ) : (
            <>
              <CloudOff className="size-3.5 text-[#8a6a1f]" />
              Offline · saved work is available
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-card px-2.5 py-2">
          <Avatar name={account?.name ?? "Guest"} src={account?.avatarUrl} className="size-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[13px] font-medium">{account?.name ?? "Guest"}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {account?.university || "Sign in to connect Drive"}
            </p>
          </div>
          <Link
            href="/settings/"
            prefetch
            className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Settings"
          >
            <Settings className="size-4" />
          </Link>
          {authenticated && <SignOutButton compact className="size-8" />}
        </div>
      </div>
    </aside>
  );
}
