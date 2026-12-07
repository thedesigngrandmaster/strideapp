import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/icons/icon.svg"
      alt=""
      aria-hidden="true"
      className={cn("size-9 shrink-0 rounded-full object-contain", className)}
      draggable={false}
    />
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-[21px] font-medium tracking-tight text-foreground">
          Stride<span className="text-primary">App</span>
        </span>
      )}
    </span>
  );
}
