import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  Bell,
  CalendarClock,
  Check,
  Clock,
  FileText,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db/database";
import {
  addSessionAttachment,
  endReadingSession,
  getAgentMemory,
  listSessionAttachments,
  makeSessionAttachmentPermanent,
  saveAgentMemory,
  saveTimetable,
  startReadingSession,
} from "@/lib/db/repositories";
import { useTimetableData } from "@/lib/hooks/use-data";
import { isoNow } from "@/lib/date";
import { recognizeImage } from "@/lib/ocr";
import { createTextDocument, importSessionAttachment } from "@/lib/study/import";
import {
  BLOCK_MINUTES,
  WEEK_DAYS,
  formatSlotTime,
  generateTimetable,
  isSlotActive,
  slotsForToday,
  weeklyMinutesLabel,
} from "@/lib/timetable/generate";
import type { ReadingSession, TimetableSlot } from "@/lib/types";
import { cn, pluralize, uid } from "@/lib/utils";

const KIND_LABEL: Record<TimetableSlot["kind"], string> = {
  reading: "Reading",
  review: "Review",
  practice: "Practice",
};

export function TimetablePanel({ compact = false }: { compact?: boolean }) {
  const data = useTimetableData();
  const [generating, setGenerating] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [busySession, setBusySession] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const active = data?.sessions.find((session) => session.status === "active");
  const attachments = useLiveQuery(
    async () => (active ? listSessionAttachments(active.id) : []),
    [active?.id],
    [],
  );

  const todaySlots = useMemo(
    () => (data ? slotsForToday(data.slots) : []),
    [data?.slots],
  );
  const courseById = useMemo(
    () => new Map((data?.courses ?? []).map((course) => [course.id, course])),
    [data?.courses],
  );
  const activeSlot = todaySlots.find((slot) => isSlotActive(slot));
  const nextSlot =
    todaySlots.find((slot) => slot.endMinute > new Date().getHours() * 60 + new Date().getMinutes()) ??
    todaySlots[0];

  if (!data) return null;

  const generate = async () => {
    if (data.courses.length === 0) {
      toast("Add a course first", {
        description: "The agent needs course type and units to decide how much time to reserve.",
      });
      return;
    }
    setGenerating(true);
    try {
      const generated = generateTimetable(data.courses);
      await saveTimetable(generated.plan, generated.slots);
      const memory = await getAgentMemory();
      await saveAgentMemory({ ...memory, lastTimetableAt: isoNow() });
      toast("Your week is planned", {
        description: `${generated.slots.length} ${pluralize(generated.slots.length, "reading block")} across ${generated.plan.studyDays.length} study days.`,
      });
    } catch (error) {
      toast("Could not generate the timetable", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setGenerating(false);
    }
  };

  const start = async (slot: TimetableSlot, courseId: string) => {
    setBusySession(slot.id);
    try {
      await startReadingSession({ courseId, slotId: slot.id });
      toast("Reading block started", {
        description: `${courseById.get(courseId)?.code ?? "Course"} is now the active context for Ask.`,
      });
    } finally {
      setBusySession(null);
    }
  };

  const finish = async (session: ReadingSession) => {
    await endReadingSession(session.id);
    toast("Reading block ended", {
      description: "Temporary attachments stay available until you remove the course.",
    });
  };

  const attach = async (files: FileList | null) => {
    if (!files || files.length === 0 || !active) return;
    setAttaching(true);
    try {
      for (const file of Array.from(files)) {
        if (file.type.startsWith("image/")) {
          const result = await recognizeImage(file);
          const document = await createTextDocument({
            name: `${file.name} (OCR)`,
            text: result.text,
            courseId: active.courseId,
            sessionId: active.id,
            temporary: true,
            sourceKind: "session",
          });
          await addSessionAttachment({
            id: uid("attach"),
            sessionId: active.id,
            courseId: active.courseId,
            documentId: document.id,
            name: document.name,
            kind: "ocr",
            text: result.text,
            temporary: true,
            createdAt: isoNow(),
          });
        } else {
          await importSessionAttachment(file, active);
        }
      }
      toast("Added to this reading block", {
        description: "It is only used for this course while the block is active.",
      });
    } catch (error) {
      toast("Could not attach that file", {
        description: error instanceof Error ? error.message : "Try a smaller document or photo.",
      });
    } finally {
      setAttaching(false);
      if (uploadRef.current) uploadRef.current.value = "";
    }
  };

  const keep = async (attachmentId: string, courseId: string) => {
    await makeSessionAttachmentPermanent(attachmentId, courseId);
    toast("Saved permanently", {
      description: "This source is now part of the course's primary materials.",
    });
  };

  return (
    <Card className={compact ? "bg-primary-soft/15" : undefined}>
      <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-[19px]">
            <CalendarClock className="size-4 text-primary" />
            Reading timetable
          </CardTitle>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            {data.plan
              ? `${weeklyMinutesLabel(data.plan.weeklyMinutes)} · weighted by type and units`
              : "Generate a gentle weekly rhythm from your courses."}
          </p>
        </div>
        <Button size="sm" variant={data.plan ? "outline" : "default"} onClick={() => void generate()} disabled={generating}>
          {generating ? <Loader2 className="size-3.5 animate-spin" /> : data.plan ? <RefreshCw className="size-3.5" /> : <Sparkles className="size-3.5" />}
          {data.plan ? "Rebuild" : "Build week"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.slots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-4 text-center">
            <p className="font-display text-[14px]">No reading blocks yet.</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Compulsory courses and higher units get more time. Every course still gets at least
              one block.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-3">
                <p className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  {activeSlot ? "Happening now" : "Next block"}
                </p>
                {nextSlot ? (
                  <div className="mt-1.5 flex items-start gap-2">
                    <span className="grid size-8 place-items-center rounded-xl bg-coral-soft text-destructive">
                      <Clock className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-[13px] font-medium">
                        {courseById.get(nextSlot.courseId)?.code ?? "Course"} {KIND_LABEL[nextSlot.kind]}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {WEEK_DAYS[nextSlot.day]} · {formatSlotTime(nextSlot)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-muted-foreground">Nothing else today.</p>
                )}
              </div>
              <div className="rounded-2xl border border-border bg-card p-3">
                <p className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Agent nudge
                </p>
                <p className="mt-1.5 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                  <Bell className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  When notifications are on, StrideApp reminds you at the start of each block:
                  “It’s time for CSC425 reading block.”
                </p>
              </div>
            </div>

            {todaySlots.length > 0 && (
              <div>
                <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Today
                </p>
                <div className="space-y-2">
                  {todaySlots.map((slot) => {
                    const course = courseById.get(slot.courseId);
                    const live = isSlotActive(slot);
                    return (
                      <div
                        key={slot.id}
                        className={cn(
                          "flex items-center gap-2.5 rounded-2xl border p-2.5",
                          live ? "border-coral/60 bg-coral-soft/50" : "border-border bg-card",
                        )}
                      >
                        <span className="w-[92px] shrink-0 text-[10.5px] font-medium text-muted-foreground">
                          {formatSlotTime(slot)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-[12.5px] font-medium">
                            {course?.code || course?.title || "Course"}{" "}
                            <span className="text-muted-foreground">· {KIND_LABEL[slot.kind]}</span>
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {course?.title || "Untitled course"}
                          </p>
                        </div>
                        {active?.slotId === slot.id ? (
                          <Badge variant="success" className="gap-1">
                            <Check className="size-3" />
                            Active
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant={live ? "default" : "outline"}
                            onClick={() => void start(slot, slot.courseId)}
                            disabled={busySession === slot.id}
                          >
                            {busySession === slot.id ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
                            Start
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {active && (
              <div className="rounded-2xl border border-primary/20 bg-primary-soft/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-[13px] font-medium">
                      {courseById.get(active.courseId)?.code ?? "Course"} reading block is active
                    </p>
                    <p className="text-[10.5px] text-muted-foreground">
                      Attach past questions, a test, or lecturer notes for this block only.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void finish(active)}>
                    End block
                  </Button>
                </div>
                <div className="mt-3 space-y-2">
                  {(attachments ?? []).length === 0 ? (
                    <p className="rounded-xl bg-card/70 px-3 py-2 text-[10.5px] text-muted-foreground">
                      No extra context attached yet.
                    </p>
                  ) : (
                    (attachments ?? []).map((attachment) => (
                      <div key={attachment.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card/70 px-2.5 py-2">
                        <FileText className="size-3.5 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate text-[11px]">{attachment.name}</span>
                        {attachment.temporary ? (
                          <Button size="sm" variant="ghost" onClick={() => void keep(attachment.id, attachment.courseId)}>
                            <Check className="size-3" />
                            Keep permanently
                          </Button>
                        ) : (
                          <Badge variant="success">Saved</Badge>
                        )}
                      </div>
                    ))
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="soft" onClick={() => uploadRef.current?.click()} disabled={attaching}>
                      {attaching ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                      {attaching ? "Reading…" : "Attach temporary source"}
                    </Button>
                    <input
                      ref={uploadRef}
                      type="file"
                      multiple
                      accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.html,.htm,image/*"
                      className="hidden"
                      onChange={(event) => void attach(event.target.files)}
                    />
                    <Button size="sm" variant="ghost" asChild>
                      <a href={`/ask/?course=${encodeURIComponent(courseById.get(active.courseId)?.code ?? "")}`}>
                        Ask about this block
                        <Sparkles className="size-3.5" />
                      </a>
                    </Button>
                  </div>
                  <p className="text-[9.5px] leading-relaxed text-muted-foreground">
                    Active context is scoped to this course. Save permanently to keep it in the
                    course after the block ends.
                  </p>
                </div>
              </div>
            )}

            <div className="overflow-x-auto pb-1">
              <div className="grid min-w-[620px] grid-cols-7 gap-1.5">
                {WEEK_DAYS.map((day, index) => {
                  const slots = data.slots.filter((slot) => slot.day === index);
                  return (
                    <div key={day} className="rounded-xl bg-muted/35 p-1.5">
                      <p className="px-1 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {day}
                      </p>
                      <div className="space-y-1">
                        {slots.map((slot) => {
                          const course = courseById.get(slot.courseId);
                          return (
                            <div
                              key={slot.id}
                              className="rounded-lg border border-border bg-card px-1.5 py-1 text-[9.5px] leading-tight"
                              title={`${course?.code ?? "Course"} · ${formatSlotTime(slot)}`}
                            >
                              <p className="font-medium">{course?.code || course?.title || "Course"}</p>
                              <p className="text-muted-foreground">{formatSlotTime(slot)}</p>
                            </div>
                          );
                        })}
                        {slots.length === 0 && (
                          <p className="px-1 py-2 text-[9px] text-muted-foreground/60">—</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
