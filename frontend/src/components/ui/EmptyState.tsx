import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../lib/cn";

type Props = {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
  compact?: boolean;
  titleId?: string;
  // bare drops the dashed frame so the state can sit inside an existing card (the table chrome).
  bare?: boolean;
};

// Owns its box: centred, icon, one sentence, one action. Never a bare line under a header.
export function EmptyState({ icon: Icon, title, body, action, bare = false, compact = false, titleId }: Props) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 text-center",
        compact ? "min-h-0 px-6 py-0" : "min-h-64 px-6 py-12",
        !bare && "rounded-lg border border-dashed border-border-strong bg-surface",
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-surface-subtle text-text-secondary">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex max-w-md flex-col gap-2">
        <h2 id={titleId} className="font-display text-xl font-semibold text-text-primary">{title}</h2>
        <p className="text-base text-text-secondary">{body}</p>
      </div>
      {action}
    </div>
  );
}
