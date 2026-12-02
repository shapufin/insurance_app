import type { ReactNode } from "react";

type Props = {
  id?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

// One lead heading per screen. The display size is set by the token scale, not by weight alone.
export function PageHeader({ id, title, description, actions }: Props) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 id={id} className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">{title}</h1>
        {description ? <p className="max-w-prose text-base text-text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
