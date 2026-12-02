import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
};

// Owns its box: centred, icon, one sentence, one action. Never a bare line under a header.
export function EmptyState({ icon: Icon, title, body, action }: Props) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-surface-subtle text-text-secondary">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex max-w-md flex-col gap-2">
        <h2 className="font-display text-xl font-semibold text-text-primary">{title}</h2>
        <p className="text-base text-text-secondary">{body}</p>
      </div>
      {action}
    </div>
  );
}
