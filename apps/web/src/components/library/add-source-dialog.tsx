import { useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Cloud,
  FileText,
  Info,
  LinkIcon,
  Loader2,
  ShieldCheck,
  Upload,
} from "@/components/icons";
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
import { Input } from "@/components/ui/input";
import {
  MAX_UPLOAD_BYTES,
  isSupportedFile,
  supportedFileList,
} from "@/lib/documents/extract";
import { assignDocumentsToCourse, getCourse } from "@/lib/db/repositories";
import { importFile, importLink } from "@/lib/study/import";
import type { Course } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

export type SourceMode = "file" | "link";

export function AddSourceDialog({
  open,
  onOpenChange,
  initialMode = "file",
  courses,
  defaultCourseId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: SourceMode;
  courses?: Course[];
  defaultCourseId?: string;
}) {
  const [mode, setMode] = useState<SourceMode>(initialMode);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [courseId, setCourseId] = useState(defaultCourseId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setFile(null);
    setUrl("");
    setCourseId(defaultCourseId ?? courses?.[0]?.id ?? "");
    setError(null);
    setBusy(false);
    setDragging(false);
  }, [open, initialMode, defaultCourseId, courses]);

  const chooseFile = (next: File | null) => {
    if (!next) return;
    setError(null);
    if (!isSupportedFile(next)) {
      setError("Choose a PDF, DOCX, PPTX, XLSX, TXT, Markdown, CSV, JSON, or HTML file.");
      return;
    }
    if (next.size > MAX_UPLOAD_BYTES) {
      setError(
        `That file is ${formatBytes(next.size)}. Uploads are limited to 3 MB — switch to Link and paste a share link instead.`,
      );
      return;
    }
    setFile(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files[0] ?? null);
  };

  const submit = async () => {
    setError(null);
    if (mode === "file" && !file) {
      setError("Choose a file first.");
      return;
    }
    if (mode === "link" && url.trim().length === 0) {
      setError("Paste a link first.");
      return;
    }

    setBusy(true);
    try {
      const selectedCourse = courses?.find((course) => course.id === courseId);
      const options = {
        courseId: selectedCourse?.id,
        folder: selectedCourse
          ? `${selectedCourse.code || selectedCourse.title} materials`
          : undefined,
      };
      const document =
        mode === "file" && file
          ? await importFile(file, options)
          : await importLink(url, options);

      if (selectedCourse) {
        const current = await getCourse(selectedCourse.id);
        if (current) {
          await assignDocumentsToCourse(
            current.id,
            Array.from(new Set([...current.documentIds, document.id])),
          );
        }
      }

      toast("Source indexed", {
        description: selectedCourse
          ? `${document.name} is ready in ${selectedCourse.code || selectedCourse.title}.`
          : `${document.name} is ready for grounded questions and practice.`,
      });
      onOpenChange(false);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "StrideApp could not read that source. Try another file or link.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogHeaderTitle />
          <DialogDescription>
            Add a textbook, past question, slide deck, or set of notes. StrideApp keeps the
            extracted text and citations, not the original file.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted/60 p-1">
          <button
            type="button"
            onClick={() => setMode("file")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium transition-colors",
              mode === "file" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            <Upload className="size-4" />
            Upload file
          </button>
          <button
            type="button"
            onClick={() => setMode("link")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium transition-colors",
              mode === "link" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            <LinkIcon className="size-4" />
            Paste link
          </button>
        </div>

        {courses && courses.length > 0 && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              Add to course
            </span>
            <select
              value={courseId}
              onChange={(event) => setCourseId(event.target.value)}
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-[12px] text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
            >
              <option value="">General library</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code ? `${course.code} · ${course.title}` : course.title}
                </option>
              ))}
            </select>
          </label>
        )}

        {mode === "file" ? (
          <div className="space-y-3">
            <div
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
              }}
              className={cn(
                "cursor-pointer rounded-3xl border border-dashed p-6 text-center transition-colors",
                dragging
                  ? "border-primary bg-primary-soft/50"
                  : "border-border bg-muted/30 hover:border-primary/40 hover:bg-primary-soft/20",
              )}
            >
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-card text-primary shadow-sm">
                {file ? <FileText className="size-5" /> : <Upload className="size-5" />}
              </span>
              {file ? (
                <>
                  <p className="mt-3 break-words font-display text-[14px]">{file.name}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatBytes(file.size)} · ready to index
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 font-display text-[14px]">Drop a file here, or choose one</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    PDF, DOCX, PPTX, XLSX, TXT, Markdown, CSV, JSON, or HTML. Maximum 3 MB.
                  </p>
                </>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={supportedFileList()}
              className="sr-only"
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
            />
            <div className="flex items-start gap-2 rounded-2xl bg-butter/35 p-3 text-[11px] leading-relaxed text-[#6b5312]">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Working with a larger textbook or PDF? Switch to <strong>Paste link</strong> and
                add a public Google Drive, Dropbox, or direct file link.
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                Source link
              </span>
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://drive.google.com/file/d/…"
                inputMode="url"
                autoComplete="off"
              />
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                "Google Drive file links",
                "Dropbox shared links",
                "Direct PDF or DOCX links",
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-2xl bg-muted/50 px-3 py-2 text-[10.5px] text-muted-foreground"
                >
                  <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                  {item}
                </div>
              ))}
            </div>
            <div className="flex items-start gap-2 rounded-2xl bg-primary-soft/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <Cloud className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                Make sure the file is shared with “Anyone with the link”. Private Drive folders
                need a Google connection; for now, paste a link to one public file.
              </span>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-2xl border border-[#e8c9c1] bg-coral-soft/70 p-3 text-[11.5px] leading-relaxed text-destructive">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2 rounded-2xl border border-border p-3 text-[10.5px] text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-primary" />
          Pages, slides, and citations stay on this device. Nothing is uploaded to a StrideApp
          server.
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {busy ? "Indexing source…" : "Index source"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogHeaderTitle() {
  return (
    <DialogTitle className="flex flex-wrap items-center gap-2">
      Add a source
      <Badge variant="mint" className="gap-1 text-[10px]">
        <ShieldCheck className="size-3" />
        Grounded
      </Badge>
    </DialogTitle>
  );
}
