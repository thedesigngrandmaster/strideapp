
import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/hooks/use-auth";

function AuthSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Opening your study space">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <Skeleton className="h-56 w-full rounded-[1.75rem]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-24 rounded-3xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    </div>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.signedIn) {
      router.replace("/login/");
      return;
    }
    if (auth.needsOnboarding) {
      router.replace("/onboarding/");
    }
  }, [auth.loading, auth.signedIn, auth.needsOnboarding, router]);

  if (auth.loading || !auth.authenticated) return <AuthSkeleton />;
  return <>{children}</>;
}
