import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type BarTone = "pending" | "approved" | "rejected" | "series";

export type BarItem = {
  key: string;
  // Caller supplies the visible label (StatusChip) and the formatted value.
  label: ReactNode;
  // Plain-text label for the hidden data table; must be user-facing language.
  srLabel: string;
  value: number;
  display: ReactNode;
  tone: BarTone;
};

type Props = {
  items: BarItem[];
  ariaLabel: string;
  emptyText: string;
  className?: string;
};

const barColors: Record<BarTone, string> = {
  pending: "var(--chart-pending)",
  approved: "var(--chart-approved)",
  rejected: "var(--chart-rejected)",
  series: "var(--chart-series)",
};

// Hand-built horizontal SVG bars on tokens (D3). The visual is a single image
// summary and the sibling table carries the equivalent data for assistive tech.
export function BarChart({ items, ariaLabel, emptyText, className }: Props) {
  const max = Math.max(0, ...items.map((item) => item.value));
  const hasData = items.length > 0 && max > 0;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div role="img" aria-label={ariaLabel}>
        {hasData ? (
          <ul className="flex flex-col gap-3.5">
            {items.map((item) => {
              const pct = max === 0 ? 0 : Math.round((item.value / max) * 100);
              return (
                <li key={item.key} className="grid grid-cols-[minmax(0,var(--chart-label-max-width))_minmax(0,1fr)_auto] items-center gap-3">
                  <span className="min-w-0 truncate">{item.label}</span>
                  <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" className="block h-2.5 w-full overflow-hidden rounded-full">
                    <rect width="100" height="10" className="fill-surface-inset" />
                    <rect width={pct} height="10" fill={barColors[item.tone]} />
                  </svg>
                  <span className="min-w-12 text-end font-mono text-sm tabular-nums text-text-primary">{item.display}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="flex min-h-24 items-center justify-center text-sm text-text-secondary">{emptyText}</p>
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {items.map((item) => (
              <tr key={item.key}>
                <td>{item.srLabel}</td>
                <td>{item.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
