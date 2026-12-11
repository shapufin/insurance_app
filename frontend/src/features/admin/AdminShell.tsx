import type { ReactNode } from "react";
import { Link, Outlet } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { AppShell } from "../../components/shell/AppShell";
import { LocaleProvider, useMessages } from "../../lib/locale";

// Shows a plain message to a signed-in user who is not an admin. The API enforces the same rule
// on every admin route (403), so this is presentation, not the security boundary.
export function RequireAdmin({ children }: { children: ReactNode }) {
  const m = useMessages();
  const { user } = useAuth();
  if (user?.role !== "admin") {
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6 shadow-card">
        <p className="text-base text-text-primary">{m.admin.guard.denied}</p>
        <Link to="/" className="w-fit text-sm font-medium text-text-primary underline">
          {m.admin.guard.back}
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}

// Admin chrome: the shared mockup shell (sidebar, topbar, drawer). Screens render their own
// PageHeader inside the content column.
export function AdminShell() {
  return (
    <LocaleProvider>
      <AppShell brandTo="/admin" localeSwitch>
        <Outlet />
      </AppShell>
    </LocaleProvider>
  );
}
