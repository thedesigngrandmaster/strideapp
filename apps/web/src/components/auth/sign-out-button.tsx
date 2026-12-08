import { LogOut } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface SignOutButtonProps {
  compact?: boolean;
  className?: string;
}

export function SignOutButton({ compact = false, className }: SignOutButtonProps) {
  const handleSignOut = async () => {
    await signOut();
    window.location.assign("/login/");
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleSignOut}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-destructive",
          className,
        )}
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="size-[18px]" />
      </button>
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={handleSignOut} className={className}>
      <LogOut className="size-3.5" />
      Sign out
    </Button>
  );
}
