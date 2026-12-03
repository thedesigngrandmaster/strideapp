import type { IconType } from "@/components/icons";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: IconType;
  tone?: "mint" | "butter" | "lavender" | "coral";
  className?: string;
}

const tones = {
  mint: "bg-primary-soft text-primary",
  butter: "bg-butter text-[#8a6a1f]",
  lavender: "bg-lavender text-[#4a3f72]",
  coral: "bg-coral-soft text-destructive",
};

export function StatCard({ label, value, hint, icon: Icon, tone = "mint", className }: StatCardProps) {
  return (
    <div className={cn("card-soft flex items-start gap-3 p-4 sm:p-5", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", tones[tone])}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 font-display text-[26px] leading-none tracking-tight">{value}</p>
        {hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}
