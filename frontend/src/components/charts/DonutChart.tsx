import { useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";

export type DonutSegment = {
  key: string;
  label: string;
  value: number;
  // Any CSS colour, normally a --chart-* token.
  color: string;
  // Optional status glyph shown before the legend label, matching the mockup.
  icon?: ReactNode;
};

type Props = {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
  className?: string;
};

const RADIUS = 64;
const STROKE = 20;
const SIZE = 168;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Ring plus legend, with hover highlighting the segment and swapping the centre
// readout. The legend carries the numbers for assistive tech; the SVG is a summary.
export function DonutChart({ segments, centerValue, centerLabel, ariaLabel, className }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const active = segments.find((segment) => segment.key === hovered);

  let offset = 0;

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="relative mx-auto size-42">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="block size-full -rotate-90"
        >
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            className="stroke-surface-inset"
            strokeWidth={STROKE}
          />
          {segments.map((segment) => {
            const fraction = total > 0 ? segment.value / total : 0;
            const dash = Math.max(0, fraction * CIRCUMFERENCE - 3);
            const element = (
              <circle
                key={segment.key}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={STROKE}
                strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
                strokeDashoffset={-offset}
                opacity={hovered && hovered !== segment.key ? 0.35 : 1}
                className="cursor-pointer transition-opacity duration-150 motion-reduce:transition-none"
                onMouseEnter={() => setHovered(segment.key)}
                onMouseLeave={() => setHovered(null)}
              />
            );
            offset += fraction * CIRCUMFERENCE;
            return element;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-xl font-bold tabular-nums text-text-primary">
            {active ? active.value : centerValue}
          </span>
          <span className="text-[11px] text-text-muted">{active ? active.label : centerLabel}</span>
        </div>
      </div>
      <ul className="mt-4 flex flex-col gap-1">
        {segments.map((segment) => (
          <li
            key={segment.key}
            onMouseEnter={() => setHovered(segment.key)}
            onMouseLeave={() => setHovered(null)}
            className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs transition-colors hover:bg-surface-subtle motion-reduce:transition-none"
          >
            <span className="inline-flex min-w-0 items-center gap-2" style={{ color: segment.color }}>
              {segment.icon ? (
                <span aria-hidden="true" className="shrink-0">
                  {segment.icon}
                </span>
              ) : (
                <span aria-hidden="true" className="size-2 shrink-0 rounded-xs" style={{ backgroundColor: segment.color }} />
              )}
              <span className="truncate">{segment.label}</span>
            </span>
            <span className="font-mono font-medium tabular-nums text-text-primary">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
