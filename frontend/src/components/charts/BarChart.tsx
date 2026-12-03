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

const textColors: Record<BarTone, string> = {
  pending: "var(--chart-pending)",
  approved: "var(--chart-approved)",
  rejected: "var(--chart-rejected)",
  series: "var(--chart-series)",
};

// Hand-built horizontal bar list on tokens (D3). Same accessibility contract as
// AreaChart: a role="img" summary wraps ONLY the visible bars (everything inside
// role="img" is presentational, so the data table must live outside it), plus a
// visually hidden table of the points for screen readers and tests.
export function BarChart({ items, ariaLabel, emptyText, className }: Props) {
  const max = Math.max(0, ...items.map((item) => item.value));
  const hasData = items.length > 0 && max > 0;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div role="img" aria-label={ariaLabel}>
        {hasData ? (
          <ul className="flex flex-col gap-3">
            {items.map((item) => {
              const pct = max === 0 ? 0 : Math.round((item.value / max) * 100);
              return (
                <li key={item.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3">
                  <span className="min-w-0 truncate text-sm text-text-secondary">{item.label}</span>
                  <span className="block h-2 overflow-hidden rounded-full bg-surface-inset">
                    <span
                      className="block h-2 rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: barColors[item.tone] }}
                    />
                  </span>
                  <span className="font-mono text-sm tabular-nums" style={{ color: textColors[item.tone] }}>
                    {item.display}
                  </span>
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
