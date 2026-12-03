
import { Link } from "@/lib/router";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  Library,
  ListChecks,
  Lock,
  Snowflake,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "@/components/icons";
import { DailyGoalRing } from "@/components/gamification/daily-goal-ring";
import { XpBar } from "@/components/gamification/xp-bar";
import { MasteryBar } from "@/components/common/mastery-bar";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { dateKey, daysBetweenKeys, formatShort, lastNDays, relativeTime, todayKey, weekdayLetter } from "@/lib/date";
import { dailyXp, levelProgress } from "@/lib/gamification";
import { useProgressData } from "@/lib/hooks/use-data";
import type { Topic } from "@/lib/types";
import { cn, pluralize } from "@/lib/utils";

function reviewLabel(date?: string): string {
  if (!date) return "Not scheduled";
  const days = daysBetweenKeys(todayKey(), dateKey(date));
  if (days <= 0) return "Due now";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export default function ProgressPage() {
  const data = useProgressData();

  if (!data?.profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-24 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const { profile, topics, attempts, xpEvents, documents, answers } = data;
  const level = levelProgress(profile.xp);
  const earnedToday = dailyXp(xpEvents);
  const totalCorrect = attempts.reduce((sum, attempt) => sum + attempt.score, 0);
  const totalQuestions = attempts.reduce((sum, attempt) => sum + attempt.total, 0);
  const accuracy = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const readyDocuments = documents.filter((document) => document.status === "ready");
  const activeDates = new Set([
    ...xpEvents.map((event) => dateKey(event.createdAt)),
    ...attempts.map((attempt) => dateKey(attempt.completedAt)),
  ]);
  const week = lastNDays(7);
  const weekXp = week.map((day) => ({ day, key: dateKey(day), xp: dailyXp(xpEvents, dateKey(day)) }));
  const maxWeekXp = Math.max(60, ...weekXp.map((item) => item.xp));
  const month = lastNDays(28);
  const sortedTopics = [...topics].sort((a, b) => a.mastery - b.mastery);
  const upcoming = [...topics]
    .filter((topic) => topic.nextReviewAt)
    .sort((a, b) => new Date(a.nextReviewAt ?? 0).getTime() - new Date(b.nextReviewAt ?? 0).getTime())
    .slice(0, 3);

  const activity = [
    ...attempts.map((attempt) => ({
      id: attempt.id,
      type: "quiz" as const,
      title: attempt.quizTitle,
      detail: `${attempt.score}/${attempt.total} correct · +${attempt.xpEarned} XP`,
      at: attempt.completedAt,
    })),
    ...answers.map((answer) => ({
      id: answer.id,
      type: "answer" as const,
      title: answer.question,
      detail: `${pluralize(answer.sourceCount, "source")} · ${answer.topic ?? "Grounded answer"}`,
      at: answer.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 6);

  const achievements = [
    {
      id: "first-quiz",
      title: "First check-in",
      description: "Completed a quiz",
      icon: ListChecks,
      unlocked: attempts.length > 0,
    },
    {
      id: "streak-7",
      title: "Seven-day stride",
      description: "Reached a 7-day streak",
      icon: Flame,
      unlocked: profile.longestStreak >= 7,
    },
    {
      id: "xp-1000",
      title: "Four digits",
      description: "Earned 1,000 XP",
      icon: Zap,
      unlocked: profile.xp >= 1000,
    },
    {
      id: "library-3",
      title: "Library builder",
      description: "Indexed three documents",
      icon: Library,
      unlocked: readyDocuments.length >= 3,
    },
    {
      id: "perfect",
      title: "Clean sweep",
      description: "Scored 100% on a quiz",
      icon: Trophy,
      unlocked: attempts.some((attempt) => attempt.total > 0 && attempt.score === attempt.total),
    },
    {
      id: "curious",
      title: "Curious mind",
      description: "Saved three grounded answers",
      icon: Sparkles,
      unlocked: answers.length >= 3,
    },
  ];

  return (
    <div className="stagger space-y-5">
      <PageHeader
        eyebrow="Progress"
        title="Small steps, made visible."
        description="Mastery is a moving average, not a grade. This page shows what is warming up, what needs care, and how steady the habit has been."
        action={
          <>
            <Link href="/quiz/">
              <Button variant="outline">
                <ListChecks className="size-4" />
                Practice a topic
              </Button>
            </Link>
            <Link href="/study/">
              <Button>
                Open study path
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </>
        }
      />

      <section className="hero-glow relative overflow-hidden rounded-[1.75rem] border border-border p-5 shadow-soft sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 size-60 rounded-full bg-primary-soft blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="lavender">Level {level.level}</Badge>
              <Badge variant="honey" className="gap-1.5">
                <Zap className="size-3" />
                {profile.xp} XP
              </Badge>
              <Badge variant="outline" className="gap-1.5">
                <Snowflake className="size-3 text-primary" />
                {profile.freezeCount} freeze{profile.freezeCount === 1 ? "" : "s"}
              </Badge>
            </div>
            <h2 className="mt-3 max-w-lg text-balance text-[28px] leading-[1.08] sm:text-[36px]">
              {profile.longestStreak >= 7
                ? "The habit is becoming yours."
                : "Consistency is built one small session at a time."}
            </h2>
            <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
              {profile.streak > 0
                ? `${profile.streak} days in your current stride, with a best of ${profile.longestStreak}. A missed day is not a failure — it is what the freezes are for.`
                : "No streak yet, and that is fine. The first session is the only one that matters today."}
            </p>
            <div className="mt-5 max-w-md">
              <XpBar xp={profile.xp} />
            </div>
          </div>
          <div className="flex items-center gap-5 rounded-3xl border border-border bg-card/80 p-4 backdrop-blur-sm sm:p-5">
            <DailyGoalRing earned={earnedToday} goal={profile.dailyGoalXp} />
            <div>
              <p className="font-display text-[15px] font-medium">Today&apos;s goal</p>
              <p className="mt-1 max-w-[170px] text-[11.5px] leading-relaxed text-muted-foreground">
                {earnedToday >= profile.dailyGoalXp
                  ? "Met. Anything else is a bonus."
                  : `${profile.dailyGoalXp - earnedToday} XP left. One short quiz is enough.`}
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                <Flame className="size-3.5 text-[#b26a1b]" />
                {profile.streak}-day streak
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total XP" value={profile.xp} hint={`Level ${level.level}`} icon={Zap} tone="butter" />
        <StatCard label="Best streak" value={profile.longestStreak} hint={`${profile.streak} current`} icon={Flame} tone="coral" />
        <StatCard label="Quiz accuracy" value={`${accuracy}%`} hint={`${pluralize(attempts.length, "attempt")} saved`} icon={Target} tone="mint" />
        <StatCard label="Mastery avg" value={`${topics.length ? Math.round(topics.reduce((sum, topic) => sum + topic.mastery, 0) / topics.length) : 0}%`} hint={`${topics.length} topics tracked`} icon={TrendingUp} tone="lavender" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[20px]">This week&apos;s rhythm</CardTitle>
                <p className="mt-1 text-[12px] text-muted-foreground">XP earned per day, including goal bonuses.</p>
              </div>
              <Badge variant="mint">{weekXp.reduce((sum, item) => sum + item.xp, 0)} XP</Badge>
            </CardHeader>
            <CardContent>
              <div className="flex h-36 items-end justify-between gap-2 sm:gap-3">
                {weekXp.map((item) => {
                  const isToday = item.key === todayKey();
                  const height = item.xp === 0 ? 4 : Math.max(10, Math.round((item.xp / maxWeekXp) * 100));
                  return (
                    <div key={item.key} className="flex flex-1 flex-col items-center gap-2">
                      <span className="text-[9px] font-medium text-muted-foreground">{item.xp || ""}</span>
                      <div className="flex h-24 w-full items-end justify-center">
                        <div
                          className={cn(
                            "w-full max-w-10 rounded-t-xl transition-all duration-700",
                            isToday ? "bg-primary" : item.xp > 0 ? "bg-accent" : "bg-muted",
                          )}
                          style={{ height: `${height}%` }}
                          title={`${item.key}: ${item.xp} XP`}
                        />
                      </div>
                      <span className={cn("text-[10px]", isToday ? "font-medium text-primary" : "text-muted-foreground")}>
                        {weekdayLetter(item.day)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-[20px]">Mastery by topic</CardTitle>
                <p className="mt-1 text-[12px] text-muted-foreground">Lowest first, so the next step is obvious.</p>
              </div>
              <Link href="/quiz/">
                <Button variant="ghost" size="sm">
                  Practice
                  <ArrowRight className="size-3.5" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="space-y-5">
              {sortedTopics.map((topic) => (
                <div key={topic.id}>
                  <MasteryBar label={topic.name} course={topic.course} value={topic.mastery} />
                  <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{topic.correct}/{topic.attempts} correct</span>
                    <span>{reviewLabel(topic.nextReviewAt)}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[20px]">Recent activity</CardTitle>
              <p className="text-[12px] text-muted-foreground">Quizzes and grounded questions, newest first.</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {activity.length === 0 ? (
                <p className="rounded-2xl bg-muted/40 p-4 text-[12px] text-muted-foreground">
                  Nothing logged yet. A single quiz or question will start the timeline.
                </p>
              ) : (
                activity.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-2xl border border-border p-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                      {item.type === "quiz" ? <ListChecks className="size-3.5" /> : <Sparkles className="size-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 font-display text-[12.5px] font-medium">{item.title}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">{item.detail}</p>
                    </div>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{relativeTime(item.at)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[18px]">Last 28 days</CardTitle>
              <p className="text-[11.5px] text-muted-foreground">Any study activity counts.</p>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1.5">
                {month.map((day) => {
                  const key = dateKey(day);
                  const active = activeDates.has(key);
                  const isToday = key === todayKey();
                  return (
                    <div
                      key={key}
                      title={`${formatShort(day)}${active ? " · studied" : ""}`}
                      className={cn(
                        "aspect-square rounded-lg border",
                        active ? "border-transparent bg-primary" : "border-border bg-muted/50",
                        isToday && "ring-2 ring-primary/30 ring-offset-1 ring-offset-card",
                      )}
                    />
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>{activeDates.size} active days</span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-primary" /> studied
                  <span className="ml-1 size-2 rounded-sm border border-border bg-muted/50" /> rest
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[18px]">Next reviews</CardTitle>
              <p className="text-[11.5px] text-muted-foreground">Spacing, not cramming.</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {upcoming.map((topic) => (
                <ReviewRow key={topic.id} topic={topic} />
              ))}
              {upcoming.length === 0 && (
                <p className="rounded-2xl bg-muted/40 p-3 text-[11.5px] text-muted-foreground">
                  No reviews scheduled yet. Finish a quiz to set the first interval.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-[18px]">
                <Award className="size-4 text-primary" />
                Milestones
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              {achievements.map((achievement) => {
                const Icon = achievement.unlocked ? achievement.icon : Lock;
                return (
                  <div
                    key={achievement.id}
                    className={cn(
                      "rounded-2xl border p-3",
                      achievement.unlocked ? "border-primary/20 bg-primary-soft/40" : "border-border bg-muted/30",
                    )}
                  >
                    <Icon className={cn("size-4", achievement.unlocked ? "text-primary" : "text-muted-foreground")} />
                    <p className={cn("mt-1.5 font-display text-[11.5px] font-medium", !achievement.unlocked && "text-muted-foreground")}>
                      {achievement.title}
                    </p>
                    <p className="mt-0.5 text-[9.5px] leading-snug text-muted-foreground">{achievement.description}</p>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="bg-butter/30">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#6b5312]">
                <CalendarDays className="size-4" />
                Keep it gentle
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#6b5312]/80">
                A 10-minute session is a real session. The streak is there to support the habit,
                not to become another deadline.
              </p>
              <Link href="/today/">
                <Button variant="outline" size="sm" className="mt-3 w-full">
                  Back to today
                </Button>
              </Link>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ReviewRow({ topic }: { topic: Topic }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted/40 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate font-display text-[12px] font-medium">{topic.name}</p>
        <p className="truncate text-[10px] text-muted-foreground">{topic.course}</p>
      </div>
      <span className="shrink-0 text-[10px] text-primary">{reviewLabel(topic.nextReviewAt)}</span>
    </div>
  );
}
