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
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-11 items-center rounded-full text-[#8c8992] transition-colors duration-200",
                active ? "gap-1 pr-3 text-white" : "w-11 justify-center hover:text-white",
              )}
            >
              <motion.span
                layout
                transition={{ duration: 0.28, ease: EASE }}
                className={cn(
                  "relative grid size-9 shrink-0 place-items-center rounded-full transition-colors",
                  active
                    ? "bg-gradient-to-br from-[#a855f7] via-[#7c3aed] to-[#5b21b6] text-white shadow-[0_0_26px_rgba(124,58,237,0.62)]"
                    : "group-hover:bg-white/[0.06]",
                )}
              >
                <Icon className={cn("size-[19px]", active && "stroke-[2.2]")} />
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-0.5 top-1/2 h-0 w-0 -translate-y-1/2 border-y-[5px] border-l-[7px] border-y-transparent border-l-[#7c3aed]"
                  />
                )}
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
