import { Suspense } from "react";
import { QuizClient } from "@/components/quiz/quiz-client";
import { Skeleton } from "@/components/ui/skeleton";


export default function QuizPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-[520px] rounded-3xl" />
        </div>
      }
    >
      <QuizClient />
    </Suspense>
  );
}
