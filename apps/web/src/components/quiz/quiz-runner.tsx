
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  FileText,
  Flame,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  XCircle,
  Zap,
} from "@/components/icons";
import { CitationChip } from "@/components/ask/citation-chip";
import { MathText } from "@/components/common/math-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { recordQuizAttempt, type AttemptResult } from "@/lib/db/repositories";
import { isoNow, relativeTime } from "@/lib/date";
import { useQuizSession } from "@/lib/hooks/use-data";
import type { AttemptAnswer, Citation, QuizQuestion } from "@/lib/types";
import { cn, pluralize } from "@/lib/utils";

const difficultyLabel = { 1: "Gentle", 2: "Steady", 3: "Stretch" } as const;
const optionLetters = ["A", "B", "C", "D", "E", "F"];

export function QuizRunner({ quizId, onExit }: { quizId: string; onExit: () => void }) {
  const session = useQuizSession(quizId);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [answers, setAnswers] = useState<AttemptAnswer[]>([]);
  const [startedAt, setStartedAt] = useState(() => isoNow());
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [citation, setCitation] = useState<Citation | null>(null);

  useEffect(() => {
    setIndex(0);
    setSelected(null);
    setRevealed(false);
    setAnswers([]);
    setResult(null);
    setStartedAt(isoNow());
  }, [quizId]);

  const questions = useMemo(() => session?.questions ?? [], [session?.questions]);
  const current = questions[index];
  const existingAnswer = current ? answers.find((answer) => answer.questionId === current.id) : undefined;

  if (!session) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-[460px] rounded-3xl" />
      </div>
    );
  }

  const { quiz } = session;

  if (!quiz) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <XCircle className="mx-auto size-8 text-destructive" />
          <h2 className="mt-3 text-xl">That quiz is not in your library.</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            It may have been removed when the source or library was cleared.
          </p>
          <Button className="mt-5" onClick={onExit}>
            Back to quizzes
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (questions.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <ListChecksFallback />
          <h2 className="mt-3 text-xl">No questions in this quiz yet.</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Re-index the source document or ask the library for a quick explanation.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="outline" onClick={onExit}>
              Back to quizzes
            </Button>
            <Button asChild >
<Link href="/ask/">
                <Sparkles className="size-4" />
                Ask instead
              </Link>
</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const reset = () => {
    setIndex(0);
    setSelected(null);
    setRevealed(false);
    setAnswers([]);
    setResult(null);
    setStartedAt(isoNow());
  };

  const reveal = () => {
    if (selected === null || revealed || !current) return;
    setRevealed(true);
    if (!existingAnswer) {
      setAnswers((prev) => [
        ...prev,
        {
          questionId: current.id,
          selectedIndex: selected,
          correct: selected === current.correctIndex,
        },
      ]);
    }
  };

  const finish = async (finalAnswers: AttemptAnswer[]) => {
    setFinishing(true);
    try {
      const attempt = await recordQuizAttempt({
        quiz,
        questions,
        answers: finalAnswers,
        startedAt,
      });
      setResult(attempt);
    } catch (error) {
      toast("Could not save this attempt", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setFinishing(false);
    }
  };

  const next = () => {
    if (!revealed) return;
    if (index < questions.length - 1) {
      const nextQuestion = questions[index + 1];
      const saved = answers.find((answer) => answer.questionId === nextQuestion.id);
      setIndex(index + 1);
      setSelected(saved?.selectedIndex ?? null);
      setRevealed(Boolean(saved));
      return;
    }
    const finalAnswers =
      current && !answers.some((answer) => answer.questionId === current.id)
        ? [
            ...answers,
            {
              questionId: current.id,
              selectedIndex: selected ?? -1,
              correct: selected === current.correctIndex,
            },
          ]
        : answers;
    void finish(finalAnswers);
  };

  if (result) {
    return (
      <QuizResult
        result={result}
        questions={questions}
        onRetry={reset}
        onExit={onExit}
      />
    );
  }

  const progress = Math.round(((index + (revealed ? 1 : 0)) / questions.length) * 100);
  const isCorrect = selected === current.correctIndex;

  return (
    <div className="stagger space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onExit} className="-ml-2">
          <ArrowLeft className="size-4" />
          All quizzes
        </Button>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{quiz.topic}</Badge>
          <Badge variant="butter">{difficultyLabel[quiz.difficulty]}</Badge>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-border bg-muted/30 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[24px] leading-tight sm:text-[28px]">{quiz.title}</h1>
              <p className="mt-1 text-[12px] text-muted-foreground">
                Question {index + 1} of {questions.length} · {quiz.estimatedMinutes} min
              </p>
            </div>
            <Badge variant="mint" className="gap-1.5">
              <Zap className="size-3" />
              +{10 * questions.length + 20} XP possible
            </Badge>
          </div>
          <Progress value={progress} className="mt-4 h-2" />
        </div>

        <CardContent className="p-5 sm:p-7">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-primary-soft font-display text-[12px] font-medium text-primary">
              {index + 1}
            </span>
            <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {current.topic} · {difficultyLabel[current.difficulty]}
            </span>
          </div>
          <h2 className="mt-3 max-w-2xl text-balance text-[22px] leading-snug sm:text-[26px]">
            <MathText text={current.prompt} />
          </h2>

          <div className="mt-5 space-y-2.5">
            {current.options.map((option, optionIndex) => {
              const chosen = selected === optionIndex;
              const correct = revealed && optionIndex === current.correctIndex;
              const wrong = revealed && chosen && optionIndex !== current.correctIndex;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    if (!revealed) setSelected(optionIndex);
                  }}
                  disabled={revealed}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-[13px] leading-relaxed transition-colors",
                    !revealed && chosen && "border-primary bg-primary-soft/60",
                    !revealed && !chosen && "border-border bg-card hover:border-primary/30 hover:bg-primary-soft/20",
                    correct && "border-success/40 bg-success-soft/70",
                    wrong && "border-destructive/30 bg-coral-soft/70",
                    revealed && !correct && !wrong && "border-border bg-card opacity-70",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-medium",
                      !revealed && chosen && "border-primary bg-primary text-primary-foreground",
                      !revealed && !chosen && "border-border bg-muted text-muted-foreground",
                      correct && "border-success bg-success text-white",
                      wrong && "border-destructive bg-destructive text-white",
                      revealed && !correct && !wrong && "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {correct ? <Check className="size-3.5" /> : wrong ? <X className="size-3.5" /> : optionLetters[optionIndex]}
                  </span>
                  <span className={cn("pt-0.5", correct && "font-medium text-success", wrong && "text-destructive")}>
                    <MathText text={option} />
                  </span>
                </button>
              );
            })}
          </div>

          {revealed && (
            <div
              className={cn(
                "mt-5 rounded-2xl border p-4",
                isCorrect ? "border-success/30 bg-success-soft/50" : "border-[#e8c9c1] bg-coral-soft/50",
              )}
            >
              <div className={cn("flex items-center gap-2 text-[13px] font-medium", isCorrect ? "text-success" : "text-destructive")}>
                {isCorrect ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
                {isCorrect ? "That is right." : "Not quite — here is the distinction."}
              </div>
              <MathText
                text={current.explanation}
                className="mt-1.5 block text-[12.5px] leading-relaxed text-muted-foreground"
              />
              {current.citation && (
                <div className="mt-3">
                  <CitationChip
                    citation={current.citation}
                    index={0}
                    onClick={() => setCitation(current.citation ?? null)}
                  />
                </div>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10.5px] text-muted-foreground">
              {revealed
                ? "The explanation stays with this question."
                : "Pick the answer you would defend, not the one that looks familiar."}
            </p>
            {!revealed ? (
              <Button onClick={reveal} disabled={selected === null}>
                Check answer
                <ChevronRight className="size-4" />
              </Button>
            ) : (
              <Button onClick={next} disabled={finishing}>
                {finishing ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving…
                  </>
                ) : index < questions.length - 1 ? (
                  <>
                    Next question
                    <ArrowRight className="size-4" />
                  </>
                ) : (
                  <>
                    See results
                    <Trophy className="size-4" />
                  </>
                )}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(citation)} onOpenChange={(open) => !open && setCitation(null)}>
        <DialogContent>
          {citation && (
            <>
              <DialogHeader>
                <div className="mb-1 flex items-center gap-2">
                  <Badge variant="mint" className="gap-1.5">
                    <FileText className="size-3" />
                    Source
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">p. {citation.page}</span>
                </div>
                <DialogTitle className="text-[22px]">{citation.documentName}</DialogTitle>
                <DialogDescription>{citation.heading ?? "The passage behind this question."}</DialogDescription>
              </DialogHeader>
              <blockquote className="rounded-2xl border border-border bg-muted/50 p-4 text-[13px] leading-relaxed">
                “<MathText text={citation.snippet} />”
              </blockquote>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Close</Button>
                </DialogClose>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QuizResult({
  result,
  questions,
  onRetry,
  onExit,
}: {
  result: AttemptResult;
  questions: QuizQuestion[];
  onRetry: () => void;
  onExit: () => void;
}) {
  const percent = result.attempt.total ? Math.round((result.attempt.score / result.attempt.total) * 100) : 0;
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const leveledUp = result.levelAfter > result.levelBefore;

  return (
    <div className="stagger space-y-5">
      <Card className="overflow-hidden">
        <div className="hero-glow px-5 py-7 text-center sm:px-8 sm:py-9">
          <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-primary text-primary-foreground shadow-lift">
            <Trophy className="size-7" />
          </span>
          <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Quiz complete
          </p>
          <h1 className="mt-1 text-[32px] leading-tight sm:text-[42px]">
            {percent >= 80 ? "Beautifully steady." : percent >= 50 ? "Good progress." : "That is information, not a verdict."}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted-foreground">
            You got {result.attempt.score} of {result.attempt.total} right. The misses are now part of
            your next plan.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge variant="honey" className="gap-1.5">
              <Zap className="size-3" />
              +{result.xpEarned} XP
            </Badge>
            <Badge variant="mint" className="gap-1.5">
              <Flame className="size-3" />
              {result.streak.streak}-day streak
            </Badge>
            <Badge variant="lavender">Level {result.levelAfter}</Badge>
          </div>
          {leveledUp && (
            <div className="mx-auto mt-4 max-w-sm rounded-2xl border border-[#e8d9a8] bg-butter/50 px-4 py-3 text-[12px] text-[#6b5312]">
              <Sparkles className="mr-1.5 inline size-3.5" />
              Level up! You moved from level {result.levelBefore} to {result.levelAfter}.
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <ResultStat label="Score" value={`${percent}%`} hint={`${result.attempt.score}/${result.attempt.total} correct`} />
        <ResultStat label="XP earned" value={`+${result.xpEarned}`} hint={result.bonusXp > 0 ? `Includes +${result.bonusXp} goal bonus` : "Saved to your progress"} />
        <ResultStat label="Topics touched" value={result.topicsUpdated.length} hint={result.topicsUpdated.map((topic) => topic.name).join(", ") || "No topic match"} />
      </div>

      {result.topicsUpdated.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <p className="font-display text-[16px] font-medium">Mastery moved</p>
            <div className="mt-3 space-y-3">
              {result.topicsUpdated.map((topic) => (
                <div key={topic.id} className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 px-3.5 py-2.5">
                  <div>
                    <p className="font-display text-[13px] font-medium">{topic.name}</p>
                    <p className="text-[10px] text-muted-foreground">{topic.course}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-[15px] text-primary">{Math.round(topic.mastery)}%</p>
                    <p className="text-[10px] text-muted-foreground">
                      {topic.attempts} attempts · next {relativeTime(topic.nextReviewAt ?? topic.lastReviewedAt ?? new Date().toISOString())}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5">
          <p className="font-display text-[16px] font-medium">Review the misses</p>
          <div className="mt-3 space-y-3">
            {result.attempt.answers.map((answer, index) => {
              const question = questionMap.get(answer.questionId);
              if (!question) return null;
              return (
                <div
                  key={answer.questionId}
                  className={cn(
                    "rounded-2xl border p-3.5",
                    answer.correct ? "border-success/25 bg-success-soft/40" : "border-[#e8c9c1] bg-coral-soft/40",
                  )}
                >
                  <div className="flex items-start gap-2">
                    {answer.correct ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium">
                        {index + 1}. <MathText text={question.prompt} />
                      </p>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                        {answer.correct ? "Correct: " : "Correct answer: "}
                        <MathText text={question.options[question.correctIndex] ?? ""} />
                      </p>
                      {!answer.correct && (
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-destructive/80">
                          You chose:{" "}
                          <MathText text={question.options[answer.selectedIndex] ?? "No answer"} />
                        </p>
                      )}
                      <MathText
                        text={question.explanation}
                        className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={onRetry}>
          <RotateCcw className="size-4" />
          Try again
        </Button>
        <Button variant="outline" onClick={onExit}>
          All quizzes
        </Button>
        <Button asChild >
<Link href="/study/">
            Back to study path
            <ArrowRight className="size-4" />
          </Link>
</Button>
      </div>
    </div>
  );
}

function ResultStat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="card-soft p-4 text-center">
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-[26px] leading-none">{value}</p>
      <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function ListChecksFallback() {
  return (
    <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-primary-soft text-primary">
      <FileText className="size-6" />
    </span>
  );
}
