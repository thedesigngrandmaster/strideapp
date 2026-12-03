
import { Check, Flame } from "@/components/icons";
import { dateKey, lastNDays, weekdayLetter } from "@/lib/date";
import { cn } from "@/lib/utils";

interface StreakStripProps {
  activeDates: string[];
  className?: string;
}

export function StreakStrip({ activeDates, className }: StreakStripProps) {
  const days = lastNDays(7);
  const active = new Set(activeDates);
  const today = dateKey();

  return (
    <div className={cn("flex items-end justify-between gap-1.5", className)}>
      {days.map((day) => {
        const key = dateKey(day);
        const isActive = active.has(key);
        const isToday = key === today;
        return (
          <div key={key} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
              {weekdayLetter(day)}
            </span>
            <span
              className={cn(
                "grid size-7 place-items-center rounded-full border text-[10px]",
                isActive
                  ? "border-transparent bg-accent text-accent-foreground"
                  : "border-border bg-muted text-muted-foreground",
                isToday && !isActive && "border-primary/40 bg-card",
                isToday && isActive && "ring-2 ring-primary/20",
              )}
            >
              {isActive ? <Check className="size-3.5" /> : isToday ? <Flame className="size-3.5 text-primary" /> : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}
