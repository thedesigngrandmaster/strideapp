import { Suspense } from "react";
import { AskClient } from "@/components/ask/ask-client";
import { Skeleton } from "@/components/ui/skeleton";


export default function AskPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-[560px] rounded-3xl" />
        </div>
      }
    >
      <AskClient />
    </Suspense>
  );
}
