
import { Link } from "@/lib/router";
import { ArrowRight, RefreshCw, WifiOff } from "@/components/icons";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto mt-8 grid size-16 place-items-center rounded-3xl bg-primary-soft text-primary">
          <WifiOff className="size-7" />
        </span>
        <h1 className="mt-5 text-[34px] leading-tight">You are offline.</h1>
        <p className="reading mx-auto mt-3 text-[13.5px] leading-relaxed text-muted-foreground">
          The page you asked for has not been cached yet. Your saved library, quizzes, answers, and
          progress are still on this device and work without a connection.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" />
            Try again
          </Button>
          <Link href="/today/">
            <Button variant="outline">
              Open saved app
              <ArrowRight className="size-4" />
            </Button>
          </Link>
        </div>
        <p className="mt-6 text-[11px] text-muted-foreground">
          New Drive documents will index when you reconnect.
        </p>
      </div>
    </main>
  );
}
