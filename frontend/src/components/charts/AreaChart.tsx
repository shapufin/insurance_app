import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { niceTicks, scaleLinear, yDomain } from "./chartScale";

export type AreaPoint = { label: string; value: number; secondary?: number };

type Props = {
  points: AreaPoint[];
  // Y values arrive already formatted for display (money, counts); X labels too via formatX.
  formatY: (value: number) => string;
  formatX?: (label: string) => string;
  ariaLabel: string;
  emptyText: string;
  className?: string;
  // Optional second line (approved bound) and a dashed period average, as in the mockup.
  secondaryFormatY?: (value: number) => string;
  referenceValue?: number;
};
const CHART_SPACING = {
  top: "--chart-pad-top",
  right: "--chart-pad-right",
  bottom: "--chart-pad-bottom",
  axisGap: "--chart-axis-gap",
  minXLabelGap: "--chart-min-x-label-gap",
} as const;

function spacingInPixels(element: HTMLElement | null, token: string): number {
  if (!element) return 0;
  const rems = Number.parseFloat(getComputedStyle(element).getPropertyValue(token));
  const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(rems) && Number.isFinite(rootSize) ? rems * rootSize : 0;
}

// Monotone cubic (Fritsch-Carlson) to cubic Bezier, matching the smooth
// `monotone` line the mockup draws without dipping below a zero baseline. A
// single point or an empty list returns an empty path.
function smoothPath(points: { px: number; py: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0].px.toFixed(2)},${points[0].py.toFixed(2)}`;

  const n = points.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const h = points[i + 1].px - points[i].px || 1;
    dx.push(h);
    slope.push((points[i + 1].py - points[i].py) / h);
  }
  const tangent: number[] = new Array(n).fill(0);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangent[i] = 0;
    } else {
      const m = (slope[i - 1] + slope[i]) / 2;
      const limit = 3 * Math.min(Math.abs(slope[i - 1]), Math.abs(slope[i]));
      tangent[i] = Math.abs(m) > limit ? Math.sign(m) * limit : m;
    }
  }

  let path = `M${points[0].px.toFixed(2)},${points[0].py.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i];
    const c1x = points[i].px + h / 3;
    const c1y = points[i].py + (tangent[i] * h) / 3;
    const c2x = points[i + 1].px - h / 3;
    const c2y = points[i + 1].py - (tangent[i + 1] * h) / 3;
    path += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${points[i + 1].px.toFixed(2)},${points[i + 1].py.toFixed(2)}`;
  }
  return path;
}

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
export function AreaChart({ points, formatY, formatX, ariaLabel, emptyText, className, secondaryFormatY, referenceValue }: Props) {
  const { ref, size } = useMeasure<HTMLDivElement>();
  const [leftGutter, setLeftGutter] = useState(0);
  const [xLabelWidth, setXLabelWidth] = useState(0);
  const hasSecondary = points.some((p) => p.secondary !== undefined);
  const values = points.flatMap((p) => (p.secondary === undefined ? [p.value] : [p.value, p.secondary]));
  const domain = yDomain(values);

  const padTop = spacingInPixels(ref.current, CHART_SPACING.top);
  const padRight = spacingInPixels(ref.current, CHART_SPACING.right);
  const padBottom = spacingInPixels(ref.current, CHART_SPACING.bottom);
  const axisGap = spacingInPixels(ref.current, CHART_SPACING.axisGap);
  const minXLabelGap = spacingInPixels(ref.current, CHART_SPACING.minXLabelGap);
  const plotW = Math.max(0, size.width - leftGutter - padRight);
  const plotH = Math.max(0, size.height - padTop - padBottom);
  const ticks = domain ? niceTicks(domain, 4) : [];
  const y = domain ? scaleLinear(domain, [padTop + plotH, padTop]) : null;
  const x =
    points.length <= 1
      ? () => leftGutter + plotW / 2
      : scaleLinear({ min: 0, max: points.length - 1 }, [leftGutter, leftGutter + plotW]);

  const coords = points.map((p, i) => ({ px: x(i), py: y ? y(p.value) : 0 }));
  const baselineY = y ? y(Math.min(0, domain?.min ?? 0)) : padTop + plotH;
  const linePath = smoothPath(coords);
  const areaPath =
    linePath && coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].px.toFixed(2)},${baselineY.toFixed(2)} L${coords[0].px.toFixed(2)},${baselineY.toFixed(2)} Z`
      : "";
  const secondaryPath =
    hasSecondary && y
      ? smoothPath(points.map((p, i) => ({ px: x(i), py: y(p.secondary ?? 0) })))
      : "";

  const formattedXLabels = points.map((point) => (formatX ? formatX(point.label) : point.label));
  const formattedYLabels = ticks.map((tick) => formatY(tick));
  const xMeasureKey = formattedXLabels.join("\u0000");
  const yMeasureKey = formattedYLabels.join("\u0000");
  const minimumXGap = Math.max(minXLabelGap, xLabelWidth + axisGap);
  const endpointXGap = xLabelWidth * 1.5 + axisGap;
  const labelCount = points.length === 0
    ? 0
    : points.length === 1
      ? 1
      : plotW < xLabelWidth * 2 + axisGap
        ? 1
        : Math.min(points.length, Math.max(2, Math.floor(plotW / minimumXGap)));
  const stride = labelCount > 1 ? Math.ceil((points.length - 1) / (labelCount - 1)) : 0;
  const labelIndices: number[] = [];
  if (labelCount === 1) {
    labelIndices.push(points.length === 1 ? 0 : Math.floor((points.length - 1) / 2));
  } else if (labelCount > 1) {
    labelIndices.push(0);
    for (let index = stride; index < points.length - 1; index += stride) {
      labelIndices.push(index);
    }
    labelIndices.push(points.length - 1);
  }
  while (
    labelIndices.length > 2 &&
    x(labelIndices[1]) - x(labelIndices[0]) < endpointXGap
  ) {
    labelIndices.splice(1, 1);
  }
  while (
    labelIndices.length > 2 &&
    x(labelIndices[labelIndices.length - 1]) - x(labelIndices[labelIndices.length - 2]) < endpointXGap
  ) {
    labelIndices.splice(-2, 1);
  }
  const xLabels = labelIndices.map((index) => ({ p: points[index], i: index, text: formattedXLabels[index] }));

  useLayoutEffect(() => {
    const container = ref.current;
    const svg = container?.querySelector("svg");
    if (!container || !svg) return;
    const measure = () => {
      const yLabels = Array.from(svg.querySelectorAll<SVGTextElement>(".chart-y-label"));
      if (yLabels.length > 0) {
        const measured = Math.ceil(
          Math.max(...yLabels.map((node) => node.getBBox().width)) + axisGap,
        );
        setLeftGutter((current) => (Math.abs(current - measured) > 1 ? measured : current));
      }
      const xLabels = Array.from(svg.querySelectorAll<SVGTextElement>(".chart-x-measure"));
      if (xLabels.length > 0) {
        const measured = Math.max(...xLabels.map((node) => node.getBBox().width));
        setXLabelWidth((current) => (Math.abs(current - measured) > 1 ? measured : current));
      }
    };
    let active = true;
    measure();
    const fonts = document.fonts;
    fonts.addEventListener("loadingdone", measure);
    void fonts.ready.then(() => {
      if (active) measure();
    });
    return () => {
      active = false;
      fonts.removeEventListener("loadingdone", measure);
    };
  }, [axisGap, size.width, size.height, xMeasureKey, yMeasureKey]);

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
            {ticks.map((tick, index) => {
              const ty = y(tick);
              return (
                <g key={tick}>
                  <line
                    x1={leftGutter}
                    x2={leftGutter + plotW}
                    y1={ty}
                    y2={ty}
                    className="stroke-chart-grid"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={leftGutter - axisGap}
                    y={ty + 4}
                    textAnchor="end"
                    className="fill-chart-axis text-xs chart-y-label"
                  >
                    {formattedYLabels[index]}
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
            {referenceValue !== undefined && y ? (
              <line
                x1={leftGutter}
                x2={leftGutter + plotW}
                y1={y(referenceValue)}
                y2={y(referenceValue)}
                className="stroke-chart-axis"
                strokeWidth={1}
                strokeDasharray="4 4"
                strokeOpacity={0.5}
              />
            ) : null}
            {secondaryPath ? (
              <path
                d={secondaryPath}
                className="fill-none stroke-chart-approved"
                strokeWidth={1.75}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {coords.map((c, i) => {
              const isLast = i === coords.length - 1;
              // Sparse series keep every dot; dense series show only the latest point.
              if (!(points.length <= 10 || isLast)) return null;
              return (
                <circle
                  key={i}
                  cx={c.px}
                  cy={c.py}
                  r={isLast ? 3.5 : 2.5}
                  className="fill-chart-series stroke-surface"
                  strokeWidth={isLast ? 1.5 : 0}
                />
              );
            })}
            {xLabels.map(({ i, text }, index) => (
              <text
                key={i}
                x={x(i)}
                y={size.height - padBottom / 2}
                textAnchor={xLabels.length === 1 ? "middle" : index === 0 ? "start" : index === xLabels.length - 1 ? "end" : "middle"}
                className="fill-chart-axis text-xs chart-x-label"
              >
                {text}
              </text>
            ))}
            <g aria-hidden="true" className="pointer-events-none" style={{ visibility: "hidden" }}>
              {formattedXLabels.map((label, index) => (
                <text key={index} x={0} y={0} className="fill-chart-axis text-xs chart-x-measure">
                  {label}
                </text>
              ))}
            </g>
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
                {hasSecondary ? <td>{(secondaryFormatY ?? formatY)(p.secondary ?? 0)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
