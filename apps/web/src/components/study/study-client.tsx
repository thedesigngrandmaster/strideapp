
import { useState } from "react";
import { Link } from "@/lib/router";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Compass,
  ListChecks,
  Loader2,
  RefreshCw,
  SkipForward,
  Sparkles,
  Target,
  TrendingUp,
} from "@/components/icons";
import { EmptyState } from "@/components/common/empty-state";
import { MasteryBar } from "@/components/common/mastery-bar";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { completePathStep, regeneratePath, skipPathStep } from "@/lib/db/repositories";
import { useStudyData } from "@/lib/hooks/use-data";
import type { PathStep } from "@/lib/types";
import { cn, pluralize } from "@/lib/utils";

const stepMeta = {
  review: { icon: RefreshCw, label: "Review", tint: "bg-lavender text-[#4a3f72]" },
  quiz: { icon: ListChecks, label: "Quiz", tint: "bg-primary-soft text-primary" },
  read: { icon: BookOpen, label: "Read", tint: "bg-butter text-[#8a6a1f]" },
  ask: { icon: Sparkles, label: "Ask", tint: "bg-coral-soft text-destructive" },
};

function stepHref(step: PathStep): string {
  if (step.quizId) return `/quiz/?id=${step.quizId}`;
  if (step.type === "ask") return `/ask/?q=${encodeURIComponent(step.title)}`;
  return "/library/";
}

