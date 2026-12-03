import { XCircle } from "@/components/icons";

export function AuthField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-[11.5px] font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-[10.5px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AuthError({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-coral-soft/70 px-3.5 py-3 text-[12px] leading-relaxed text-destructive"
    >
      <XCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function AuthNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-muted/40 px-3.5 py-3 text-[11px] leading-relaxed text-muted-foreground">
      {children}
    </div>
  );
}
