// Pure date math behind the "end date follows the package duration" behaviour.
// Dates are ISO calendar strings (YYYY-MM-DD) and the range is inclusive, matching
// the server's day count: end - start + 1.

export type DurationOption = {
  value: string;
  duration_days?: number | string | null;
};

export type DurationField = {
  field_key: string;
  options?: DurationOption[];
};

export function addDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function durationForSelection(
  fields: DurationField[],
  sourceKey: string,
  sourceValue: unknown,
): number {
  if (!sourceKey) return 0;
  const source = fields.find((field) => field.field_key === sourceKey);
  const option = source?.options?.find((item) => item.value === String(sourceValue ?? ""));
  const days = Number(option?.duration_days ?? 0);
  return Number.isInteger(days) && days > 0 ? days : 0;
}

export function autoEndDate(start: string, durationDays: number): string {
  if (!start || durationDays <= 0) return "";
  return addDays(start, durationDays - 1);
}
