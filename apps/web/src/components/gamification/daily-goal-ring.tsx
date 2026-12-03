
import { Flame } from "@/components/icons";
import { cn } from "@/lib/utils";

interface DailyGoalRingProps {
  earned: number;
  goal: number;
  size?: number;
  className?: string;
}

export function DailyGoalRing({ earned, goal, size = 116, className }: DailyGoalRingProps) {
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const percent = goal > 0 ? Math.min(100, Math.round((earned / goal) * 100)) : 100;
  const offset = circumference * (1 - percent / 100);

  return (
    <div
      className={cn("relative grid place-items-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${earned} of ${goal} XP today, ${percent} percent of daily goal`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <Flame className="mx-auto size-4 text-[#b26a1b]" />
        <p className="mt-0.5 font-display text-[22px] leading-none">{percent}%</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {earned}/{goal} XP
        </p>
      </div>
    </div>
  );
}
