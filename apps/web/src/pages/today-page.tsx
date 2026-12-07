
import { Link } from "@/lib/router";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Flame,
  Library,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "@/components/icons";
import { PageHeader } from "@/components/common/page-header";
import { TimetablePanel } from "@/components/timetable/timetable-panel";
import { StatCard } from "@/components/common/stat-card";
import { MasteryBar } from "@/components/common/mastery-bar";
import { DailyGoalRing } from "@/components/gamification/daily-goal-ring";
import { StreakStrip } from "@/components/gamification/streak-strip";
import { XpBar } from "@/components/gamification/xp-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardData } from "@/lib/hooks/use-data";
import { dateKey, formatDay, relativeTime, todayKey } from "@/lib/date";
import { greetingFor } from "@/lib/greetings";
import { dailyXp, levelProgress, streakMessage } from "@/lib/gamification";
import { cn, masteryTone, pct, pluralize } from "@/lib/utils";
import type { PathStep } from "@/lib/types";

const stepIcons = {
  review: RefreshCw,
  quiz: ListChecks,
  read: BookOpen,
  ask: Sparkles,
};

function stepHref(step: PathStep): string {
  if (step.type === "quiz" && step.quizId) return `/quiz/?id=${step.quizId}`;
  if (step.type === "ask") return `/ask/?q=${encodeURIComponent(step.title)}`;
  if (step.type === "read") return "/library/";
  return "/quiz/";
}

function toneClass(tone: ReturnType<typeof masteryTone>) {
  return tone === "coral" ? "text-destructive" : tone === "butter" ? "text-[#8a6a1f]" : "text-primary";
}

