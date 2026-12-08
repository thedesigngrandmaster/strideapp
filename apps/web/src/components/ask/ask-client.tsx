
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/lib/router";
import { useSearchParams } from "@/lib/router";
import { toast } from "sonner";
import {
  ArrowRight,
  Attachment,
  BookOpen,
  Camera,
  Cards,
  Check,
  FileText,
  Library,
  LinkIcon,
  Loader2,
  Pencil,
  Play,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  WifiOff,
  X,
  Youtube,
} from "@/components/icons";
import { CitationChip } from "@/components/ask/citation-chip";
import { ConceptMap } from "@/components/ask/concept-map";
import { SketchpadDialog } from "@/components/ask/sketchpad-dialog";
import { AddSourceDialog, type SourceMode } from "@/components/library/add-source-dialog";
import { MathText } from "@/components/common/math-text";
import { PageHeader } from "@/components/common/page-header";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { createStudyAgent } from "@/lib/agent";
import { api } from "@/lib/api/client";
import { parseCourseMention } from "@/lib/courses";
import { db } from "@/lib/db/database";
import { assignDocumentsToCourse, awardQuestionXp, saveAnswer } from "@/lib/db/repositories";
import { relativeTime } from "@/lib/date";
import { useAnswerList } from "@/lib/hooks/use-data";
import { useOnline } from "@/lib/hooks/use-online";
import { recognizeImage } from "@/lib/ocr";
import { suggestedQuestions } from "@/lib/study/local-answer";
import { explainSimply } from "@/lib/study/simplify";
import type {
  ChatAttachment,
  Citation,
  Course,
  Flashcard,
  RequestType,
  StudyAnswer,
  StudyDocument,
  VideoRecommendation,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const REQUEST_TYPES: { id: RequestType; label: string; hint: string }[] = [
  { id: "explain", label: "Explain", hint: "A grounded explanation with citations." },
  { id: "summary", label: "Summary", hint: "The strongest points from your material." },
  { id: "flashcards", label: "Flashcards", hint: "Recall cards built from cited passages." },
  { id: "quiz", label: "Quiz", hint: "A short source-backed quiz." },
  { id: "practice", label: "Practice", hint: "More questions for exam preparation." },
];

interface OcrDraft {
  name: string;
  text: string;
  rawText?: string;
  confidence: number;
}

export function AskClient() {
  const data = useAnswerList();
  const online = useOnline();
  const searchParams = useSearchParams();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Citation | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentPermanent, setAttachmentPermanent] = useState(false);
  const [requestType, setRequestType] = useState<RequestType>("explain");
  const [sketchOpen, setSketchOpen] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrDraft, setOcrDraft] = useState<OcrDraft | null>(null);
  const [focusedCourseId, setFocusedCourseId] = useState<string | null>(null);
  const [materialsCourseId, setMaterialsCourseId] = useState("");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>("link");
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const query = searchParams.get("q");
    const course = searchParams.get("course");
    if (query) {
      setQuestion(query);
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
    if (course) {
      setQuestion((current) => (current ? `@${course} ${current}` : `@${course} `));
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [searchParams]);

  const answerCount = data?.answers.length ?? 0;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [answerCount, busy]);

  const readyDocuments = useMemo(
    () => data?.documents.filter((document) => document.status === "ready") ?? [],
    [data?.documents],
  );

  const suggestions = useMemo(
    () => suggestedQuestions(data?.chunks ?? [], readyDocuments, 6),
    [data?.chunks, readyDocuments],
  );

  const courses = data?.courses ?? [];
  const mentioned = parseCourseMention(question, courses);
  const focusedCourse =
    courses.find((course) => course.id === focusedCourseId) ?? mentioned.course;

  useEffect(() => {
    setMaterialsCourseId((current) => {
      if (courses.length === 0) return "";
      if (focusedCourse?.id) return focusedCourse.id;
      if (current && courses.some((course) => course.id === current)) return current;
      return courses[0]?.id ?? "";
    });
  }, [courses, focusedCourse?.id]);

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
          <Skeleton className="h-[560px] rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      </div>
    );
  }

  const { answers, documents, chunks, profile, sessions } = data;
  const chronological = [...answers].reverse();
  const activeSession = sessions.find(
    (session) => !focusedCourse || session.courseId === focusedCourse.id,
  );
  const materialsCourse =
    courses.find((course) => course.id === materialsCourseId) ??
    focusedCourse ??
    courses[0];
  const courseDocuments = materialsCourse
    ? readyDocuments
        .filter(
          (document) =>
            !document.temporary &&
            (document.courseId === materialsCourse.id ||
              materialsCourse.documentIds.includes(document.id)),
        )
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];

  const openSourceDialog = (mode: SourceMode) => {
    if (!materialsCourse) return;
    setSourceMode(mode);
    setSourceOpen(true);
  };

  const askQuestion = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setBusy(true);
    setQuestion("");

    try {
      const agent = await createStudyAgent();
      if (!agent) throw new Error("Your local profile is not ready yet.");
      const result = await agent.ask({
        question: text,
        requestType,
        attachments,
        courseCode: focusedCourse?.code || mentioned.course?.code,
      });
      if (result.answer.citations.length > 0) {
        await awardQuestionXp();
      } else {
        toast("No supporting passage found", {
          description: focusedCourse
            ? `Add ${focusedCourse.code || focusedCourse.title} materials, or attach the relevant page.`
            : "Try a term from your notes, or index the relevant document first.",
        });
      }
      if (result.quiz) {
        toast("Grounded quiz ready", {
          description: `${result.questions?.length ?? 0} questions saved from this material.`,
        });
      }
      if (result.shouldRecommendVideos) {
        void agent
          .recommendVideos({
            question: text,
            courseCode: focusedCourse?.code || mentioned.course?.code,
          })
          .then(async (videos) => {
            if (videos.recommendations.length > 0) {
              await saveAnswer({
                ...result.answer,
                videoRecommendations: videos.recommendations,
              });
            }
          })
          .catch(() => {
            // Videos are optional. A failed recommendation must not affect the answer.
          });
      }
      setAttachments([]);
    } catch (error) {
      toast("Could not answer that question", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setBusy(false);
    }
  };

  const attachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttachmentBusy(true);
    try {
      const agent = await createStudyAgent();
      if (!agent) throw new Error("Your local profile is not ready yet.");
      for (const file of Array.from(files)) {
        if (file.type.startsWith("image/")) {
          setOcrBusy(true);
          const result = await recognizeImage(file);
          setOcrDraft({
            name: file.name,
            text: result.text,
            rawText: result.rawText,
            confidence: result.confidence,
          });
          setOcrBusy(false);
        } else {
          const attachment = await agent.attachFile(file, {
            courseId: focusedCourse?.id,
            permanent: attachmentPermanent && Boolean(focusedCourse),
          });
          setAttachments((current) => [...current, attachment]);
        }
      }
    } catch (error) {
      toast("Could not attach that file", {
        description: error instanceof Error ? error.message : "Try a smaller file or a photo.",
      });
    } finally {
      setAttachmentBusy(false);
      setOcrBusy(false);
      if (uploadRef.current) uploadRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  };

  const readSketch = async (blob: Blob) => {
    setOcrBusy(true);
    try {
      const result = await recognizeImage(blob);
      setOcrDraft({
        name: "Handwritten sketch",
        text: result.text,
        rawText: result.rawText,
        confidence: result.confidence,
      });
      setSketchOpen(false);
    } catch (error) {
      toast("Could not read that sketch", {
        description: error instanceof Error ? error.message : "Try a clearer, darker sketch.",
      });
    } finally {
      setOcrBusy(false);
    }
  };

  const addOcrAsContext = async () => {
    if (!ocrDraft) return;
    setOcrBusy(true);
    try {
      const agent = await createStudyAgent();
      if (!agent) throw new Error("Your local profile is not ready yet.");
      const attachment = await agent.attachText({
        name: ocrDraft.name,
        text: ocrDraft.text,
        courseId: focusedCourse?.id,
        permanent: attachmentPermanent && Boolean(focusedCourse),
      });
      setAttachments((current) => [...current, attachment]);
      setOcrDraft(null);
      toast("OCR text attached", {
        description: "It is now part of this question only.",
      });
    } catch (error) {
      toast("Could not attach the OCR text", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    } finally {
      setOcrBusy(false);
    }
  };

  const useOcrAsQuestion = () => {
    if (!ocrDraft) return;
    setQuestion(ocrDraft.text);
    setOcrDraft(null);
    window.setTimeout(() => inputRef.current?.focus(), 100);
  };

  const focusCourse = (course: Course) => {
    setFocusedCourseId(course.id);
    setQuestion((current) => {
      const parsed = parseCourseMention(current, courses);
      const rest = parsed.mention ? current.replace(parsed.mention, " ").replace(/\s+/g, " ").trim() : current.trim();
      return `@${course.code || course.title}${rest ? ` ${rest}` : " "}`;
    });
    window.setTimeout(() => inputRef.current?.focus(), 100);
  };

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Ask your library"
        title="Answers with a paper trail."
        description="Every response is retrieved from your indexed notes and shows the page it came from. If the library has no support, StrideApp says so."
        action={
          <div className="flex flex-wrap gap-2">
            <Badge variant="mint" className="gap-1.5">
              <ShieldCheck className="size-3" />
              Grounded only
            </Badge>
            <Badge variant={online ? "outline" : "butter"} className="gap-1.5">
              {online ? <Sparkles className="size-3" /> : <WifiOff className="size-3" />}
              {online ? "On-device index" : "Offline mode"}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="flex min-h-[600px] flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-primary">
                <Quote className="size-4" />
              </span>
              <div>
                <p className="font-display text-[14px] font-medium">Grounded conversation</p>
                <p className="text-[10.5px] text-muted-foreground">
                  {chunks.length} passages · {readyDocuments.length} documents
                </p>
              </div>
            </div>
            <Badge variant="outline" className="hidden sm:inline-flex">
              {profile?.aiMode === "server" ? "Server + citations" : "On-device"}
            </Badge>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-5">
            {chronological.length === 0 && !busy && (
              <div className="mx-auto max-w-md py-8 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-lavender text-[#4a3f72]">
                  <Sparkles className="size-6" />
                </span>
                <h2 className="mt-4 text-[22px]">Ask something from your notes.</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                  Start with a concept, a process, or a “why” question. The answer will point to
                  the exact page it used.
                </p>
                <div className="mt-5 space-y-2 text-left">
                  {suggestions.slice(0, 3).map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => void askQuestion(suggestion)}
                      className="flex w-full items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-left text-[12px] text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary-soft/30 hover:text-foreground"
                    >
                      {suggestion}
                      <ArrowRight className="size-3.5 shrink-0" />
                    </button>
                  ))}
                  {suggestions.length === 0 && (
                    <Button asChild className="w-full">
                      <Link href="/library/">
                        <Library className="size-4" />
                        {readyDocuments.length === 0 ? "Add your first source" : "Open library"}
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            )}

            {chronological.map((answer) => (
              <div key={answer.id} className="space-y-2.5">
                <div className="ml-auto max-w-[88%] rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-[13px] leading-relaxed text-primary-foreground sm:max-w-[78%]">
                  <MathText text={answer.question} />
                </div>
                <AnswerBubble answer={answer} onCitation={setSelected} />
              </div>
            ))}

            {busy && (
              <div className="max-w-[92%] rounded-2xl rounded-tl-md bg-muted/60 px-4 py-3">
                <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-primary" />
                  Searching your library…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-border bg-card p-3 sm:p-4">
            {courses.length > 0 && (
              <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setFocusedCourseId(null)}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors",
                    !focusedCourse
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground",
                  )}
                  aria-pressed={!focusedCourse}
                >
                  All sources
                </button>
                {courses.map((course) => (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => focusCourse(course)}
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors",
                      focusedCourse?.id === course.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground",
                    )}
                    aria-pressed={focusedCourse?.id === course.id}
                    title={course.title}
                  >
                    {course.code || course.title}
                  </button>
                ))}
              </div>
            )}

            <div className="mb-2 flex flex-wrap gap-1.5">
              {REQUEST_TYPES.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setRequestType(type.id)}
                  disabled={busy}
                  title={type.hint}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors disabled:opacity-50",
                    requestType === type.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground",
                  )}
                  aria-pressed={requestType === type.id}
                >
                  {type.label}
                </button>
              ))}
            </div>

            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {attachments.map((attachment) => (
                  <span
                    key={attachment.id}
                    className="inline-flex max-w-full items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10.5px] text-muted-foreground"
                  >
                    <FileText className="size-3 shrink-0" />
                    <span className="max-w-[150px] truncate">{attachment.name}</span>
                    <span className="text-[8.5px] uppercase tracking-wide text-primary">
                      {attachment.temporary ? "temp" : "saved"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((current) =>
                          current.filter((item) => item.id !== attachment.id),
                        )
                      }
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-card hover:text-foreground"
                      aria-label={`Remove ${attachment.name}`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <div className="flex shrink-0 items-center gap-0.5 pb-0.5">
                <input
                  ref={uploadRef}
                  type="file"
                  multiple
                  aria-hidden="true"
                  tabIndex={-1}
                  className="sr-only"
                  accept=".pdf,.doc,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.html,.htm,image/*"
                  onChange={(event) => void attachFiles(event.target.files)}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  aria-hidden="true"
                  tabIndex={-1}
                  className="sr-only"
                  onChange={(event) => void attachFiles(event.target.files)}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 rounded-full"
                  onClick={() => uploadRef.current?.click()}
                  disabled={attachmentBusy || ocrBusy}
                  aria-label="Attach a document or image"
                  title="Attach a document or image"
                >
                  {attachmentBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Attachment className="size-4" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 rounded-full"
                  onClick={() => cameraRef.current?.click()}
                  disabled={attachmentBusy || ocrBusy}
                  aria-label="Take a photo of a question"
                  title="Take a photo of a question"
                >
                  {ocrBusy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 rounded-full"
                  onClick={() => setSketchOpen(true)}
                  disabled={attachmentBusy || ocrBusy}
                  aria-label="Sketch a question"
                  title="Sketch a question or diagram"
                >
                  <Pencil className="size-4" />
                </Button>
              </div>

              <Textarea
                ref={inputRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void askQuestion(question);
                  }
                }}
                placeholder={
                  focusedCourse
                    ? `Ask ${focusedCourse.code || focusedCourse.title} from your notes…`
                    : "Ask from your notes…"
                }
                className="max-h-36 min-h-[56px] resize-none rounded-2xl"
                aria-label="Ask a question from your library"
              />
              <Button
                size="icon"
                className="mb-0.5 shrink-0"
                onClick={() => void askQuestion(question)}
                disabled={busy || question.trim().length === 0}
                aria-label="Send question"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttachmentPermanent((current) => !current)}
                  disabled={!focusedCourse}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                    attachmentPermanent && focusedCourse
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border text-muted-foreground",
                  )}
                  aria-pressed={attachmentPermanent && Boolean(focusedCourse)}
                  title={
                    focusedCourse
                      ? "Keep new attachments with this course instead of this question only"
                      : "Choose a course first to save attachments permanently"
                  }
                >
                  <Check className="size-3" />
                  {attachmentPermanent && focusedCourse ? "Keeping with course" : "Keep with course"}
                </button>
                {focusedCourse && (
                  <span className="text-[9.5px] text-muted-foreground">
                    @{focusedCourse.code || focusedCourse.title}
                  </span>
                )}
                {activeSession && (
                  <span className="text-[9.5px] text-muted-foreground">reading block</span>
                )}
              </div>
              <p className="text-[9.5px] text-muted-foreground">
                {attachmentBusy || ocrBusy
                  ? "Reading your attachment…"
                  : "Enter to send · Shift+Enter for a new line"}
              </p>
            </div>
          </div>
        </Card>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[17px]">
                <BookOpen className="size-4 text-primary" />
                Course materials
              </CardTitle>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Add a public Drive link or file, or choose which documents belong to a course.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {courses.length === 0 ? (
                <>
                  <p className="rounded-2xl bg-muted/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
                    Add a course first, then you can attach Drive links and files from here.
                  </p>
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link href="/settings/#courses">
                      <BookOpen className="size-3.5" />
                      Add a course
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      Course
                    </span>
                    <select
                      value={materialsCourse?.id ?? ""}
                      onChange={(event) => setMaterialsCourseId(event.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-[12px] text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                    >
                      {courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.code ? `${course.code} · ${course.title}` : course.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={() => openSourceDialog("link")}>
                      <LinkIcon className="size-3.5" />
                      Drive link
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openSourceDialog("file")}
                    >
                      <Upload className="size-3.5" />
                      Upload file
                    </Button>
                  </div>

                  <div className="rounded-2xl bg-muted/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        {courseDocuments.length} document
                        {courseDocuments.length === 1 ? "" : "s"}
                      </p>
                      <button
                        type="button"
                        onClick={() => setDocumentsOpen(true)}
                        className="text-[10.5px] font-medium text-primary hover:underline"
                      >
                        Update documents
                      </button>
                    </div>
                    {courseDocuments.length > 0 ? (
                      <ul className="mt-2 space-y-1.5">
                        {courseDocuments.slice(0, 4).map((document) => (
                          <li
                            key={document.id}
                            className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground"
                          >
                            <FileText className="size-3 shrink-0" />
                            <span className="truncate">{document.name}</span>
                          </li>
                        ))}
                        {courseDocuments.length > 4 && (
                          <li className="text-[10px] text-muted-foreground">
                            +{courseDocuments.length - 4} more
                          </li>
                        )}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
                        No documents yet. Add a Drive link or upload a file to get started.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-muted-foreground">Indexed on this device</span>
                    <Link
                      href="/library/"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Open library
                      <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[17px]">
                <Library className="size-4 text-primary" />
                On-device index
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-muted/50 p-3">
                  <p className="font-display text-xl">{readyDocuments.length}</p>
                  <p className="text-[10px] text-muted-foreground">documents</p>
                </div>
                <div className="rounded-2xl bg-muted/50 p-3">
                  <p className="font-display text-xl">{chunks.length}</p>
                  <p className="text-[10px] text-muted-foreground">passages</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-success-soft/70 px-3 py-2 text-[11px] text-success">
                <Check className="size-3.5" />
                Available offline
              </div>
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/library/">
                  Manage library
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-[17px]">Try asking</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {suggestions.slice(3).map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => void askQuestion(suggestion)}
                  className="block w-full rounded-xl px-2 py-2 text-left text-[11.5px] leading-relaxed text-muted-foreground transition-colors hover:bg-primary-soft/40 hover:text-foreground"
                >
                  {suggestion}
                </button>
              ))}
              {suggestions.length <= 3 && (
                <p className="px-2 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  Add more sources and StrideApp will suggest questions from their headings.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="bg-primary-soft/30">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-primary">
                <ShieldCheck className="size-4" />
                How grounding works
              </div>
              {[
                "Search only your indexed passages",
                "Compose from the strongest matches",
                "Refuse when nothing supports the answer",
              ].map((item) => (
                <div key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                  <Check className="mt-0.5 size-3 shrink-0 text-primary" />
                  {item}
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>

      <SketchpadDialog
        open={sketchOpen}
        onOpenChange={setSketchOpen}
        onExport={readSketch}
        busy={ocrBusy}
      />

      <AddSourceDialog
        open={sourceOpen}
        onOpenChange={setSourceOpen}
        initialMode={sourceMode}
        courses={courses}
        defaultCourseId={materialsCourse?.id}
      />

      <CourseDocumentsDialog
        open={documentsOpen}
        onOpenChange={setDocumentsOpen}
        course={materialsCourse}
        documents={documents}
      />

      <Dialog
        open={Boolean(ocrDraft)}
        onOpenChange={(open) => {
          if (!open) setOcrDraft(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {ocrDraft && (
            <>
              <DialogHeader>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="butter" className="gap-1.5">
                    <Camera className="size-3" />
                    OCR draft
                  </Badge>
                  <Badge variant="outline">
                    {Math.round(ocrDraft.confidence * 100)}% confidence
                  </Badge>
                </div>
                <DialogTitle>Check the transcription before asking.</DialogTitle>
                <DialogDescription>
                  OCR can miss a symbol or a word. Edit the text below, then use it as your
                  question or attach it as context for this answer.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  {ocrDraft.name}
                </p>
                <Textarea
                  value={ocrDraft.text}
                  onChange={(event) =>
                    setOcrDraft((current) =>
                      current ? { ...current, text: event.target.value } : current,
                    )
                  }
                  className="min-h-[220px] resize-y rounded-2xl font-mono text-[12px] leading-relaxed"
                  aria-label="OCR transcription"
                />
                {ocrDraft.rawText && ocrDraft.rawText !== ocrDraft.text && (
                  <details className="rounded-2xl border border-border bg-muted/30 p-3">
                    <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground">
                      Show original OCR text
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-muted-foreground">
                      {ocrDraft.rawText}
                    </pre>
                  </details>
                )}
              </div>

              <DialogFooter className="flex-wrap gap-2">
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button
                  variant="outline"
                  onClick={() => void addOcrAsContext()}
                  disabled={!ocrDraft.text.trim() || ocrBusy}
                >
                  <Attachment className="size-4" />
                  Attach as context
                </Button>
                <Button
                  onClick={useOcrAsQuestion}
                  disabled={!ocrDraft.text.trim() || ocrBusy}
                >
                  <Send className="size-4" />
                  Use as question
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <div className="mb-1 flex items-center gap-2">
                  <Badge variant="mint" className="gap-1.5">
                    <FileText className="size-3" />
                    Source
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">p. {selected.page}</span>
                </div>
                <DialogTitle className="text-[22px]">{selected.documentName}</DialogTitle>
                <DialogDescription>
                  {selected.heading ? `${selected.heading} · ` : ""}The passage used for this answer.
                </DialogDescription>
              </DialogHeader>
              <blockquote className="rounded-2xl border border-border bg-muted/50 p-4 text-[13px] leading-relaxed">
                “<MathText text={selected.snippet} />”
              </blockquote>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Close</Button>
                </DialogClose>
                <Button asChild>
                  <Link href="/library/">
                    <BookOpen className="size-4" />
                    Open library
                  </Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CourseDocumentsDialog({
  open,
  onOpenChange,
  course,
  documents,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course?: Course;
  documents: StudyDocument[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const ready = useMemo(
    () =>
      documents
        .filter((document) => document.status === "ready" && !document.temporary)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [documents],
  );

  useEffect(() => {
    if (!open || !course) return;
    setSelected(
      ready
        .filter(
          (document) =>
            document.courseId === course.id || course.documentIds.includes(document.id),
        )
        .map((document) => document.id),
    );
  }, [open, course?.id, ready]);

  if (!course) return null;
  const label = course.code || course.title;

  const toggle = (documentId: string) => {
    setSelected((current) =>
      current.includes(documentId)
        ? current.filter((item) => item !== documentId)
        : [...current, documentId],
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      await assignDocumentsToCourse(course.id, selected);
      const stale = ready.filter(
        (document) => document.courseId === course.id && !selected.includes(document.id),
      );
      for (const document of stale) {
        await db.documents.update(document.id, { courseId: undefined });
      }
      toast("Course documents updated", {
        description:
          selected.length === 0
            ? `${label} has no linked documents.`
            : `${selected.length} document${selected.length === 1 ? "" : "s"} linked to ${label}.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast("Could not update course documents", {
        description: error instanceof Error ? error.message : "Try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Update course documents</DialogTitle>
          <DialogDescription>
            Choose the indexed documents that belong to {label}. This changes the course
            only; files stay in your library.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto rounded-2xl border border-border p-2">
          {ready.length === 0 ? (
            <p className="p-3 text-[11.5px] leading-relaxed text-muted-foreground">
              No ready documents yet. Add a Drive link or upload a file first.
            </p>
          ) : (
            ready.map((document) => (
              <label
                key={document.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 text-[11.5px] transition-colors hover:bg-muted/50"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(document.id)}
                  onChange={() => toggle(document.id)}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">
                    {document.name}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">
                    {document.pageCount} page{document.pageCount === 1 ? "" : "s"}
                    {document.courseId && document.courseId !== course.id
                      ? " · another course"
                      : ""}
                  </span>
                </span>
              </label>
            ))
          )}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={saving}>
              Cancel
            </Button>
          </DialogClose>
          <Button onClick={() => void save()} disabled={saving || ready.length === 0}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
            {saving ? "Saving…" : "Save documents"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FlashcardDeck({
  cards,
  onCitation,
}: {
  cards: Flashcard[];
  onCitation: (citation: Citation) => void;
}) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = cards[Math.min(index, cards.length - 1)];

  if (!card) return null;
  const citation = card.citation;
  const goTo = (next: number) => {
    setFlipped(false);
    setIndex((next + cards.length) % cards.length);
  };

  return (
    <div className="mt-3 rounded-2xl border border-border bg-card/70 p-3">
      <div className="flex items-center justify-between gap-2 text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        <span className="flex items-center gap-1.5 text-primary">
          <Cards className="size-3" />
          Flashcards
        </span>
        <span>
          {index + 1} / {cards.length}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setFlipped((current) => !current)}
        className="mt-2 w-full rounded-2xl border border-border bg-muted/30 p-3 text-left transition-colors hover:border-primary/30"
      >
        <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-primary">
          {flipped ? "Answer" : "Prompt"}
        </p>
        <MathText
          text={flipped ? card.back : card.front}
          className="mt-1.5 block text-[12.5px] leading-relaxed"
        />
        <p className="mt-2 text-[9.5px] text-muted-foreground">
          {flipped ? "Tap to hide the answer" : "Tap to reveal the answer"}
        </p>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="outline" onClick={() => goTo(index - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" onClick={() => setFlipped((current) => !current)}>
          {flipped ? "Hide" : "Reveal"}
        </Button>
        <Button size="sm" onClick={() => goTo(index + 1)}>
          Next
          <ArrowRight className="size-3.5" />
        </Button>
        {citation && (
          <button
            type="button"
            onClick={() => onCitation(citation)}
            className="ml-auto inline-flex max-w-full items-center gap-1 text-[9.5px] text-muted-foreground hover:text-foreground"
          >
            <FileText className="size-3 shrink-0" />
            <span className="truncate">
              {citation.documentName} · p. {citation.page}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (views >= 1_000) {
    return `${Math.round(views / 1_000)}K`;
  }
  return String(views);
}

function VideoRecommendations({ videos }: { videos: VideoRecommendation[] }) {
  return (
    <div className="mt-3 rounded-2xl border border-border bg-card/70 p-3">
      <div className="flex items-center gap-1.5 text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        <Youtube className="size-3.5 text-coral" />
        Watch if you need another angle
      </div>
      <div className="mt-2 space-y-2">
        {videos.map((video) => (
          <a
            key={video.id}
            href={video.url}
            target="_blank"
            rel="noreferrer"
            className="flex gap-2.5 rounded-xl border border-border bg-card/60 p-2 transition-colors hover:border-primary/30 hover:bg-primary-soft/20"
          >
            {video.thumbnail ? (
              <img
                src={video.thumbnail}
                alt=""
                width={96}
                height={56}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-14 w-24 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <span className="grid h-14 w-24 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Play className="size-5" />
              </span>
            )}
            <span className="min-w-0">
              <span className="line-clamp-2 block text-[11.5px] font-medium leading-snug text-foreground">
                {video.title}
              </span>
              <span className="mt-0.5 block text-[9.5px] text-muted-foreground">
                {video.channel} · {formatViews(video.views)} views ·{" "}
                {Math.round(video.likeRatio * 100)}% likes
              </span>
              <span className="mt-1 line-clamp-2 block text-[9.5px] leading-relaxed text-muted-foreground">
                {video.reason}
              </span>
            </span>
          </a>
        ))}
      </div>
      <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
        These are optional explainers, not sources for the answer above. Citations still come only
        from your library.
      </p>
    </div>
  );
}

function AnswerBubble({
  answer,
  onCitation,
}: {
  answer: StudyAnswer;
  onCitation: (citation: Citation) => void;
}) {
  const refused = answer.citations.length === 0;
  const [simpleOpen, setSimpleOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const simple = useMemo(
    () => explainSimply(answer, answer.citations),
    [answer],
  );

  return (
    <div
      className={cn(
        "max-w-[92%] rounded-2xl rounded-tl-md px-4 py-3 sm:max-w-[86%]",
        refused ? "border border-[#e8c9c1] bg-coral-soft/70" : "bg-muted/60",
      )}
      aria-live="polite"
    >
      <MathText
        text={answer.answer}
        className="block text-[13px] leading-relaxed text-foreground"
      />

      {answer.attachments && answer.attachments.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {answer.attachments.map((attachment) => (
            <span
              key={attachment.id}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card/70 px-2 py-1 text-[9.5px] text-muted-foreground"
            >
              <Attachment className="size-3" />
              <span className="max-w-[160px] truncate">{attachment.name}</span>
              {attachment.temporary && <span className="text-[8px] uppercase text-primary">temp</span>}
            </span>
          ))}
        </div>
      )}

      {answer.flashcards && answer.flashcards.length > 0 && (
        <FlashcardDeck cards={answer.flashcards} onCitation={onCitation} />
      )}

      {answer.quizId && (
        <div className="mt-3">
          <Button asChild size="sm">
            <Link href={`/quiz/?id=${answer.quizId}`}>
              <Play className="size-3.5" />
              Start the grounded quiz
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {answer.videoRecommendations && answer.videoRecommendations.length > 0 && (
        <VideoRecommendations videos={answer.videoRecommendations} />
      )}

      {!refused && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={simpleOpen ? "soft" : "outline"}
            onClick={() => setSimpleOpen((current) => !current)}
          >
            <Sparkles className="size-3.5" />
            {simpleOpen ? "Hide simple version" : "Explain simply"}
          </Button>
          <Button
            size="sm"
            variant={mapOpen ? "soft" : "outline"}
            onClick={() => setMapOpen((current) => !current)}
          >
            <Library className="size-3.5" />
            {mapOpen ? "Hide concept map" : "Concept map"}
          </Button>
        </div>
      )}

      {simpleOpen && !refused && (
        <div className="mt-2.5 rounded-2xl border border-border bg-card/70 p-3">
          <p className="text-[9.5px] font-medium uppercase tracking-[0.12em] text-primary">
            In plain words
          </p>
          <MathText
            text={simple.summary}
            className="mt-1 block text-[12px] leading-relaxed"
          />
          {simple.steps.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {simple.steps.map((step, index) => (
                <li
                  key={`${index}-${step.slice(0, 24)}`}
                  className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground"
                >
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                  <MathText text={step} />
                </li>
              ))}
            </ul>
          )}
          {simple.terms.length > 0 && (
            <div className="mt-2.5 space-y-1.5">
              <p className="text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Terms to remember
              </p>
              <div className="flex flex-wrap gap-1.5">
                {simple.terms.map((term) => (
                  <span
                    key={term.term}
                    className="rounded-full bg-primary-soft px-2 py-1 text-[10.5px] font-medium text-primary"
                    title={term.meaning}
                  >
                    {term.term}
                  </span>
                ))}
              </div>
            </div>
          )}
          <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
            This breakdown is reworded only from the cited passages. It does not add
            outside facts.
          </p>
        </div>
      )}

      {mapOpen && !refused && (
        <div className="mt-2.5">
          <ConceptMap question={answer.question} citations={answer.citations} />
        </div>
      )}

      {answer.citations.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Sources
          </p>
          <div className="flex flex-wrap gap-1.5">
            {answer.citations.map((citation, index) => (
              <CitationChip
                key={`${citation.chunkId}-${index}`}
                citation={citation}
                index={index}
                onClick={() => onCitation(citation)}
              />
            ))}
          </div>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
        <Badge variant={refused ? "coral" : answer.mode === "server" ? "lavender" : "mint"}>
          {refused ? "No supporting passage" : answer.mode === "server" ? "Server answer" : "On-device answer"}
        </Badge>
        {answer.courseCode && <Badge variant="outline">{answer.courseCode}</Badge>}
        {answer.requestType && answer.requestType !== "explain" && (
          <Badge variant="outline">
            {REQUEST_TYPES.find((type) => type.id === answer.requestType)?.label ??
              answer.requestType}
          </Badge>
        )}
        {!refused && <span>{answer.sourceCount} source{answer.sourceCount === 1 ? "" : "s"}</span>}
        <span>·</span>
        <span>{relativeTime(answer.createdAt)}</span>
      </div>
      {answer.agentNote && (
        <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted-foreground">
          {answer.agentNote}
        </p>
      )}
    </div>
  );
}
