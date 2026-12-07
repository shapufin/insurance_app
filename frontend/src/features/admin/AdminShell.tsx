import type { ReactNode } from "react";
import { Link, Outlet } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { AppShell } from "../../components/shell/AppShell";
import { sq } from "../../lib/messages";
import { useSiteConfig } from "../../lib/useSiteConfig";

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

// Admin chrome: the shared mockup shell (sidebar, topbar, drawer). Screens render their own
// PageHeader inside the content column.
export function AdminShell() {
  // Subscribing here pushes currency_code into formatMoney for every admin
  // screen and re-renders the tree when an admin saves a new currency.
  useSiteConfig();
  return (
    <AppShell brandTo="/admin">
      <Outlet />
    </AppShell>
  );
}
