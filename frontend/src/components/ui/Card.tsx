import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type Props = {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

// Surface, hairline border, card elevation. Footer sits at the bottom edge so cards in a row end together.
export function Card({ children, footer, className }: Props) {
  return (
    <section className={cn("flex h-full flex-col rounded-lg border border-border bg-surface shadow-card", className)}>
      <div className="flex flex-1 flex-col gap-4 p-6">{children}</div>
      {footer ? <div className="border-t border-border px-6 py-4">{footer}</div> : null}
    </section>
  );
}