export default function TodayPage() {
  const data = useDashboardData();

  if (!data?.profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-56 w-full rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-24 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const { profile, documents, answers, path, topics, attempts, xpEvents } = data;
  const earnedToday = dailyXp(xpEvents);
  const level = levelProgress(profile.xp);
  const readyDocuments = documents.filter((document) => document.status === "ready");
  const libraryEmpty = documents.length === 0;
  const totalPages = readyDocuments.reduce((sum, document) => sum + document.pageCount, 0);
  const weakTopics = [...topics].sort((a, b) => a.mastery - b.mastery).slice(0, 3);
  const avgMastery = topics.length
    ? Math.round(topics.reduce((sum, topic) => sum + topic.mastery, 0) / topics.length)
    : 0;
  const totalCorrect = attempts.reduce((sum, attempt) => sum + attempt.score, 0);
  const totalQuestions = attempts.reduce((sum, attempt) => sum + attempt.total, 0);
  const accuracy = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const studiedToday = profile.lastActiveDate === todayKey();
  const activeDates = Array.from(
    new Set([
      ...xpEvents.map((event) => dateKey(event.createdAt)),
      ...attempts.map((attempt) => dateKey(attempt.completedAt)),
    ]),
  );
  const todoSteps = path?.steps.filter((step) => step.status === "todo").slice(0, 3) ?? [];
  const doneSteps = path?.steps.filter((step) => step.status === "done").length ?? 0;
  const totalSteps = path?.steps.length ?? 0;
  const nextStep = todoSteps[0];
  const hello = greetingFor({ studiedToday, streak: profile.streak });

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow={formatDay(new Date())}
        title={
          <>
            {hello.lead}, <span className="text-primary">{profile.name.split(" ")[0]}</span>
            {hello.tail}
          </>
        }
        description={
          libraryEmpty
            ? "Add a textbook, past question, slide deck, or set of notes and StrideApp will build your first practice set."
            : studiedToday
              ? "Today is already counted. Anything else is a bonus, not a debt."
              : "A short session is enough to keep the thread. Your saved work is ready when you are."
        }
        action={
          <>
            <Button asChild variant="outline">
              <Link href="/ask/" prefetch>
                <Sparkles className="size-4" />
                Ask a question
              </Link>
            </Button>
            <Button asChild>
              <Link href={libraryEmpty ? "/library/" : nextStep ? stepHref(nextStep) : "/study/"} prefetch>
                {libraryEmpty ? "Add a source" : studiedToday ? "Keep going" : "Start today"}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </>
        }
      />

      {/* Hero */}
      <section className="hero-glow relative overflow-hidden rounded-[1.75rem] border border-border p-5 shadow-soft sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="mint" className="gap-1.5">
                <ShieldCheck className="size-3" />
                Grounded in your library
              </Badge>
              <Badge variant="outline" className="gap-1.5">
                <Library className="size-3" />
                {pluralize(readyDocuments.length, "document")} ready offline
              </Badge>
            </div>
            <h2 className="mt-3 max-w-xl text-balance text-[28px] leading-[1.08] sm:text-[36px]">
              {libraryEmpty
                ? "Your study space is ready for its first source."
                : nextStep
                  ? nextStep.title
                  : "You are all caught up for today."}
            </h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-muted-foreground">
              {libraryEmpty
                ? "Upload a file under 3 MB, or paste a public link to a larger textbook or PDF. Answers, quizzes, and flashcards will come from that material only."
                : nextStep
                  ? nextStep.description
                  : "Your path is clear. You can still ask a question, review a weak topic, or let today be a light one."}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button asChild>
                <Link href={libraryEmpty ? "/library/" : nextStep ? stepHref(nextStep) : "/study/"}>
                  {libraryEmpty ? <Library className="size-4" /> : <Target className="size-4" />}
                  {libraryEmpty
                    ? "Add your first source"
                    : nextStep
                      ? `Start ${nextStep.estimatedMinutes} min step`
                      : "Open study path"}
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/library/">
                  {libraryEmpty ? "See supported formats" : "Open library"}
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-3.5" />
                {totalSteps ? `${doneSteps}/${totalSteps} steps done` : "New path"}
              </span>
              <span className="flex items-center gap-1.5">
                <Flame className="size-3.5 text-[#b26a1b]" />
                {profile.streak}-day streak
              </span>
              <span className="flex items-center gap-1.5">
                <Snowflake className="size-3.5 text-primary" />
                {profile.freezeCount} freeze{profile.freezeCount === 1 ? "" : "s"} ready
              </span>
            </div>
          </div>
          <div className="flex items-center gap-5 rounded-3xl border border-border bg-card/80 p-4 backdrop-blur-sm sm:p-5">
            <DailyGoalRing earned={earnedToday} goal={profile.dailyGoalXp} />
            <div className="min-w-0">
              <p className="font-display text-[15px] font-medium">
                {earnedToday >= profile.dailyGoalXp ? "Daily goal met" : "Today's gentle goal"}
              </p>
              <p className="mt-1 max-w-[170px] text-[11.5px] leading-relaxed text-muted-foreground">
                {earnedToday >= profile.dailyGoalXp
                  ? "Anything more is a bonus. Rest is part of the plan."
                  : `${profile.dailyGoalXp - earnedToday} XP to go. One quiz usually does it.`}
              </p>
              <div className="mt-3">
                <XpBar xp={profile.xp} compact />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Level" value={level.level} hint={`${profile.xp} XP total`} icon={Zap} tone="butter" />
        <StatCard
          label="Library"
          value={readyDocuments.length}
          hint={`${totalPages} pages indexed`}
          icon={Library}
          tone="mint"
        />
        <StatCard
          label="Average mastery"
          value={pct(avgMastery)}
          hint={`${weakTopics.filter((topic) => topic.mastery < 45).length} topics need review`}
          icon={TrendingUp}
          tone="lavender"
        />
        <StatCard
          label="Quiz accuracy"
          value={`${accuracy}%`}
          hint={`${pluralize(attempts.length, "attempt")} saved`}
          icon={ListChecks}
          tone="coral"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="min-w-0 space-y-5">
          <TimetablePanel />

          {/* Today's plan */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[20px]">Today&apos;s plan</CardTitle>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  Three small steps, ordered by what needs attention.
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
<Link href="/study/">
                  View path
                  <ChevronRight className="size-4" />
                </Link>
</Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {todoSteps.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-5 text-center">
                  <p className="font-display text-[15px]">Nothing urgent today.</p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    Pick a weak topic or ask a question if you want a light review.
                  </p>
                  <Button asChild variant="outline" size="sm">
<Link href="/quiz/" className="mt-3 inline-block">
                      Browse quizzes
                    </Link>
</Button>
                </div>
              ) : (
                todoSteps.map((step) => {
                  const Icon = stepIcons[step.type];
                  return (
                    <div
                      key={step.id}
                      className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary/25 hover:bg-primary-soft/20"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
                        <Icon className="size-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[13.5px] font-medium">{step.title}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {step.estimatedMinutes} min · {step.reason}
                        </p>
                      </div>
                      <Button asChild variant="soft" size="sm">
<Link href={stepHref(step)} className="shrink-0">
                          Start
                        </Link>
</Button>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Recent answers */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[20px]">Recent answers</CardTitle>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  Saved locally, with the page they came from.
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
<Link href="/ask/">
                  Ask again
                  <ArrowRight className="size-4" />
                </Link>
</Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {answers.length === 0 ? (
                <p className="rounded-2xl bg-muted/40 p-4 text-[12px] text-muted-foreground">
                  No saved answers yet. Ask your first question and it will stay here.
                </p>
              ) : (
                answers.slice(0, 3).map((answer) => (
                  <Link
                    key={answer.id}
                    href="/ask/"
                    className="block rounded-2xl border border-border p-3.5 transition-colors hover:border-primary/25 hover:bg-primary-soft/20"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="line-clamp-1 font-display text-[13.5px] font-medium">
                        {answer.question}
                      </p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {relativeTime(answer.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                      {answer.answer}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <Badge variant="mint">{answer.sourceCount} source{answer.sourceCount === 1 ? "" : "s"}</Badge>
                      {answer.topic && <Badge variant="outline">{answer.topic}</Badge>}
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          {/* Streak */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-[18px]">This week</CardTitle>
                <Badge variant="honey" className="gap-1.5">
                  <Flame className="size-3 text-[#b26a1b]" />
                  {profile.streak}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <StreakStrip activeDates={activeDates} />
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                {streakMessage(profile, studiedToday)}
              </p>
              <div className="flex items-center justify-between rounded-2xl bg-accent-soft/70 px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[11px] text-[#6b5312]">
                  <Snowflake className="size-3.5" />
                  Streak freezes
                </span>
                <span className="font-display text-sm">{profile.freezeCount}</span>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full">
<Link href="/progress/">
                  See your progress
                </Link>
</Button>
            </CardContent>
          </Card>

          {/* Weak topics */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[18px]">Needs a little care</CardTitle>
              <p className="text-[12px] text-muted-foreground">Lowest mastery first.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {weakTopics.map((topic) => (
                <div key={topic.id}>
                  <MasteryBar label={topic.name} value={topic.mastery} course={topic.course} showLabel={false} />
                  <div className="mt-1 flex items-center justify-between">
                    <span className={cn("text-[10px]", toneClass(masteryTone(topic.mastery)))}>
                      {topic.mastery < 45 ? "Needs review" : "Getting there"}
                    </span>
                    <Link
                      href={`/quiz/?topic=${encodeURIComponent(topic.name)}`}
                      className="text-[10px] font-medium text-primary hover:underline"
                    >
                      Practice
                    </Link>
                  </div>
                </div>
              ))}
              <Button asChild variant="soft" size="sm" className="w-full">
<Link href="/quiz/">
                  <ListChecks className="size-4" />
                  All quizzes
                </Link>
</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
