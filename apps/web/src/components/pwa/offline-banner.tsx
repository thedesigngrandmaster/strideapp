
import { WifiOff } from "@/components/icons";
import { useOnline } from "@/lib/hooks/use-online";

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;

  return (
    <div
      role="status"
      className="border-b border-[#e8d9a8] bg-butter/80 px-4 py-2 text-center text-[12px] text-[#6b5312]"
    >
      <span className="inline-flex items-center gap-1.5">
        <WifiOff className="size-3.5" />
        Offline — your saved answers, quizzes, path, and progress are still here.
      </span>
    </div>
  );
}
