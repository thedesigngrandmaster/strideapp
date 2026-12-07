import { useEffect, useState } from "react";
import { cn, initials } from "@/lib/utils";

export const DEFAULT_AVATAR_URL = "/icons/avatar-owl.svg";

interface AvatarProps {
  name: string;
  src?: string;
  className?: string;
}

export function Avatar({ name, src, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const candidate = src || DEFAULT_AVATAR_URL;
  const showImage = failedSrc !== candidate;

  useEffect(() => {
    setFailedSrc(null);
  }, [src]);

  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-display text-sm font-medium text-primary",
        className,
      )}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={candidate}
          alt=""
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailedSrc(candidate)}
          className="size-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
