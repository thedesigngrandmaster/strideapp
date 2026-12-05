
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/lib/router";
import { useSearchParams } from "@/lib/router";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  Library,
  Loader2,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "@/components/icons";
import { CitationChip } from "@/components/ask/citation-chip";
import { ConceptMap } from "@/components/ask/concept-map";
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
import { api } from "@/lib/api/client";
import { awardQuestionXp, saveAnswer } from "@/lib/db/repositories";
import { isoNow, relativeTime } from "@/lib/date";
import { useAnswerList } from "@/lib/hooks/use-data";
import { useOnline } from "@/lib/hooks/use-online";
import { answerFromLibrary, suggestedQuestions } from "@/lib/study/local-answer";
import { explainSimply } from "@/lib/study/simplify";
import type { Citation, StudyAnswer } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

export function AskClient() {
  const data = useAnswerList();
  const online = useOnline();
  const searchParams = useSearchParams();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Citation | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const query = searchParams.get("q");
    if (query) {
      setQuestion(query);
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

  const { answers, documents, chunks, profile } = data;
  const chronological = [...answers].reverse();

  const askQuestion = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setBusy(true);
    setQuestion("");

    try {
      let answer = answerFromLibrary(text, chunks, documents);

      if (online && profile?.aiMode === "server" && profile.backendUrl) {
        try {
          const response = await api.ask(profile.backendUrl, { question: text });
          if (response.answer) {
            answer = {
              id: uid("ans"),
              question: text,
              answer: response.answer,
              citations: response.citations ?? [],
              createdAt: isoNow(),
              pinned: false,
              mode: "server",
              confidence: response.confidence ?? "medium",
              sourceCount: response.citations?.length ?? 0,
            };
          }
        } catch {
          toast("Server unavailable — answered from your on-device index.", {
            description: "The answer is still grounded in your cached notes.",
          });
        }
      }

      await saveAnswer(answer);
      if (answer.citations.length > 0) {
        await awardQuestionXp();
      } else {
        toast("No supporting passage found", {
          description: "Try a term from your notes, or index the relevant document first.",
        });
      }
    } catch (error) {
      toast("Could not save that answer", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setBusy(false);
    }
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
            <div className="flex items-end gap-2">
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
                placeholder="Ask from your notes…"
                className="max-h-36 min-h-[52px] resize-none rounded-2xl"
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
            <p className="mt-1.5 px-1 text-[10px] text-muted-foreground">
              Enter to send · Shift+Enter for a new line · Answers never leave your sources.
            </p>
          </div>
        </Card>

        <aside className="space-y-4">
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
        {!refused && <span>{answer.sourceCount} source{answer.sourceCount === 1 ? "" : "s"}</span>}
        <span>·</span>
        <span>{relativeTime(answer.createdAt)}</span>
      </div>
    </div>
  );
}
