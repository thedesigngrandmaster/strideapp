import { Zap } from "@/components/icons";
import { levelProgress } from "@/lib/gamification";
import { cn } from "@/lib/utils";

interface XpBarProps {
  xp: number;
  className?: string;
  compact?: boolean;
}

export function XpBar({ xp, className, compact = false }: XpBarProps) {
  const progress = levelProgress(xp);
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-display text-[12px] font-medium">
          <Zap className="size-3.5 text-[#b26a1b]" />
          Level {progress.level}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {progress.intoLevel}/{progress.levelSpan} XP
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-accent transition-all duration-700"
          style={{ width: `${Math.max(3, progress.percent)}%` }}
        />
      </div>
      {!compact && (
        <p className="text-[10px] text-muted-foreground">
          {progress.nextLevelXp - xp} XP to level {progress.level + 1}
        </p>
      )}
    </div>
  );
}
