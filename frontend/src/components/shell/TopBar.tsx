import { Link } from "react-router";
import { Menu, Moon, Sun } from "lucide-react";
import { useLocale, useMessages } from "../../lib/locale";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { useTheme } from "../../lib/theme";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

// Sticky h-14 bar: drawer trigger below lg, breadcrumb "{site_name} / {crumb}", theme toggle,
// and the persistent "New application" action shown throughout the portal and admin workspace.
export function TopBar({
  onMenu,
  crumb,
  localeSwitch = false,
  compact = false,
}: {
  onMenu: () => void;
  crumb: string | null;
  localeSwitch?: boolean;
  compact?: boolean;
}) {
  const m = useMessages();
  const [locale, setLocale] = useLocale();
  const { data: site } = useSiteConfig();
  const brand = site?.site_name || m.appName;
  const [theme, toggleTheme] = useTheme();

  return (
    <header className={`sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 backdrop-blur-xs ${compact ? "h-10 sm:ps-4 sm:pe-6" : "h-14 sm:px-6"}`}>
      <div className="flex min-w-0 items-center gap-3">
        <IconButton
            id="shell-menu-button"
            className="lg:hidden"
            label={m.common.menu}
            icon={<Menu aria-hidden="true" className="size-4" />}
            onClick={onMenu}
        />
        {/* Under 22rem the actions leave it no room, and a lone "/" is all that would show. */}
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium max-[22rem]:hidden">
          <span className="truncate text-text-primary">{brand}</span>
          {crumb ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-text-muted">
                /
              </span>
              <span className="truncate text-text-secondary">{crumb}</span>
            </>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {localeSwitch ? (
          <Button
            variant="ghost"
            size="sm"
            // The name starts with the visible code, so voice control can target it (WCAG 2.5.3).
            aria-label={`${locale === "sq" ? "EN" : "SQ"}: ${m.common.switchLocale}`}
            title={m.common.switchLocale}
            onClick={() => setLocale(locale === "sq" ? "en" : "sq")}
            className="min-w-10 font-mono text-xs"
          >
            {locale === "sq" ? "EN" : "SQ"}
          </Button>
        ) : null}
        <IconButton
          label={theme === "dark" ? m.common.light_mode : m.common.dark_mode}
          icon={
            theme === "dark" ? (
              <Sun aria-hidden="true" className="size-4" />
            ) : (
              <Moon aria-hidden="true" className="size-4" />
            )
          }
          onClick={toggleTheme}
        />
        <Button asChild size="sm" variant="secondary">
          <Link to="/forms">{m.nav.newSubmission}</Link>
        </Button>
      </div>
    </header>
  );
}
