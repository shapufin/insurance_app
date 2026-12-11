import { cn } from "../../lib/cn";

// Inline trend line for a KPI cell. Decorative: the cell's value carries the data,
// so the SVG is aria-hidden and never focusable.
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length < 2) return null;

  const width = 80;
  const height = 40;
  const pad = 2;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min || 1;
  const points = finite
    .map((value, index) => {
      const x = pad + (index / (finite.length - 1)) * (width - pad * 2);
      const y = height - pad - ((value - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("block h-10 w-20", className)}
    >
      <polyline
        points={points}
        className="fill-none stroke-chart-series"
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
