import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { niceTicks, scaleLinear, yDomain } from "./chartScale";

export type AreaPoint = { label: string; value: number };

type Props = {
  points: AreaPoint[];
  // Y values arrive already formatted for display (money, counts); X labels too via formatX.
  formatY: (value: number) => string;
  formatX?: (label: string) => string;
  ariaLabel: string;
  emptyText: string;
  className?: string;
};

const PAD = { top: 8, right: 12, bottom: 24, left: 52 } as const;

function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

// Hand-built SVG area chart on tokens (D3). No animation, so prefers-reduced-motion
// needs no special path. role="img" plus a visually hidden table carry the data.
export function AreaChart({ points, formatY, formatX, ariaLabel, emptyText, className }: Props) {
  const { ref, size } = useMeasure<HTMLDivElement>();
  const values = points.map((p) => p.value);
  const domain = yDomain(values);

  const plotW = Math.max(0, size.width - PAD.left - PAD.right);
  const plotH = Math.max(0, size.height - PAD.top - PAD.bottom);
  const ticks = domain ? niceTicks(domain, 4) : [];
  const y = domain ? scaleLinear(domain, [PAD.top + plotH, PAD.top]) : null;
  const x =
    points.length <= 1
      ? () => PAD.left + plotW / 2
      : scaleLinear({ min: 0, max: points.length - 1 }, [PAD.left, PAD.left + plotW]);

  const coords = points.map((p, i) => ({ px: x(i), py: y ? y(p.value) : 0 }));
  const baselineY = y ? y(Math.min(0, domain?.min ?? 0)) : PAD.top + plotH;
  const linePath =
    coords.length > 0
      ? coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.px.toFixed(2)},${c.py.toFixed(2)}`).join(" ")
      : "";
  const areaPath =
    linePath && coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].px.toFixed(2)},${baselineY.toFixed(2)} L${coords[0].px.toFixed(2)},${baselineY.toFixed(2)} Z`
      : "";

  // Sparse X labels: about five across the plot, never the first and last crowding the edges.
  const labelEvery = Math.max(1, Math.ceil(points.length / 5));
  const xLabels = points
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => i % labelEvery === 0 || i === points.length - 1);

  return (
    <figure className={cn("flex h-full min-h-0 flex-col", className)}>
      <div ref={ref} className="relative h-(--chart-height) w-full">
        {domain && y && size.width > 0 ? (
          <svg
            role="img"
            aria-label={ariaLabel}
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="block h-full w-full overflow-visible"
            preserveAspectRatio="none"
          >
            {ticks.map((tick) => {
              const ty = y(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PAD.left}
                    x2={PAD.left + plotW}
                    y1={ty}
                    y2={ty}
                    className="stroke-chart-grid"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD.left - 8}
                    y={ty + 4}
                    textAnchor="end"
                    className="fill-chart-axis text-xs"
                  >
                    {formatY(tick)}
                  </text>
                </g>
              );
            })}
            {areaPath ? <path d={areaPath} className="fill-chart-series opacity-(--chart-fill-opacity)" /> : null}
            {linePath ? (
              <path
                d={linePath}
                className="fill-none stroke-chart-series"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {coords.map((c, i) => (
              <circle key={i} cx={c.px} cy={c.py} r={2.5} className="fill-chart-series" />
            ))}
            {xLabels.map(({ p, i }) => (
              <text
                key={i}
                x={x(i)}
                y={size.height - 6}
                textAnchor="middle"
                className="fill-chart-axis text-xs"
              >
                {formatX ? formatX(p.label) : p.label}
              </text>
            ))}
          </svg>
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-text-secondary">{emptyText}</p>
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {points.map((p) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td>{formatY(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
