import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type Props = {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  padding?: 5 | 6;
  fill?: boolean;
  header?: { title: ReactNode; description?: ReactNode };
  headingLevel?: 2 | 3 | 4 | 5 | 6;
};

// Surface, hairline border, card elevation. Footer sits at the bottom edge so cards in a row end together.
// Optional header locks the title/description drift: title text-sm semibold, description text-xs secondary.
export function Card({ children, footer, className, padding = 6, fill = true, header, headingLevel = 2 }: Props) {
  const Heading = `h${headingLevel}` as const;
  return (
    <section className={cn("flex flex-col rounded-xl border border-border bg-surface shadow-card", fill && "h-full", className)}>
      <div className={cn("flex flex-1 flex-col gap-4", padding === 5 ? "p-5" : "p-6")}>
        {header ? (
          <div className="flex flex-col gap-1">
            <Heading className="text-sm font-semibold text-text-primary">{header.title}</Heading>
            {header.description ? <p className="text-xs text-text-secondary">{header.description}</p> : null}
          </div>
        ) : null}
        {children}
      </div>
      {footer ? <div className="border-t border-border px-6 py-4">{footer}</div> : null}
    </section>
  );
}
