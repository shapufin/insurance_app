import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type KpiTone = "success" | "warning";

export type KpiItem = {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: KpiTone;
};

const valueTones: Record<KpiTone, string> = {
  success: "text-feedback-success",
  warning: "text-feedback-warning",
};

// Hairline dividers only between real cells: a gap-px container would paint empty
// tracks with the border colour when fewer items than columns render. Per-item
// border classes are computed for each breakpoint's column count (1 / 2 / 4).
function cellBorders(index: number, count: number): string {
  const hasBelow = (cols: number) => index + cols < count;
  const hasRight = (cols: number) => index % cols !== cols - 1 && index + 1 < count;
  const classes = ["border-border"];
  if (hasBelow(1)) classes.push("border-b");
  classes.push(hasBelow(2) ? "sm:border-b" : "sm:border-b-0");
  classes.push(hasBelow(4) ? "lg:border-b" : "lg:border-b-0");
  if (hasRight(2)) classes.push("sm:border-r");
  if (hasRight(4)) classes.push("lg:border-r");
  else if (hasRight(2)) classes.push("lg:border-r-0");
  return classes.join(" ");
}

// One bordered surface, hairline dividers between cells.
// Label text-xs secondary, value text-2xl mono tabular, sub text-xs mono muted.
export function KpiStrip({ items, className }: { items: KpiItem[]; className?: string }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item, index) => (
        <div key={index} className={cn("flex flex-col gap-1 bg-surface p-4", cellBorders(index, items.length))}>
          <span className="text-xs text-text-secondary">{item.label}</span>
          <span
            className={cn(
              "font-mono text-2xl tabular-nums",
              item.tone ? valueTones[item.tone] : "text-text-primary",
            )}
          >
            {item.value}
          </span>
          {item.sub ? <span className="font-mono text-xs text-text-muted">{item.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}
