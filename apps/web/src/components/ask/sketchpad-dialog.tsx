import { useEffect, useRef, useState } from "react";
import { Eraser, Loader2, RotateCcw, Sparkles } from "@/components/icons";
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
import { canvasToBlob } from "@/lib/ocr";

const WIDTH = 1100;
const HEIGHT = 640;

export function SketchpadDialog({
  open,
  onOpenChange,
  onExport,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (blob: Blob) => void | Promise<void>;
  busy?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const historyRef = useRef<ImageData[]>([]);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [eraser, setEraser] = useState(false);
  const [hasInk, setHasInk] = useState(false);

  const resetCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [];
    setHasInk(false);
  };

  useEffect(() => {
    if (!open) return;
    resetCanvas();
    setEraser(false);
  }, [open]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const saveHistory = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    historyRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
    if (historyRef.current.length > 12) historyRef.current.shift();
  };

  const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    saveHistory();
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastRef.current = point(event);
  };

  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastRef.current) return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const next = point(event);
    context.strokeStyle = eraser ? "#ffffff" : "#1f1722";
    context.lineWidth = eraser ? 34 : 5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(lastRef.current.x, lastRef.current.y);
    context.lineTo(next.x, next.y);
    context.stroke();
    lastRef.current = next;
    setHasInk(true);
  };

  const end = (event: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    lastRef.current = null;
    canvasRef.current?.releasePointerCapture(event.pointerId);
  };

  const undo = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const previous = historyRef.current.pop();
    if (previous) {
      context.putImageData(previous, 0, 0);
      setHasInk(true);
    } else {
      resetCanvas();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            <Sparkles className="size-3.5" />
            Sketch a question or diagram
          </div>
          <DialogTitle>Write it by hand. We will read it.</DialogTitle>
          <DialogDescription>
            Use a stylus, mouse, or finger. OCR works best on dark ink over a clean background.
            You can correct the transcription before asking.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={eraser ? "soft" : "outline"}
            onClick={() => setEraser((current) => !current)}
          >
            <Eraser className="size-3.5" />
            {eraser ? "Eraser on" : "Eraser"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={undo} disabled={!hasInk}>
            <RotateCcw className="size-3.5" />
            Undo
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resetCanvas}>
            Clear
          </Button>
          <span className="ml-auto text-[10.5px] text-muted-foreground">
            {hasInk ? "Ready to read" : "Start writing"}
          </span>
        </div>
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          className="aspect-[11/6] w-full cursor-crosshair touch-none rounded-3xl border border-border bg-white shadow-inner"
          aria-label="Sketch pad"
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>Cancel</Button>
          </DialogClose>
          <Button
            disabled={!hasInk || busy}
            onClick={async () => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const blob = await canvasToBlob(canvas);
              await onExport(blob);
            }}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {busy ? "Reading sketch…" : "Read sketch"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
