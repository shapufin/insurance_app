import type { Locale } from "./locale";

// Display only. No price arithmetic here: totals arrive from /api/quote as strings (HANDOVER 22.1 row 4).
// Components render money through useMoney(), which passes the site currency reactively;
// formatMoney's fallback is EUR for any non-component caller.
const formatters = new Map<string, Intl.NumberFormat>();

// The admin switch is the only source of "en"; the portal always formats for Albanian.
const NUMBER_LOCALE: Record<Locale, string> = { sq: "sq-AL", en: "en-GB" };

function formatterFor(currency: string, locale: Locale): Intl.NumberFormat {
  const cacheKey = `${locale}:${currency}`;
  let fmt = formatters.get(cacheKey);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat(NUMBER_LOCALE[locale], {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      fmt = new Intl.NumberFormat(NUMBER_LOCALE[locale], {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    formatters.set(cacheKey, fmt);
  }
  return fmt;
}

export function formatMoney(amount: string, currency?: string, locale: Locale = "sq", symbol?: string): string {
  const formatter = formatterFor(currency ?? "EUR", locale);
  const parts = formatter.formatToParts(Number(amount));
  if (!symbol) return parts.map((part) => part.value).join("");
  return parts.map((part) => part.type === "currency" ? symbol : part.value).join("");
}

// Abbreviated months, pinned so no ICU fallback can render the other language.
const MONTHS: Record<Locale, string[]> = {
  sq: ["jan", "shk", "mar", "pri", "maj", "qer", "kor", "gush", "sht", "tet", "nën", "dhj"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const time = new Intl.DateTimeFormat("sq-AL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function formatDateTime(iso: string, locale: Locale = "sq"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS[locale][d.getMonth()]} ${d.getFullYear()}, ${time.format(d)}`;
}
