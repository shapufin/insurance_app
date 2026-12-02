import type { ReactNode } from "react";
import { Link, Outlet, NavLink } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { sq } from "../../lib/messages";
import { BrandMark } from "../../components/ui/BrandMark";

// Shows a plain message to a signed-in user who is not an admin. The API enforces the same rule
// on every admin route (403), so this is presentation, not the security boundary.
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "admin") {
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6 shadow-card">
        <p className="text-base text-text-primary">{sq.admin.guard.denied}</p>
        <Link to="/" className="w-fit text-sm font-medium text-text-primary underline">
          {sq.admin.guard.back}
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}

// Selected item: a filled quiet surface with a full hairline, never a one-sided bar.
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-control shrink-0 items-center rounded-md border px-3 text-sm font-medium transition-colors duration-fast ease-standard motion-reduce:transition-none focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
    isActive
      ? "border-border bg-surface-subtle text-text-primary"
      : "border-transparent text-text-secondary hover:bg-surface-subtle hover:text-text-primary"
  }`;

// Admin chrome: sticky header, one lead heading per screen (the screen renders it via PageHeader).
export function AdminShell() {
  return (
    <div className="min-h-dvh bg-surface-page text-text-primary">
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <BrandMark to="/admin" />
            <Link
              to="/"
              className="inline-flex min-h-control items-center rounded-md px-3 text-sm font-medium text-text-secondary hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {sq.admin.nav.portal}
            </Link>
          </div>
          <nav aria-label={sq.admin.nav.form} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            <NavLink to="/admin" end className={navLinkClass}>
              {sq.admin.nav.dashboard}
            </NavLink>
            <NavLink to="/admin/form" className={navLinkClass}>
              {sq.admin.nav.form}
            </NavLink>
            <NavLink to="/admin/submissions" className={navLinkClass}>
              {sq.admin.nav.submissions}
            </NavLink>
            <NavLink to="/admin/analytics" className={navLinkClass}>
              {sq.admin.nav.analytics}
            </NavLink>
            <NavLink to="/admin/users" className={navLinkClass}>
              {sq.admin.nav.users}
            </NavLink>
            <NavLink to="/admin/emails" className={navLinkClass}>
              {sq.admin.nav.emails}
            </NavLink>
            <NavLink to="/admin/logs" className={navLinkClass}>
              {sq.admin.nav.logs}
            </NavLink>
            <NavLink to="/admin/settings" className={navLinkClass}>
              {sq.admin.nav.settings}
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
