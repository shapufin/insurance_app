// Client-side aggregation over already-loaded rows. Pure functions, no fetching.
// Money is summed in integer minor units (cents) so totals do not drift with
// binary floating point. This file formats nothing and is the single documented
// exception to the "no price arithmetic in the frontend" rule (PLAN P6 step 1).

const MINOR_PER_UNIT = 100;

// Strict decimal parse: "", "  ", "0x10" and "1e3" all fail so a blank or
// exotic price hides the total instead of silently counting as zero.
const DECIMAL = /^\d+(\.\d+)?$/;

function toMinor(value: string | null | undefined): number | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!DECIMAL.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * MINOR_PER_UNIT);
}

export function countByStatus(rows: { status: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }
  return counts;
}

// Total of calculated_price in minor units. Returns null when any row is missing
// or unparseable: a partial total would be a lie, so the KPI hides instead (D2).
export function sumPrices(rows: { calculated_price?: string | null }[]): number | null {
  let total = 0;
  for (const row of rows) {
    const minor = toMinor(row.calculated_price);
    if (minor === null) return null;
    total += minor;
  }
  return total;
}

export function groupPrices<T extends { calculated_price?: string | null }>(
  rows: T[],
  keyOf: (row: T) => string,
): Array<{ key: string; totalMinor: number; count: number }> {
  const map = new Map<string, { key: string; totalMinor: number; count: number }>();
  for (const row of rows) {
    const key = keyOf(row);
    const entry = map.get(key) ?? { key, totalMinor: 0, count: 0 };
    entry.count += 1;
    const minor = toMinor(row.calculated_price);
    if (minor !== null) entry.totalMinor += minor;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.totalMinor - a.totalMinor);
}

export type DailyPoint = { day: string; count: number; totalMinor: number; approvedMinor: number };

function windowStart(days: number, now: Date): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start;
}

// Rows whose created_at falls inside the same local-day window dailySeries uses,
// so a window-scoped total can reuse sumPrices' strict null-on-bad-price rule.
export function rowsInWindow<T extends { created_at?: string }>(
  rows: T[],
  days: number,
  now = new Date(),
): T[] {
  const start = windowStart(days, now);
  // dailySeries only buckets days up to today, so the window ends at the end of
  // the current local day; a future-dated row must not count toward the total.
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return rows.filter((row) => {
    if (!row.created_at) return false;
    const at = new Date(row.created_at);
    return !Number.isNaN(at.getTime()) && at >= start && at <= end;
  });
}

function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// One bucket per local calendar day, oldest first. `totalMinor` skips rows whose
// price is missing or unparseable but still counts them in `count`; `approvedMinor`
// sums only approved rows so the analytics chart can show bound premium.
export function dailySeries(
  rows: { created_at?: string; calculated_price?: string | null; status?: string }[],
  days = 30,
  now = new Date(),
): DailyPoint[] {
  const start = windowStart(days, now);

  const buckets = new Map<string, DailyPoint>();
  for (let i = 0; i < days; i += 1) {
    const day = new Date(start);
    day.setDate(day.getDate() + i);
    const key = localDayKey(day);
    buckets.set(key, { day: key, count: 0, totalMinor: 0, approvedMinor: 0 });
  }

  for (const row of rows) {
    if (!row.created_at) continue;
    const at = new Date(row.created_at);
    if (Number.isNaN(at.getTime())) continue;
    const bucket = buckets.get(localDayKey(at));
    if (!bucket) continue;
    bucket.count += 1;
    const minor = toMinor(row.calculated_price);
    if (minor !== null) {
      bucket.totalMinor += minor;
      if (row.status === "approved") bucket.approvedMinor += minor;
    }
  }

  return [...buckets.values()];
}
