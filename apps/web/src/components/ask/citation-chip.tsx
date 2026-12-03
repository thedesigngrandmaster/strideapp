
import { FileText } from "@/components/icons";
import type { Citation } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CitationChipProps {
  citation: Citation;
  index: number;
  onClick: () => void;
  className?: string;
}

export function CitationChip({ citation, index, onClick, className }: CitationChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-left text-[10.5px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground",
        className,
      )}
    >
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-primary-soft text-[9px] font-medium text-primary">
        {index + 1}
      </span>
      <FileText className="size-3 shrink-0" />
      <span className="truncate">{citation.documentName}</span>
      <span className="shrink-0 text-primary">p. {citation.page}</span>
    </button>
  );
}
