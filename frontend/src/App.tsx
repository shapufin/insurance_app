import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { RequireAuth } from "./features/auth/RequireAuth";
import { sq } from "./lib/messages";

const LoginPage = lazy(() =>
  import("./features/auth/AuthScreens").then((m) => ({ default: m.LoginPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./features/auth/AuthScreens").then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import("./features/auth/AuthScreens").then((m) => ({ default: m.ResetPasswordPage })),
);
const PortalShell = lazy(() =>
  import("./features/portal/PortalShell").then((m) => ({ default: m.PortalShell })),
);
const OverviewPage = lazy(() =>
  import("./features/portal/OverviewPage").then((m) => ({ default: m.OverviewPage })),
);
const PortalFormsPage = lazy(() =>
  import("./features/portal/PortalFormsPage").then((m) => ({ default: m.PortalFormsPage })),
);
const SubmissionsListPage = lazy(() =>
  import("./features/submissions/SubmissionsPages").then((m) => ({
    default: m.SubmissionsListPage,
  })),
);
const SubmissionDetailPage = lazy(() =>
  import("./features/submissions/SubmissionsPages").then((m) => ({
    default: m.SubmissionDetailPage,
  })),
);
const NewSubmissionPage = lazy(() =>
  import("./features/portal/NewSubmission").then((m) => ({ default: m.NewSubmissionPage })),
);
const ProfilePage = lazy(() =>
  import("./features/portal/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);
const AdminShell = lazy(() =>
  import("./features/admin/AdminShell").then((m) => ({ default: m.AdminShell })),
);
const RequireAdmin = lazy(() =>
  import("./features/admin/AdminShell").then((m) => ({ default: m.RequireAdmin })),
);
const DashboardPage = lazy(() =>
  import("./features/admin/overview/OverviewPages").then((m) => ({ default: m.DashboardPage })),
);
const AnalyticsPage = lazy(() =>
  import("./features/admin/overview/OverviewPages").then((m) => ({ default: m.AnalyticsPage })),
);
const AdminFormsCatalogPage = lazy(() =>
  import("./features/admin/forms/AdminFormsCatalogPage").then((m) => ({
    default: m.AdminFormsCatalogPage,
  })),
);
const FormBuilderPage = lazy(() =>
  import("./features/admin/formBuilder/FormBuilderPage").then((m) => ({
    default: m.FormBuilderPage,
  })),
);
const AdminSubmissionsPage = lazy(() =>
  import("./features/admin/submissions/AdminSubmissions").then((m) => ({
    default: m.AdminSubmissionsPage,
  })),
);
const AdminSubmissionDetailPage = lazy(() =>
  import("./features/admin/submissions/AdminSubmissions").then((m) => ({
    default: m.AdminSubmissionDetailPage,
  })),
);
const UsersPage = lazy(() =>
  import("./features/admin/ops/OpsPages").then((m) => ({ default: m.UsersPage })),
);
const LogsPage = lazy(() =>
  import("./features/admin/ops/OpsPages").then((m) => ({ default: m.LogsPage })),
);
const SettingsPage = lazy(() =>
  import("./features/admin/ops/OpsPages").then((m) => ({ default: m.SettingsPage })),
);
const EmailsPage = lazy(() =>
  import("./features/admin/comms/EmailsPage").then((m) => ({ default: m.EmailsPage })),
);

function RouteFallback() {
  return <p className="p-6 text-sm text-text-secondary">{sq.list.loading}</p>;
}

function withSuspense(node: ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{node}</Suspense>;
}

const router = createBrowserRouter([
  { path: "/login", element: withSuspense(<LoginPage />) },
  { path: "/forgot-password", element: withSuspense(<ForgotPasswordPage />) },
  { path: "/reset-password", element: withSuspense(<ResetPasswordPage />) },
  {
    element: (
      <RequireAuth>
        {withSuspense(<PortalShell />)}
      </RequireAuth>
    ),
    children: [
      { index: true, element: withSuspense(<OverviewPage />) },
      { path: "forms", element: withSuspense(<PortalFormsPage />) },
      { path: "forms/:key", element: withSuspense(<NewSubmissionPage />) },
      { path: "submissions", element: withSuspense(<SubmissionsListPage />) },
      { path: "submissions/new", element: <Navigate to="/forms" replace /> },
      { path: "submissions/:id", element: withSuspense(<SubmissionDetailPage />) },
      { path: "profile", element: withSuspense(<ProfilePage />) },
    ],
  },
  {
    path: "/admin",
    element: (
      <RequireAuth>
        {withSuspense(
          <RequireAdmin>
            <AdminShell />
          </RequireAdmin>,
        )}
      </RequireAuth>
    ),
    children: [
      { index: true, element: withSuspense(<DashboardPage />) },
      { path: "forms", element: withSuspense(<AdminFormsCatalogPage />) },
      { path: "forms/:key", element: withSuspense(<FormBuilderPage />) },
      { path: "form", element: withSuspense(<FormBuilderPage />) },
      { path: "submissions", element: withSuspense(<AdminSubmissionsPage />) },
      { path: "submissions/:id", element: withSuspense(<AdminSubmissionDetailPage />) },
      { path: "analytics", element: withSuspense(<AnalyticsPage />) },
      { path: "users", element: withSuspense(<UsersPage />) },
      { path: "emails", element: withSuspense(<EmailsPage />) },
      { path: "logs", element: withSuspense(<LogsPage />) },
      { path: "settings", element: withSuspense(<SettingsPage />) },
    ],
  },
  { path: "*", element: <Navigate to="/login" replace /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
