import { useCallback } from "react";
import { formatDateTime } from "./format";
import { useLocale } from "./locale";

// Date formatter that follows the admin language switch. Outside the admin area it is Albanian.
export function useDateTime(): (iso: string) => string {
  const [locale] = useLocale();
  return useCallback((iso: string) => formatDateTime(iso, locale), [locale]);
}
