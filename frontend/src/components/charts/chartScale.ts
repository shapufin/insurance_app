// Scale helpers for the hand-built SVG charts (D3). Pure math, no DOM.
// Guards: an empty series yields null so the caller can render its empty text;
// a single point or an all-zero series still produces a drawable domain.

export type Domain = { min: number; max: number };

const NICE_STEPS = [1, 2, 2.5, 5, 10] as const;

// Smallest "nice" number (1/2/2.5/5 x 10^n) that is >= value. Falls back to 1
// for non-positive input so a zero-height domain never reaches the scale.
export function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  for (const step of NICE_STEPS) {
    const candidate = step * magnitude;
    if (candidate >= value) return candidate;
  }
  return 10 * magnitude;
}

function niceFloor(value: number): number {
  if (!Number.isFinite(value) || value >= 0) return 0;
  return -niceCeil(-value);
}

// Y domain for chart values. Non-negative series (counts, minor-unit sums) are
// anchored at 0 so the baseline stays honest. A zero-height domain expands to a
// span of 1; a lone non-zero value gets [0, niceCeil(v)] so it draws a flat
// line with a visible baseline instead of collapsing.
export function yDomain(values: number[]): Domain | null {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return null;
  const lo = Math.min(...finite);
  const hi = Math.max(...finite);
  if (hi === lo) {
    return lo === 0 ? { min: 0, max: 1 } : { min: 0, max: niceCeil(hi) };
  }
  const min = niceFloor(lo);
  const max = niceCeil(hi);
  return max === min ? { min, max: min + 1 } : { min, max };
}

// Evenly spaced ticks inside the domain, count inclusive of both ends when they land on steps.
export function niceTicks(domain: Domain, count = 4): number[] {
  const rawStep = (domain.max - domain.min) / Math.max(1, count - 1);
  if (rawStep <= 0) return [domain.min];
  const exponent = Math.floor(Math.log10(rawStep));
  const magnitude = 10 ** exponent;
  const normalized = rawStep / magnitude;
  // Steps below 1 produce fractional ticks (0.5, 0.33) that format into repeated
  // or meaningless labels for count/money axes; whole-number steps stay honest.
  const step = Math.max(
    (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude,
    1,
  );
  const ticks: number[] = [];
  const first = Math.ceil(domain.min / step) * step;
  for (let v = first; v <= domain.max + step * 1e-9; v += step) {
    ticks.push(Number(v.toFixed(10)));
  }
  return ticks;
}

// Linear map from data space to pixel space. A collapsed domain maps to the
// range start so callers never divide by zero.
export function scaleLinear(domain: Domain, range: [number, number]): (value: number) => number {
  const span = domain.max - domain.min;
  const outSpan = range[1] - range[0];
  if (span === 0) return () => range[0];
  return (value) => range[0] + ((value - domain.min) / span) * outSpan;
}
