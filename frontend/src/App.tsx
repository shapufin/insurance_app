import { createBrowserRouter, RouterProvider } from "react-router";
import { LoginPage, RegisterPage } from "./features/auth/AuthScreens";
import { AdminShell, RequireAdmin } from "./features/admin/AdminShell";
import { EmailsPage } from "./features/admin/comms/EmailsPage";
import { FormBuilderPage } from "./features/admin/formBuilder/FormBuilderPage";
import { AnalyticsPage, DashboardPage } from "./features/admin/overview/OverviewPages";
import { LogsPage, SettingsPage, UsersPage } from "./features/admin/ops/OpsPages";
import { AdminSubmissionDetailPage, AdminSubmissionsPage } from "./features/admin/submissions/AdminSubmissions";
import { NewSubmissionPage } from "./features/portal/NewSubmission";
import { PortalShell, RequireAuth } from "./features/portal/PortalShell";
import { SubmissionDetailPage, SubmissionsListPage } from "./features/submissions/SubmissionsPages";

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  {
    element: (
      <RequireAuth>
        <PortalShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <SubmissionsListPage /> },
      { path: "submissions/new", element: <NewSubmissionPage /> },
      { path: "submissions/:id", element: <SubmissionDetailPage /> },
    ],
  },
  {
    path: "/admin",
    element: (
      <RequireAuth>
        <RequireAdmin>
          <AdminShell />
        </RequireAdmin>
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "form", element: <FormBuilderPage /> },
      { path: "submissions", element: <AdminSubmissionsPage /> },
      { path: "submissions/:id", element: <AdminSubmissionDetailPage /> },
      { path: "analytics", element: <AnalyticsPage /> },
      { path: "users", element: <UsersPage /> },
      { path: "emails", element: <EmailsPage /> },
      { path: "logs", element: <LogsPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
