import { Link, useLocation } from "react-router";
import { Menu, Moon, Sun } from "lucide-react";
import { sq } from "../../lib/messages";
import { useTheme } from "../../lib/theme";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

// Sticky h-14 bar: drawer trigger below lg, breadcrumb "{site_name} / {crumb}", theme toggle,
// and the "Aplikim i ri" CTA (hidden while browsing or filling a published form).
export function TopBar({ onMenu, crumb }: { onMenu: () => void; crumb: string | null }) {
  const location = useLocation();
  const [theme, toggleTheme] = useTheme();
  const showCta = location.pathname !== "/forms" && !location.pathname.startsWith("/forms/");

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <IconButton
          id="shell-menu-button"
          className="lg:hidden"
          label={sq.common.menu}
          icon={<Menu aria-hidden="true" className="size-4" />}
          onClick={onMenu}
        />
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium">
          <span className="truncate text-text-primary">{sq.appName}</span>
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
        <IconButton
          label={theme === "dark" ? sq.common.light_mode : sq.common.dark_mode}
          icon={
            theme === "dark" ? (
              <Sun aria-hidden="true" className="size-4" />
            ) : (
              <Moon aria-hidden="true" className="size-4" />
            )
          }
          onClick={toggleTheme}
        />
        {showCta ? (
          <Button asChild size="sm" variant="secondary">
            <Link to="/forms">{sq.nav.newSubmission}</Link>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
