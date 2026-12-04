
import { useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useRouter, useSearchParams } from "@/lib/router";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Library,
  ListChecks,
  Play,
  Search,
  Sparkles,
  Target,
  Trophy,
} from "@/components/icons";
import { MasteryBar } from "@/components/common/mastery-bar";
import { PageHeader } from "@/components/common/page-header";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuizList } from "@/lib/hooks/use-data";
import type { Quiz } from "@/lib/types";
import { cn, pluralize } from "@/lib/utils";

type Filter = "all" | "weak" | "done";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All quizzes" },
  { id: "weak", label: "Weak topics" },
  { id: "done", label: "Completed" },
];

const difficultyLabel = { 1: "Gentle", 2: "Steady", 3: "Stretch" } as const;

const tintClass = {
  mint: "bg-primary-soft text-primary",
  butter: "bg-butter text-[#8a6a1f]",
  lavender: "bg-lavender text-[#4a3f72]",
  coral: "bg-coral-soft text-destructive",
};

export function QuizClient() {
  const data = useQuizList();
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("id");
  const topicFilter = searchParams.get("topic");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLowerCase();
    return data.quizzes
      .filter((quiz) => {
        if (topicFilter && quiz.topic !== topicFilter) return false;
        const topic = data.topics.find((item) => item.name === quiz.topic);
        if (filter === "weak" && (topic?.mastery ?? 0) >= 45) return false;
        if (filter === "done" && !data.attempts.some((attempt) => attempt.quizId === quiz.id)) return false;
        if (!search) return true;
        return (
          quiz.title.toLowerCase().includes(search) ||
          quiz.topic.toLowerCase().includes(search) ||
          quiz.description.toLowerCase().includes(search)
        );
      })
      .sort((a, b) => {
        const aMastery = data.topics.find((topic) => topic.name === a.topic)?.mastery ?? 100;
        const bMastery = data.topics.find((topic) => topic.name === b.topic)?.mastery ?? 100;
        return aMastery - bMastery;
      });
  }, [data, filter, query, topicFilter]);

  if (selectedId) {
    return <QuizRunner quizId={selectedId} onExit={() => router.push("/quiz/")} />;
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-56 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const { quizzes, topics, attempts, questions } = data;
  const noQuizzes = quizzes.length === 0;
  const totalQuestions = questions.length;
  const totalCorrect = attempts.reduce((sum, attempt) => sum + attempt.score, 0);
  const totalAnswered = attempts.reduce((sum, attempt) => sum + attempt.total, 0);
  const accuracy = totalAnswered ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const weakTopics = [...topics].sort((a, b) => a.mastery - b.mastery).filter((topic) => topic.mastery < 45).slice(0, 4);

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Quizzes"
        title="Practice that actually moves the needle."
        description="Short, source-backed checks on the topics that need attention. Every explanation points back to your notes."
        action={
          <Button asChild variant="outline">
            <Link href={noQuizzes ? "/library/" : "/ask/"}>
              {noQuizzes ? <Library className="size-4" /> : <Sparkles className="size-4" />}
              {noQuizzes ? "Add a source" : "Ask instead"}
            </Link>
          </Button>
        }
      />

      {topicFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary-soft/50 px-4 py-3">
          <p className="text-[12px] text-primary">
            Showing quizzes for <span className="font-medium">{topicFilter}</span>.
          </p>
          <Button variant="ghost" size="sm" onClick={() => router.push("/quiz/")}>
            Clear topic
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <QuizStat label="Quizzes" value={quizzes.length} hint={`${totalQuestions} questions`} icon={ListChecks} />
        <QuizStat label="Attempts" value={attempts.length} hint="Saved locally" icon={CheckCircle2} />
        <QuizStat label="Accuracy" value={`${accuracy}%`} hint="Across all attempts" icon={Target} />
        <QuizStat
          label="Weak topics"
          value={weakTopics.length}
          hint={weakTopics.length ? "Start here" : "Nothing urgent"}
          icon={Flame}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search quizzes…"
                    className="pl-10"
                    aria-label="Search quizzes"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FILTERS.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setFilter(item.id)}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 font-display text-[12px] font-medium transition-colors",
                        filter === item.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:bg-secondary",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {filtered.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-primary-soft text-primary">
                  <ListChecks className="size-6" />
                </span>
                <h2 className="mt-4 text-xl">
                  {noQuizzes ? "Your first quiz comes from a source." : "No quizzes match that."}
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                  {noQuizzes
                    ? "Add a PDF, slide deck, or notes, and StrideApp will generate source-backed practice automatically."
                    : "Try a different filter, or ask the library to explain the topic first."}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {!noQuizzes && (
                    <Button variant="outline" onClick={() => { setQuery(""); setFilter("all"); }}>
                      Clear filters
                    </Button>
                  )}
                  <Button asChild>
                    <Link href={noQuizzes ? "/library/" : "/ask/"}>
                      {noQuizzes ? <Library className="size-4" /> : <Sparkles className="size-4" />}
                      {noQuizzes ? "Add a source" : "Ask your library"}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filtered.map((quiz) => {
                const topic = topics.find((item) => item.name === quiz.topic);
                const quizAttempts = attempts.filter((attempt) => attempt.quizId === quiz.id);
                const best = quizAttempts.length ? Math.max(...quizAttempts.map((attempt) => Math.round((attempt.score / attempt.total) * 100))) : null;
                const count = questions.filter((question) => question.quizId === quiz.id).length;
                return (
                  <QuizCard
                    key={quiz.id}
                    quiz={quiz}
                    questionCount={count}
                    mastery={topic?.mastery}
                    attempts={quizAttempts.length}
                    best={best}
                    onStart={() => router.push(`/quiz/?id=${quiz.id}`)}
                  />
                );
              })}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[17px]">Needs a little care</CardTitle>
              <p className="text-[11.5px] text-muted-foreground">Lowest mastery first.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {weakTopics.length === 0 ? (
                <p className="rounded-2xl bg-muted/40 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
                  Nothing is below 45% right now. Try a stretch quiz to keep the edge sharp.
                </p>
              ) : (
                weakTopics.map((topic) => (
                  <div key={topic.id}>
                    <MasteryBar label={topic.name} value={topic.mastery} course={topic.course} showLabel={false} />
                    <button
                      onClick={() => {
                        const match = quizzes.find((quiz) => quiz.topic === topic.name);
                        if (match) router.push(`/quiz/?id=${match.id}`);
                        else router.push(`/quiz/?topic=${encodeURIComponent(topic.name)}`);
                      }}
                      className="mt-1 text-[10px] font-medium text-primary hover:underline"
                    >
                      Practice now
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="bg-primary-soft/30">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-primary">
                <Trophy className="size-4" />
                How scoring works
              </div>
              <ul className="mt-3 space-y-2.5">
                {[
                  "10 XP per correct answer.",
                  "20 XP for finishing, 25 more for a perfect run.",
                  "25 XP when you reach your daily goal.",
                  "Mastery updates from your actual answers.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                    <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium">
                <BookOpen className="size-4 text-primary" />
                Questions come from your sources
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                Each explanation links to the page it came from. If a document is still indexing,
                its quiz will appear when the text is ready.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-3 w-full">
<Link href="/library/">
                  Open library
                  <ArrowRight className="size-3.5" />
                </Link>
</Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function QuizCard({
  quiz,
  questionCount,
  mastery,
  attempts,
  best,
  onStart,
}: {
  quiz: Quiz;
  questionCount: number;
  mastery?: number;
  attempts: number;
  best: number | null;
  onStart: () => void;
}) {
  const accent = mastery === undefined ? "mint" : mastery < 45 ? "coral" : mastery < 75 ? "butter" : "mint";
  return (
    <Card className="group flex flex-col transition-shadow hover:shadow-lift">
      <CardContent className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <span className={cn("grid size-11 place-items-center rounded-2xl", tintClass[accent])}>
            <ListChecks className="size-5" />
          </span>
          <Badge variant={quiz.difficulty === 3 ? "coral" : quiz.difficulty === 2 ? "butter" : "success"}>
            {difficultyLabel[quiz.difficulty]}
          </Badge>
        </div>

        <div className="mt-3">
          <Badge variant="outline">{quiz.topic}</Badge>
          <h3 className="mt-2 line-clamp-2 text-[17px] leading-snug transition-colors group-hover:text-primary">
            {quiz.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
            {quiz.description}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <ListChecks className="size-3" />
            {pluralize(questionCount, "question")}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {quiz.estimatedMinutes} min
          </span>
          {best !== null && (
            <span className="flex items-center gap-1 text-primary">
              <Trophy className="size-3" />
              Best {best}%
            </span>
          )}
        </div>

        {mastery !== undefined && (
          <div className="mt-3">
            <MasteryBar label="Topic mastery" value={mastery} showLabel={false} />
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="text-[10px] text-muted-foreground">
            {attempts === 0 ? "Not tried yet" : `${pluralize(attempts, "attempt")} saved`}
          </span>
          <Button size="sm" onClick={onStart}>
            <Play className="size-3.5" />
            {attempts === 0 ? "Start" : "Practice"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function QuizStat({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof ListChecks;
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
