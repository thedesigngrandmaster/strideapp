import logoSvg from "@/assets/logo.svg?raw";
import { cn } from "@/lib/utils";

function inlineSvg(markup: string): string {
  return markup
    .replace(/^<\?xml[^>]*>\s*/i, "")
    .replace(/<svg\b([^>]*)>/i, (_, attributes: string) => {
      const cleaned = attributes
        .replace(/\swidth="[^"]*"/i, "")
        .replace(/\sheight="[^"]*"/i, "");
      return `<svg${cleaned} class="h-full w-full" aria-hidden="true" focusable="false">`;
    });
}

const LOGO_MARKUP = inlineSvg(logoSvg);

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid size-9 shrink-0 place-items-center overflow-hidden rounded-full",
        className,
      )}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: LOGO_MARKUP }}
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