export function StudyClient() {
  const data = useStudyData();
  const [regenerating, setRegenerating] = useState(false);
  const [busyStep, setBusyStep] = useState<string | null>(null);

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-32 rounded-3xl" />
        <Skeleton className="h-[520px] rounded-3xl" />
      </div>
    );
  }

  const { path, topics } = data;
  const needsSource = topics.length === 0;
  const steps = path?.steps ?? [];
  const done = steps.filter((step) => step.status === "done").length;
  const skipped = steps.filter((step) => step.status === "skipped").length;
  const todo = steps.filter((step) => step.status === "todo");
  const remainingMinutes = todo.reduce((sum, step) => sum + step.estimatedMinutes, 0);
  const progress = steps.length ? Math.round((done / steps.length) * 100) : 0;
  const focusTopics = [...topics].sort((a, b) => a.mastery - b.mastery).slice(0, 4);

  const regenerate = async () => {
    setRegenerating(true);
    try {
      await regeneratePath();
      toast("Plan rebuilt", {
        description: "Your weakest topics and due reviews are at the top.",
      });
    } catch (error) {
      toast("Could not rebuild the plan", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setRegenerating(false);
    }
  };

  const markDone = async (step: PathStep) => {
    setBusyStep(step.id);
    try {
      const result = await completePathStep(step.id);
      if (result) {
        toast(`Step complete · +${result.xpEarned} XP`, {
          description:
            result.streak.usedFreezes > 0
              ? "A streak freeze covered a missed day. Your stride continues."
              : "That is another small step banked.",
        });
      }
    } catch (error) {
      toast("Could not complete that step", {
        description: error instanceof Error ? error.message : "Try again in a moment.",
      });
    } finally {
      setBusyStep(null);
    }
  };

  const skip = async (step: PathStep) => {
    setBusyStep(step.id);
    try {
      await skipPathStep(step.id);
      toast("Step skipped", {
        description: "No guilt. You can regenerate the plan whenever you want.",
      });
    } finally {
      setBusyStep(null);
    }
  };

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Study path"
        title="A plan that bends with you."
        description="Steps are ordered by weak spots, due reviews, and how much time you have. Skip or rebuild whenever life changes."
        action={
          needsSource ? (
            <Button asChild>
              <Link href="/library/">
                <BookOpen className="size-4" />
                Add a source
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => void regenerate()} disabled={regenerating}>
                {regenerating ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                Rebuild plan
              </Button>
              <Button asChild>
                <Link href="/quiz/">
                  <ListChecks className="size-4" />
                  Browse quizzes
                </Link>
              </Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StudyStat label="Steps done" value={`${done}/${steps.length}`} hint={`${progress}% of this plan`} icon={CheckCircle2} />
        <StudyStat label="Still open" value={todo.length} hint={pluralize(skipped, "skipped step")} icon={Circle} />
        <StudyStat label="Time left" value={`${remainingMinutes}m`} hint="Across open steps" icon={Clock} />
        <StudyStat label="Focus topics" value={focusTopics.length} hint="Sorted by mastery" icon={Target} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Card>
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="grid size-9 place-items-center rounded-2xl bg-primary-soft text-primary">
                      <Compass className="size-4" />
                    </span>
                    <div>
                      <p className="font-display text-[15px] font-medium">
                        {path?.title ?? "Your plan is ready to build"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {path?.subtitle ?? "Generate a plan from your current mastery."}
                      </p>
                    </div>
                  </div>
                </div>
                <Badge variant="mint">{progress}% complete</Badge>
              </div>
              <Progress value={progress} className="mt-4 h-2.5" />
              <div className="mt-2 flex items-center justify-between text-[10.5px] text-muted-foreground">
                <span>{done} done · {todo.length} open · {skipped} skipped</span>
                <span>{remainingMinutes} min remaining</span>
              </div>
            </CardContent>
          </Card>

          {!path || steps.length === 0 ? (
            <EmptyState
              icon={Compass}
              title={needsSource ? "Add a source to build a path" : "No study path yet"}
              description={
                needsSource
                  ? "Upload notes, slides, or past questions — or paste a public link — and StrideApp will generate topics, quizzes, and a study path."
                  : "Build a gentle plan from your topics, due reviews, and quiz history."
              }
              action={
                needsSource ? (
                  <Button asChild>
                    <Link href="/library/">
                      <BookOpen className="size-4" />
                      Add a source
                    </Link>
                  </Button>
                ) : (
                  <Button onClick={() => void regenerate()} disabled={regenerating}>
                    {regenerating ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                    Build my plan
                  </Button>
                )
              }
            />
          ) : (
            <div className="relative space-y-3">
              <div className="absolute bottom-6 left-[27px] top-6 hidden w-px bg-border sm:block" />
              {steps.map((step, index) => {
                const meta = stepMeta[step.type];
                const Icon = meta.icon;
                const isDone = step.status === "done";
                const isSkipped = step.status === "skipped";
                const isBusy = busyStep === step.id;
                return (
                  <div
                    key={step.id}
                    className={cn(
                      "relative rounded-3xl border bg-card p-4 transition-colors sm:ml-0 sm:p-5",
                      isDone && "border-border/70 bg-muted/30",
                      isSkipped && "border-dashed border-border bg-muted/20",
                      !isDone && !isSkipped && "border-border hover:border-primary/25",
                    )}
                  >
                    <div className="flex gap-3 sm:gap-4">
                      <div className="relative z-10 hidden shrink-0 sm:block">
                        <span
                          className={cn(
                            "grid size-14 place-items-center rounded-2xl border-4 border-background",
                            isDone ? "bg-success-soft text-success" : isSkipped ? "bg-muted text-muted-foreground" : meta.tint,
                          )}
                        >
                          {isDone ? <Check className="size-5" /> : <Icon className="size-5" />}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("grid size-7 place-items-center rounded-lg sm:hidden", meta.tint)}>
                            <Icon className="size-3.5" />
                          </span>
                          <Badge variant={isDone ? "success" : isSkipped ? "outline" : "mint"}>
                            {isDone ? "Done" : isSkipped ? "Skipped" : meta.label}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">
                            Step {index + 1} · {step.estimatedMinutes} min
                          </span>
                        </div>
                        <h3 className={cn("mt-2 text-[18px] leading-snug", isDone && "text-muted-foreground line-through decoration-border")}>
                          {step.title}
                        </h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{step.description}</p>
                        <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-muted/40 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                          <TrendingUp className="mt-0.5 size-3 shrink-0 text-primary" />
                          {step.reason}
                        </div>

                        {!isDone && !isSkipped && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Button asChild size="sm">
<Link href={stepHref(step)}>
                                {step.type === "quiz" ? <ListChecks className="size-3.5" /> : <ArrowRight className="size-3.5" />}
                                {step.type === "quiz" ? "Start quiz" : step.type === "ask" ? "Ask this" : "Start step"}
                              </Link>
</Button>
                            {step.type !== "quiz" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void markDone(step)}
                                disabled={isBusy}
                              >
                                {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                                Mark done
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void skip(step)}
                              disabled={isBusy}
                              className="text-muted-foreground"
                            >
                              <SkipForward className="size-3.5" />
                              Skip
                            </Button>
                          </div>
                        )}
                        {isSkipped && (
                          <div className="mt-3">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void markDone(step)}
                              disabled={isBusy}
                            >
                              {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                              Mark done anyway
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[17px]">Focus topics</CardTitle>
              <p className="text-[11.5px] text-muted-foreground">Lowest mastery first.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {focusTopics.map((topic) => (
                <MasteryBar
                  key={topic.id}
                  label={topic.name}
                  course={topic.course}
                  value={topic.mastery}
                />
              ))}
              <Button asChild variant="outline" size="sm" className="w-full">
<Link href="/progress/">
                  See all mastery
                  <ChevronRight className="size-3.5" />
                </Link>
</Button>
            </CardContent>
          </Card>

          <Card className="bg-lavender/50">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#4a3f72]">
                <CalendarClock className="size-4" />
                How this plan works
              </div>
              <ul className="mt-3 space-y-2.5">
                {[
                  "Weak topics move to the top.",
                  "Due reviews are folded in, not stacked up.",
                  "Finishing a quiz completes its step automatically.",
                  "Rebuild whenever your week changes.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-[#4a3f72]/80">
                    <Check className="mt-0.5 size-3 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="font-display text-[14px] font-medium">A light week is still a week.</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                One step counts. If you only have five minutes, open the shortest step and stop
                there. The plan will still be here tomorrow.
              </p>
              <Button asChild variant="soft" size="sm" className="mt-3 w-full">
<Link href="/ask/">
                  <Sparkles className="size-3.5" />
                  Ask a quick question
                </Link>
</Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function StudyStat({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof CheckCircle2;
}) {
  return (
    <div className="card-soft flex items-start gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p>
        <p className="mt-0.5 font-display text-[22px] leading-none">{value}</p>
        <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}
