
import { useEffect, useState } from "react";
import { Link } from "@/lib/router";
import { usePathname } from "@/lib/router";
import { Flame, Settings, WifiOff } from "@/components/icons";
import { LogoMark } from "@/components/brand/logo";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { pageTitle } from "@/components/layout/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useOnline } from "@/lib/hooks/use-online";
import { useAuth } from "@/lib/hooks/use-auth";
import { formatDay } from "@/lib/date";

export function TopBar() {
  const pathname = usePathname();
  const { profile, authenticated } = useAuth();
  const account = authenticated ? profile : undefined;
  const online = useOnline();
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    setDateLabel(formatDay(new Date()));
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" prefetch className="lg:hidden" aria-label="StrideApp home">
            <LogoMark className="size-9" />
          </Link>
          <div className="min-w-0">
            <p className="hidden text-[11px] uppercase tracking-[0.14em] text-muted-foreground sm:block">
              {dateLabel || "Today"}
            </p>
            <p className="truncate font-display text-[17px] font-medium lg:hidden">
              {pageTitle(pathname)}
            </p>
            <p className="hidden font-display text-[15px] font-medium text-muted-foreground lg:block">
              Your notes, your pace.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!online && (
            <Badge variant="butter" className="gap-1.5">
              <WifiOff className="size-3" />
              <span className="hidden sm:inline">Offline</span>
            </Badge>
          )}
          <Link href="/progress/" prefetch aria-label="View streak">
            <Badge variant="honey" className="h-8 gap-1.5 px-3">
              <Flame className="size-3.5 text-[#b26a1b]" />
              {account ? `${account.streak}` : "—"}
              <span className="hidden sm:inline">day streak</span>
            </Badge>
          </Link>
          <Link
            href="/settings/"
            prefetch
            className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:hidden"
            aria-label="Settings"
          >
            <Settings className="size-[18px]" />
          </Link>
          {authenticated && <SignOutButton compact />}
          <Link href="/settings/" prefetch className="hidden lg:block" aria-label="Your profile">
            <Avatar name={account?.name ?? "Guest"} src={account?.avatarUrl} className="size-9" />
          </Link>
        </div>
      </div>
    </header>
  );
}
