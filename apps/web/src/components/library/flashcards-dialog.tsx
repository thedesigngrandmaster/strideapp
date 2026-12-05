import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Cards, CheckCircle2, FileText, RotateCcw } from "@/components/icons";
import { MathText } from "@/components/common/math-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { sentences } from "@/lib/study/retrieval";
import type { Chunk, StudyDocument } from "@/lib/types";
import { truncate } from "@/lib/utils";

interface Flashcard {
  id: string;
  front: string;
  back: string;
  citation: string;
}

function cardsFromChunks(chunks: Chunk[], document: StudyDocument): Flashcard[] {
  return chunks
    .map((chunk) => {
      const list = sentences(chunk.text);
      const answer = list.slice(0, 3).join(" ") || chunk.text;
      if (!answer.trim()) return null;
      return {
        id: chunk.id,
        front: chunk.heading && chunk.heading.length > 4
          ? `Explain: ${chunk.heading.replace(/[.?!]+$/, "")}`
          : `What is the key idea on page ${chunk.page}?`,
        back: truncate(answer, 520),
        citation: `${document.name} · p. ${chunk.page}`,
      } satisfies Flashcard;
    })
    .filter((card): card is Flashcard => Boolean(card))
    .slice(0, 24);
}

export function FlashcardsDialog({
  open,
  onOpenChange,
  document,
  chunks,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: StudyDocument | null;
  chunks: Chunk[] | undefined;
}) {
  const cards = useMemo(
    () => (document ? cardsFromChunks(chunks ?? [], document) : []),
    [chunks, document],
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setFlipped(false);
    }
  }, [open, document?.id]);

  const card = cards[index];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge variant="lavender" className="gap-1.5">
              <Cards className="size-3" />
              Flashcards
            </Badge>
            <Badge variant="outline">{cards.length} cards</Badge>
          </div>
          <DialogTitle className="break-words">{document?.name ?? "Flashcards"}</DialogTitle>
          <DialogDescription>
            Quick recall cards built from the passages in this source. Tap the card to reveal the
            answer, then move to the next one.
          </DialogDescription>
        </DialogHeader>

        {card ? (
          <>
            <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
              <span>
                Card {index + 1} of {cards.length}
              </span>
              <span className="flex items-center gap-1">
                <FileText className="size-3" />
                {card.citation}
              </span>
            </div>
            <Progress value={((index + 1) / cards.length) * 100} className="h-1.5" />

            <button
              type="button"
              onClick={() => setFlipped((current) => !current)}
              className="min-h-[250px] w-full rounded-3xl border border-border bg-muted/30 p-5 text-left transition-colors hover:border-primary/30 sm:p-7"
            >
              <div className="flex min-h-[200px] flex-col justify-between gap-6">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-primary">
                    {flipped ? "Answer" : "Prompt"}
                  </p>
                  <MathText
                    text={flipped ? card.back : card.front}
                    className="mt-3 block break-words font-display text-[18px] leading-relaxed sm:text-[20px]"
                  />
                </div>
                <p className="text-[10.5px] text-muted-foreground">
                  {flipped ? "Tap to hide the answer" : "Tap to reveal the source-backed answer"}
                </p>
              </div>
            </button>

            <DialogFooter className="flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setFlipped(false);
                  setIndex((current) => (current - 1 + cards.length) % cards.length);
                }}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setFlipped(false);
                  setIndex(0);
                }}
              >
                <RotateCcw className="size-4" />
                Restart
              </Button>
              <Button
                onClick={() => {
                  setFlipped(false);
                  setIndex((current) => (current + 1) % cards.length);
                }}
              >
                Next card
                <ArrowRight className="size-4" />
              </Button>
            </DialogFooter>
          </>
        ) : (
          <div className="rounded-3xl border border-border bg-muted/30 p-8 text-center">
            <CheckCircle2 className="mx-auto size-8 text-primary" />
            <p className="mt-3 font-display text-[16px]">No flashcards yet.</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
              This source does not have enough readable text to build cards. Try another file.
            </p>
          </div>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
