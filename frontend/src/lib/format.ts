// Display only. No price arithmetic here: totals arrive from /api/quote as strings (HANDOVER 22.1 row 4).
const money = new Intl.NumberFormat("sq-AL", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(amount: string): string {
  return money.format(Number(amount));
}

// Albanian abbreviated months, pinned so no ICU/locale fallback can render English.
const SQ_MONTHS = ["jan", "shk", "mar", "pri", "maj", "qer", "kor", "gush", "sht", "tet", "nën", "dhj"];

const time = new Intl.DateTimeFormat("sq-AL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${SQ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${time.format(d)}`;
}
