import { useState, type ReactNode } from "react";
import { Navigate, Outlet, NavLink, useLocation, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import { sq } from "../../lib/messages";
import { Button } from "../../components/ui/Button";
import { BrandMark } from "../../components/ui/BrandMark";

// Redirects anonymous visitors to /login and keeps where they were going (same-site paths only).
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <p className="p-6 text-sm text-text-secondary">{sq.list.loading}</p>;
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-control items-center rounded-md border px-3 text-sm font-medium transition-colors duration-fast ease-standard motion-reduce:transition-none focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
    isActive
      ? "border-border bg-surface-subtle text-text-primary"
      : "border-transparent text-text-secondary hover:bg-surface-subtle hover:text-text-primary"
  }`;

export function PortalShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const onLogout = async () => {
    setBusy(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-surface-page text-text-primary">
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <BrandMark />
          <nav aria-label={sq.nav.main} className="flex min-w-0 flex-wrap items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              {sq.nav.submissions}
            </NavLink>
            <NavLink to="/submissions/new" className={navLinkClass}>
              {sq.nav.newSubmission}
            </NavLink>
            {user?.role === "admin" ? (
              <NavLink to="/admin/form" className={navLinkClass}>
                {sq.admin.nav.form}
              </NavLink>
            ) : null}
          </nav>
          <div className="flex min-w-0 items-center gap-3">
            <span className="max-w-56 truncate text-sm text-text-secondary sm:max-w-none [overflow-wrap:anywhere]">
              {user?.email}
            </span>
            <Button variant="secondary" onClick={onLogout} loading={busy}>
              {sq.nav.logout}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
