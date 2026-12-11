import { useCallback } from "react";
import { useSiteConfig } from "./useSiteConfig";
import { formatMoney } from "./format";
import { useLocale } from "./locale";

// Currency-reactive money formatter. Components must render through this hook:
// formatMoney alone reads a module-level currency that React does not observe,
// and <Outlet /> does not propagate shell re-renders into route children, so a
// page that resolves before site-config would otherwise stay on the fallback.
export function useMoney(): (amount: string) => string {
  const { data } = useSiteConfig();
  const currency = data?.currency_code;
  const symbol = data?.currency_symbol;
  const [locale] = useLocale();
  return useCallback((amount: string) => formatMoney(amount, currency, locale, symbol), [currency, locale, symbol]);
}
