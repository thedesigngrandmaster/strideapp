import * as React from "react";
import type { IconType } from "@/components/icons";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: IconType;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("card-soft flex flex-col items-center px-6 py-12 text-center", className)}>
      <span className="grid size-14 place-items-center rounded-3xl bg-primary-soft text-primary">
        <Icon className="size-6" />
      </span>
      <h2 className="mt-4 text-xl">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
