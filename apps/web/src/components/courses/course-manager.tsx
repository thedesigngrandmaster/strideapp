import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  BookOpen,
  CalendarClock,
  Check,
  Cloud,
  ExternalLink,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { db } from "@/lib/db/database";
import {
  assignDocumentsToCourse,
  deleteCourse,
  saveCourse,
} from "@/lib/db/repositories";
import {
  COURSE_TYPES,
  blankCourse,
  courseLabel,
  normalizeCourse,
} from "@/lib/courses";
import { useOnline } from "@/lib/hooks/use-online";
import { importFile } from "@/lib/study/import";
import type { Course, CourseType, StudyDocument } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

function weightFor(course: Course): string {
  const base = course.units * (course.type === "Compulsory" ? 1.35 : course.type === "Required" ? 1.1 : 0.8);
  return `${Math.round(base * 10) / 10} weight`;
}

function folderIdFrom(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/folders\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return idMatch ? idMatch[1] : trimmed;
}

export function CourseManager({ compact = false }: { compact?: boolean }) {
  const profile = useLiveQuery(() => db.profile.get("me"), []);
  const documents = useLiveQuery(() => db.documents.toArray(), []);
  const online = useOnline();
  const [editing, setEditing] = useState<Course | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<Course | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [driveInput, setDriveInput] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const uploadRef = useRef<HTMLInputElement>(null);

  const courses = useMemo(
    () => (profile?.courses ?? []).map((course) => normalizeCourse(course)),
    [profile?.courses],
  );
  const readyDocuments = useMemo(
    () =>
      (documents ?? [])
        .filter((document) => document.status === "ready" && (!document.temporary || document.courseId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [documents],
  );

  useEffect(() => {
    if (!open || !editing) return;
    setSelectedDocs(editing.documentIds ?? []);
    setDriveInput(editing.driveFolderUrl ?? editing.driveFolderId ?? "");
  }, [open, editing?.id]);

  const openNew = () => {
    setEditing(blankCourse(courses.length));
    setOpen(true);
  };

  const openEdit = (course: Course) => {
    setEditing(normalizeCourse(course));
    setOpen(true);
  };

  const update = <K extends keyof Course>(key: K, value: Course[K]) => {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  };

  const persistCourse = async (course: Course, documentIds = selectedDocs): Promise<Course> => {
    const next = await saveCourse({ ...course, documentIds });
    if (documentIds.length > 0) {
      await assignDocumentsToCourse(next.id, documentIds);
    }
    const stale = (documents ?? []).filter(
      (document) => document.courseId === next.id && !documentIds.includes(document.id),
    );
    for (const document of stale) {
      await db.documents.update(document.id, { courseId: undefined });
    }
    setEditing(next);
    return next;
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.code.trim() && !editing.title.trim()) {
      toast("Add a course code or title first.");
      return;
    }
    setSaving(true);
    try {
      const folder = folderIdFrom(driveInput);
      const next = normalizeCourse({
        ...editing,
        driveFolderId: folder,
        driveFolderUrl: folder
          ? `https://drive.google.com/drive/folders/${folder}`
          : undefined,
        driveFolderName: editing.driveFolderName ?? (folder ? "Linked Drive folder" : undefined),
        updatedAt: new Date().toISOString(),
      });
      await persistCourse(next);
      toast("Course saved", {
        description: `${courseLabel(next)} is now part of your plan.`,
      });
      setOpen(false);
    } catch (error) {
      toast("Could not save this course", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setSaving(false);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !editing) return;
    setUploading(true);
    try {
      const base = normalizeCourse({
        ...editing,
        code: editing.code.trim() || "COURSE",
        title: editing.title.trim() || "Untitled course",
      });
      let saved = await saveCourse({ ...base, documentIds: selectedDocs });
      const accepted: string[] = [];
      for (const file of Array.from(files)) {
        try {
          const document = await importFile(file, {
            courseId: saved.id,
            folder: `${base.code} materials`,
            sourceKind: "upload",
          });
          accepted.push(document.id);
        } catch (error) {
          toast.error(`Could not read ${file.name}`, {
            description: error instanceof Error ? error.message : "Try a smaller file or a link.",
          });
        }
      }
      if (accepted.length > 0) {
        const nextIds = Array.from(new Set([...selectedDocs, ...accepted]));
        setSelectedDocs(nextIds);
        saved = await saveCourse({ ...saved, documentIds: nextIds });
        setEditing(saved);
        toast(`${accepted.length} file${accepted.length === 1 ? "" : "s"} added to ${base.code}`);
      }
    } finally {
      setUploading(false);
      if (uploadRef.current) uploadRef.current.value = "";
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await deleteCourse(deleting.id);
    toast("Course removed", { description: "Its timetable slots and temporary context were cleared." });
    setDeleting(null);
  };

  return (
    <>
      <Card id="courses">
        <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-[19px]">
              <BookOpen className="size-4 text-primary" />
              Courses & materials
            </CardTitle>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Course type and units decide how much reading time the agent reserves.
            </p>
          </div>
          <Button size="sm" onClick={openNew}>
            <Plus className="size-3.5" />
            Add course
          </Button>
        </CardHeader>
        <CardContent className={compact ? "space-y-2" : "space-y-2.5"}>
          {courses.length === 0 ? (
            <p className="rounded-2xl bg-muted/40 p-3.5 text-[11.5px] leading-relaxed text-muted-foreground">
              No courses yet. Add one with its type, credit units, and primary materials so
              StrideApp can build a realistic weekly reading plan.
            </p>
          ) : (
            courses.map((course) => {
              const docs = readyDocuments.filter(
                (document) =>
                  course.documentIds.includes(document.id) || document.courseId === course.id,
              );
              return (
                <div
                  key={course.id}
                  className="rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-primary/25"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-[14px] font-medium text-primary">
                          {course.code || "No code"}
                        </span>
                        <Badge variant={course.type === "Compulsory" ? "coral" : course.type === "Required" ? "butter" : "mint"}>
                          {course.type}
                        </Badge>
                        <Badge variant="outline">{course.units} unit{course.units === 1 ? "" : "s"}</Badge>
                        <span className="text-[10px] text-muted-foreground">{weightFor(course)}</span>
                      </div>
                      <p className="mt-1 truncate text-[12.5px]">{course.title || "Untitled course"}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="iconSm" variant="ghost" onClick={() => openEdit(course)} aria-label={`Edit ${course.code || course.title}`}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button size="iconSm" variant="ghost" onClick={() => setDeleting(course)} aria-label={`Delete ${course.code || course.title}`}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <FolderOpen className="size-3" />
                      {docs.length} material{docs.length === 1 ? "" : "s"}
                    </span>
                    {course.driveFolderId && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Cloud className="size-3" />
                        Drive folder linked
                      </span>
                    )}
                    {docs.slice(0, 2).map((document) => (
                      <span key={document.id} className="max-w-[180px] truncate rounded-full bg-muted/60 px-2 py-0.5">
                        {document.name}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing && courses.some((course) => course.id === editing.id) ? "Edit course" : "Add a course"}</DialogTitle>
            <DialogDescription>
              Type, units, and primary materials help the agent prioritise the right reading blocks.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-[0.8fr_1.2fr]">
                <label className="space-y-1.5 text-[11.5px] font-medium">
                  Course code
                  <Input
                    value={editing.code}
                    onChange={(event) => update("code", event.target.value)}
                    placeholder="CSC425"
                    maxLength={24}
                  />
                </label>
                <label className="space-y-1.5 text-[11.5px] font-medium">
                  Course title
                  <Input
                    value={editing.title}
                    onChange={(event) => update("title", event.target.value)}
                    placeholder="Operating Systems"
                    maxLength={100}
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-[11.5px] font-medium">
                  Course type
                  <select
                    value={editing.type}
                    onChange={(event) => update("type", event.target.value as CourseType)}
                    className="flex h-11 w-full rounded-2xl border border-input bg-card px-3.5 text-[13px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {COURSE_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5 text-[11.5px] font-medium">
                  Credit units
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={editing.units}
                    onChange={(event) => update("units", Math.max(1, Math.min(12, Number(event.target.value) || 1)))}
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-[13px] font-medium">Primary materials</p>
                    <p className="text-[10.5px] text-muted-foreground">Upload files, or assign documents already in your library.</p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => uploadRef.current?.click()} disabled={uploading}>
                    {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                    {uploading ? "Indexing…" : "Upload files"}
                  </Button>
                  <input
                    ref={uploadRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.markdown,.csv,.json,.html,.htm"
                    className="hidden"
                    onChange={(event) => void uploadFiles(event.target.files)}
                  />
                </div>
                <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
                  {readyDocuments.length === 0 ? (
                    <p className="rounded-xl bg-muted/40 px-3 py-2 text-[10.5px] text-muted-foreground">
                      No indexed documents yet. Upload one, or import a Drive folder from the Library.
                    </p>
                  ) : (
                    readyDocuments.map((document) => {
                      const checked = selectedDocs.includes(document.id);
                      const ownedByAnother =
                        document.courseId && document.courseId !== editing.id && !document.temporary;
                      return (
                        <label
                          key={document.id}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px]",
                            checked ? "border-primary/40 bg-primary-soft/40" : "border-border hover:bg-muted/40",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedDocs((current) =>
                                current.includes(document.id)
                                  ? current.filter((id) => id !== document.id)
                                  : [...current, document.id],
                              )
                            }
                            className="accent-[var(--primary)]"
                          />
                          <span className="min-w-0 flex-1 truncate">{document.name}</span>
                          {ownedByAnother && <span className="text-[9px] text-muted-foreground">move</span>}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border p-3.5">
                <p className="flex items-center gap-2 font-display text-[13px] font-medium">
                  <Cloud className="size-4 text-primary" />
                  Linked Google Drive folder
                </p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                  Paste the folder link. Importing still goes through Google OAuth, so the link alone does not grant access.
                </p>
                <div className="mt-2 flex gap-2">
                  <Input
                    value={driveInput}
                    onChange={(event) => setDriveInput(event.target.value)}
                    placeholder="https://drive.google.com/drive/folders/…"
                  />
                  {editing.driveFolderId && (
                    <Button asChild type="button" variant="outline" className="shrink-0">
                      <a href={`/library/?drive=open`} target="_self">
                        <ExternalLink className="size-3.5" />
                        Import
                      </a>
                    </Button>
                  )}
                </div>
                {driveInput.trim() && folderIdFrom(driveInput) && (
                  <p className="mt-1.5 flex items-center gap-1 text-[10px] text-success">
                    <Check className="size-3" />
                    Folder ID {folderIdFrom(driveInput)}
                  </p>
                )}
              </div>

              {!online && (
                <p className="rounded-xl bg-butter px-3 py-2 text-[10.5px] text-[#6b5312]">
                  You are offline. Courses and existing material still work; new Drive indexing and OCR wait for a connection.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={() => void save()} disabled={saving || uploading}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Save course
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(next) => !next && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {deleting?.code || deleting?.title || "this course"}?</DialogTitle>
            <DialogDescription>
              This clears its timetable slots, reading sessions, and temporary context. Indexed library documents stay in your library.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Keep course</Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => void confirmDelete()}>
              <Trash2 className="size-4" />
              Remove course
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
