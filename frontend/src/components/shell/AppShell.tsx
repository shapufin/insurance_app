import { useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { sq } from "../../lib/messages";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

// Route prefix -> sq.crumb key. Most specific prefixes first; /admin/analytics shares the
// overview crumb because the mockup has no separate analytics crumb (Q4).
const CRUMB_ROUTES: Array<[string, keyof typeof sq.crumb]> = [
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

function crumbForPath(pathname: string): string | null {
  const hit = CRUMB_ROUTES.find(([prefix]) =>
    prefix.endsWith("/")
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return hit ? sq.crumb[hit[1]] : null;
}

// Shared app shell: page surface, 248px sidebar (drawer below lg), sticky TopBar, and the
// 1200px content column. Used by AdminShell now and PortalShell in P7.
export function AppShell({ children, brandTo = "/" }: { children: ReactNode; brandTo?: string }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-dvh bg-surface-page text-text-primary">
      <Sidebar open={drawerOpen} onOpenChange={setDrawerOpen} brandTo={brandTo} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setDrawerOpen(true)} crumb={crumbForPath(pathname)} />
        <main tabIndex={-1} className="mx-auto w-full max-w-(--shell-content-max) flex-1 px-4 py-8 sm:px-6 lg:px-8 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
