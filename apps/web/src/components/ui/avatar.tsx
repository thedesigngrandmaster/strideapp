import { cn, initials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  src?: string;
  className?: string;
}

export function Avatar({ name, src, className }: AvatarProps) {
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-display text-sm font-medium text-primary",
        className,
      )}
      aria-hidden="true"
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="size-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
