import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type Props = {
  id?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  bordered?: boolean;
};

// One lead heading per screen: 1.5rem title (D7), quiet subtitle, actions right.
// `bordered` keeps the hairline under the header; pass false for chromeless pages.
export function PageHeader({ id, title, description, actions, bordered = true }: Props) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        bordered && "border-b border-border pb-5",
      )}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <h1 id={id} className="font-display text-2xl font-semibold tracking-tight text-text-primary">{title}</h1>
        {description ? <p className="max-w-prose text-sm text-text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
