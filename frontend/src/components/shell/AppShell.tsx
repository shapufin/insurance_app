import { useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router";
import { useMessages } from "../../lib/locale";
import type { AdminMessages } from "../../lib/messages.en";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { useTheme } from "../../lib/theme";

// Route prefix -> crumb key. Most specific prefixes first; /admin/analytics shares the
// overview crumb because the mockup has no separate analytics crumb (Q4).
const CRUMB_ROUTES: Array<[string, keyof AdminMessages["crumb"]]> = [
  ["/admin/submissions", "admin_submissions"],
  ["/admin/forms/", "admin_form_builder"],
  ["/admin/forms", "admin_forms"],
  ["/admin/form", "admin_form_builder"],
  ["/admin/settings", "admin_site_settings"],
  ["/admin/users", "admin_users"],
  ["/admin/emails", "admin_emails"],
  ["/admin/logs", "admin_smtp_logs"],
  ["/admin", "admin_overview"],
  ["/forms/", "new_application"],
  ["/forms", "portal_forms"],
  ["/submissions/new", "new_application"],
  ["/submissions", "my_submissions"],
  ["/profile", "profile"],
  ["/", "user_overview"],
];

function crumbForPath(m: AdminMessages, pathname: string): string | null {
  const hit = CRUMB_ROUTES.find(([prefix]) =>
    prefix.endsWith("/")
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return hit ? m.crumb[hit[1]] : null;
}

// Shared app shell: page surface, 248px sidebar (drawer below lg), sticky TopBar, and the
// 1200px content column. Used by AdminShell now and PortalShell in P7.
export function AppShell({
  children,
  brandTo = "/",
  localeSwitch = false,
}: {
  children: ReactNode;
  brandTo?: string;
  localeSwitch?: boolean;
}) {
  const m = useMessages();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const [theme] = useTheme();
  const { data: site } = useSiteConfig();
  const formDesigner = pathname.startsWith("/admin/forms/");
  const accent = site?.brand_accent;
  const brandStyle = accent ? {
    "--action-primary": accent,
    "--action-primary-hover": `color-mix(in srgb, ${accent} 90%, transparent)`,
    "--action-primary-active": `color-mix(in srgb, ${accent} 80%, transparent)`,
    "--action-primary-text": "#FFFFFF",
    "--action-primary-tint": `color-mix(in srgb, ${accent} 10%, transparent)`,
    "--focus-ring": accent,
    "--focus-ring-halo": `color-mix(in srgb, ${accent} 40%, transparent)`,
    "--text-accent": theme === "dark" ? `color-mix(in srgb, ${accent} 45%, white)` : accent,
  } as CSSProperties : undefined;

  return (
    <div style={brandStyle} className="flex min-h-dvh bg-surface-page text-text-primary">
      <Sidebar open={drawerOpen} onOpenChange={setDrawerOpen} brandTo={brandTo} desktopHidden={formDesigner} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onMenu={() => setDrawerOpen(true)}
          crumb={crumbForPath(m, pathname)}
          localeSwitch={localeSwitch}
          compact={formDesigner}
        />
        <main tabIndex={-1} className={`mx-auto w-full flex-1 outline-none ${formDesigner ? "max-w-(--shell-content-max-wide) px-4 py-8 sm:px-6 lg:px-8 xl:pe-10" : "max-w-(--shell-content-max) px-4 py-6 sm:px-6 lg:px-8 lg:py-8"}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
