import { cn, masteryLabel, masteryTone, pct } from "@/lib/utils";

interface MasteryBarProps {
  label: string;
  value: number;
  course?: string;
  showLabel?: boolean;
  className?: string;
}

const toneBar = {
  coral: "bg-coral",
  butter: "bg-accent",
  teal: "bg-primary",
};

const toneText = {
  coral: "text-destructive",
  butter: "text-[#8a6a1f]",
  teal: "text-primary",
};

export function MasteryBar({ label, value, course, showLabel = true, className }: MasteryBarProps) {
  const tone = masteryTone(value);
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[13px] font-medium">{label}</p>
          {course && <p className="truncate text-[11px] text-muted-foreground">{course}</p>}
        </div>
        <span className={cn("shrink-0 font-display text-[12px] font-medium", toneText[tone])}>
          {pct(value)}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all duration-700", toneBar[tone])}
          style={{ width: `${Math.max(3, Math.min(100, value))}%` }}
        />
      </div>
      {showLabel && (
        <p className="text-[10px] text-muted-foreground">{masteryLabel(value)}</p>
      )}
    </div>
  );
}
