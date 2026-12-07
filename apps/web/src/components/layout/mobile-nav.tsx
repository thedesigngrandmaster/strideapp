import { AnimatePresence, cubicBezier, motion } from "framer-motion";
import { Link } from "@/lib/router";
import { usePathname } from "@/lib/router";
import { MOBILE_NAV_ITEMS } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

const EASE = cubicBezier(0.22, 1, 0.36, 1);

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  const base = href.replace(/\/$/, "");
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 lg:hidden"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      aria-label="Main"
    >
      <div className="pointer-events-auto mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-full border border-white/10 bg-[#08070a]/95 p-1.5 shadow-[0_22px_65px_-14px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
        {MOBILE_NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-11 items-center rounded-full transition-all duration-200",
                active
                  ? "gap-1 bg-coral px-2 pr-2.5 text-white shadow-[0_8px_24px_rgba(224,122,95,0.38)]"
                  : "w-11 justify-center text-[#8c8992] hover:bg-white/[0.06] hover:text-white",
              )}
            >
              <motion.span
                layout
                transition={{ duration: 0.28, ease: EASE }}
                className="relative grid size-8 shrink-0 place-items-center rounded-full"
              >
                <Icon className={cn("size-[19px]", active && "stroke-[2.2]")} />
              </motion.span>
              <AnimatePresence initial={false}>
                {active && (
                  <motion.span
                    key={item.shortLabel}
                    initial={{ opacity: 0, width: 0, x: -4 }}
                    animate={{ opacity: 1, width: "auto", x: 0 }}
                    exit={{ opacity: 0, width: 0, x: -4 }}
                    transition={{ duration: 0.24, ease: EASE }}
                    className="overflow-hidden whitespace-nowrap font-display text-[11px] font-medium tracking-[-0.01em]"
                  >
                    {item.shortLabel}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
