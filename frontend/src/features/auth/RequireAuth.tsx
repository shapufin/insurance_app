import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { bootLoadingText } from "../../lib/locale";
import { useAuth } from "./AuthProvider";

// Redirects anonymous visitors to /login and keeps where they were going (same-site paths only).
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <p className="p-6 text-sm text-text-secondary">{bootLoadingText(location.pathname)}</p>;
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}
