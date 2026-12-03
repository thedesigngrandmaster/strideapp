import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="StrideApp"
      className={cn("size-9", className)}
    >
      <rect width="48" height="48" rx="14" fill="#6A4C6E" />
      <path
        d="M31.5 15.5c-1.8-2.4-5.4-3-7.9-1.4-2.7 1.7-2.4 5.4.4 6.6l4.2 1.8c3 1.3 3.3 5.4.5 7.1-2.5 1.5-6.2.9-8-1.4"
        stroke="#FAF7F2"
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="34" cy="33" r="2.4" fill="#F2C14E" />
    </svg>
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
