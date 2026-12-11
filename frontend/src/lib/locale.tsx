import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { sq } from "./messages";
import { en, type AdminMessages } from "./messages.en";

// Admin and portal language choices are stored independently in the same browser.
export type Locale = "sq" | "en";

const STORAGE_KEY = "vc_locale";
const PORTAL_STORAGE_KEY = "vc_portal_locale";
const CATALOGUES: Record<Locale, AdminMessages> = { sq, en };

function readStoredLocale(storageKey = STORAGE_KEY): Locale {
  try {
    return window.localStorage.getItem(storageKey) === "en" ? "en" : "sq";
  } catch {
    return "sq";
  }
}

// For code that cannot use hooks (the API client). It is "sq" whenever the admin area is not mounted.
let activeLocale: Locale = "sq";

export function activeMessages(): AdminMessages {
  return CATALOGUES[activeLocale];
}

// Loading text shown before the admin shell mounts: the stored choice applies to admin addresses only.
export function bootLoadingText(pathname: string): string {
  return pathname.startsWith("/admin") && readStoredLocale() === "en" ? "Loading..." : sq.list.loading;
}

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  messages: AdminMessages;
};

const CLIENT_VALUE: LocaleContextValue = { locale: "sq", setLocale: () => {}, messages: sq };

const LocaleContext = createContext<LocaleContextValue>(CLIENT_VALUE);

// Shows admin pages' embedded client preview exactly as a client sees it: Albanian.
export function ClientLanguage({ children }: { children: ReactNode }) {
  return (
    <LocaleContext.Provider value={CLIENT_VALUE}>
      <div lang="sq" data-client-view="">
        {children}
      </div>
    </LocaleContext.Provider>
  );
}

export function LocaleProvider({ children, storageKey = STORAGE_KEY }: { children: ReactNode; storageKey?: string }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale(storageKey));

  const setLocale = useCallback((next: Locale) => {
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      // Private mode can refuse storage; the choice then lasts for this page only.
    }
    setLocaleState(next);
  }, [storageKey]);

  // The document language follows the admin switch, and returns to Albanian when the admin area unmounts.
  useEffect(() => {
    document.documentElement.lang = locale;
    activeLocale = locale;
    return () => {
      document.documentElement.lang = "sq";
      activeLocale = "sq";
    };
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, messages: CATALOGUES[locale] }),
    [locale, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function PortalLocaleProvider({ children }: { children: ReactNode }) {
  return <LocaleProvider storageKey={PORTAL_STORAGE_KEY}>{children}</LocaleProvider>;
}

export function useLocale(): [Locale, (locale: Locale) => void] {
  const { locale, setLocale } = useContext(LocaleContext);
  return [locale, setLocale];
}

export function useMessages(): AdminMessages {
  return useContext(LocaleContext).messages;
}
