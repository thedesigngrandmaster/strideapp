import avatarSvg from "@/assets/avatar-owl.svg?raw";
import { useEffect, useState } from "react";
import { cn, initials } from "@/lib/utils";

export const DEFAULT_AVATAR_URL = "/icons/avatar-owl.svg";

function inlineSvg(markup: string): string {
  return markup
    .replace(/^<\?xml[^>]*>\s*/i, "")
    .replace(/<svg\b([^>]*)>/i, (_, attributes: string) => {
      const cleaned = attributes
        .replace(/\swidth="[^"]*"/i, "")
        .replace(/\sheight="[^"]*"/i, "");
      return `<svg${cleaned} class="h-full w-full" aria-hidden="true" focusable="false">`;
    });
}

const AVATAR_MARKUP = inlineSvg(avatarSvg);

interface AvatarProps {
  name: string;
  src?: string;
  className?: string;
}

export function Avatar({ name, src, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const useDefault = !src || src === DEFAULT_AVATAR_URL;
  const showCustomImage = !useDefault && failedSrc !== src;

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
      {showCustomImage ? (
        <img
          src={src}
          alt=""
          width={40}
          height={40}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailedSrc(src ?? null)}
          className="size-full object-cover"
        />
      ) : useDefault ? (
        <span
          className="size-full"
          dangerouslySetInnerHTML={{ __html: AVATAR_MARKUP }}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
