// Display only. No price arithmetic here: totals arrive from /api/quote as strings (HANDOVER 22.1 row 4).
// The display currency follows the site setting; useSiteConfig pushes it here on load.
const formatters = new Map<string, Intl.NumberFormat>();
let activeCurrency = "EUR";

export function setDisplayCurrency(code: string | undefined | null): void {
  const next = (code ?? "").trim().toUpperCase();
  activeCurrency = /^[A-Z]{3}$/.test(next) ? next : "EUR";
}

function formatterFor(currency: string): Intl.NumberFormat {
  let fmt = formatters.get(currency);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat("sq-AL", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      fmt = new Intl.NumberFormat("sq-AL", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    formatters.set(currency, fmt);
  }
  return fmt;
}

export function formatMoney(amount: string, currency?: string): string {
  return formatterFor(currency ?? activeCurrency).format(Number(amount));
}

// Albanian abbreviated months, pinned so no ICU/locale fallback can render English.
const SQ_MONTHS = ["jan", "shk", "mar", "pri", "maj", "qer", "kor", "gush", "sht", "tet", "nën", "dhj"];

const time = new Intl.DateTimeFormat("sq-AL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${SQ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${time.format(d)}`;
}
