
import { Link } from "@/lib/router";
import { usePathname } from "@/lib/router";
import { MOBILE_NAV_ITEMS } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  const base = href.replace(/\/$/, "");
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/90 px-2 pt-1.5 backdrop-blur-xl lg:hidden"
      aria-label="Main"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-end">
        {MOBILE_NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          const isAsk = item.href === "/ask/";

          if (isAsk) {
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                className="flex flex-col items-center gap-0.5 pb-1"
                aria-current={active ? "page" : undefined}
              >
                <span
                  className={cn(
                    "grid size-14 -translate-y-3 place-items-center rounded-full border-4 border-card bg-primary text-primary-foreground shadow-lift transition-transform active:scale-95",
                    active && "bg-primary",
                  )}
                >
                  <Icon className="size-6" />
                </span>
                <span className="-mt-2 font-display text-[10px] font-medium text-primary">
                  Ask
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl py-2 text-[10px] transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon className={cn("size-5", active && "stroke-[2.2]")} />
              <span className="font-display font-medium">{item.shortLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
