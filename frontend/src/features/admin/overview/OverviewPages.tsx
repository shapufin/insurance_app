import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import type { components } from "../../../types/api";
import { api } from "../../../lib/api";
import { formatDateTime, formatMoney } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Card } from "../../../components/ui/Card";
import { PageHeader } from "../../../components/ui/PageHeader";

type SubmissionOut = components["schemas"]["SubmissionOut"];

// One query feeds the dashboard and the analytics screen. The newest 100 rows are enough for a summary;
// the screens say so, so nobody reads them as a full report.
function useRecent() {
  return useQuery({
    queryKey: queryKeys.adminRecent,
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=all&limit=100&offset=0"),
  });
}

const statusLabel = (status: string): string =>
  ({ pending: sq.status.pending, approved: sq.status.approved, rejected: sq.status.rejected })[status] ?? status;

const statusOrder = ["pending", "approved", "rejected"] as const;

// Sums money in integer cents so the total does not drift with binary floating point.
function sumCents(values: string[]): number {
  return values.reduce((acc, value) => acc + Math.round(Number(value) * 100), 0);
}

export function DashboardPage() {
  const query = useRecent();
  const t = sq.admin.screens.dashboard;
  if (query.isPending) return <p className="text-sm text-text-secondary">{t.loading}</p>;
  if (query.isError) return <Alert>{t.error}</Alert>;

  const rows = query.data;
  const count = (status: (typeof statusOrder)[number]) => rows.filter((r) => r.status === status).length;
  const pending = count("pending");
  const recent = rows.slice(0, 5);

  return (
    <section aria-labelledby="dashboard-title" className="flex flex-col gap-8">
      <PageHeader id="dashboard-title" title={t.title} description={t.subtitle} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <p className="text-sm font-medium text-text-secondary">{statusLabel("pending")}</p>
          <p className="font-display text-6xl font-semibold tabular-nums leading-none text-text-primary">{pending}</p>
          <p className="text-base text-text-secondary">{t.pendingLead(pending)}</p>
          <p className="text-sm text-text-secondary">{t.pendingHint}</p>
          <Link
            to="/admin/submissions"
            className="mt-auto w-fit text-sm font-medium text-text-primary underline underline-offset-4 focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {t.viewAll}
          </Link>
        </Card>
        <div className="grid gap-4">
          {(["approved", "rejected"] as const).map((status) => (
            <Card key={status} className="justify-center">
              <p className="text-sm font-medium text-text-secondary">{statusLabel(status)}</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">{count(status)}</p>
            </Card>
          ))}
        </div>
      </div>

      <section aria-labelledby="recent-title" className="flex flex-col gap-3">
        <h2 id="recent-title" className="text-lg font-semibold text-text-primary">
          {t.recent}
        </h2>
        {recent.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong bg-surface p-6 text-sm text-text-secondary">
            {t.empty}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-card">
            {recent.map((row) => (
              <li key={row.id}>
                <Link
                  to={`/admin/submissions/${row.id}`}
                  className="grid gap-1 px-5 py-4 transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-visible:outline-(length:--width-focus-ring) focus-visible:-outline-offset-2 focus-visible:outline-focus-ring sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6 motion-reduce:transition-none"
                >
                  <span className="font-mono text-sm text-text-primary [overflow-wrap:anywhere]">{row.reference_code}</span>
                  <span className="text-sm text-text-secondary">{statusLabel(row.status)}</span>
                  <span className="text-sm tabular-nums text-text-secondary">{formatDateTime(row.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

export function AnalyticsPage() {
  const query = useRecent();
  const s = sq.admin.screens.analytics;
  if (query.isPending) return <p className="text-sm text-text-secondary">{s.loading}</p>;
  if (query.isError) return <Alert>{s.error}</Alert>;

  const rows = query.data;
  const total = rows.length;
  const sumText = (sumCents(rows.map((r) => r.calculated_price)) / 100).toFixed(2);

  return (
    <section aria-labelledby="analytics-title" className="flex flex-col gap-8">
      <PageHeader id="analytics-title" title={s.title} description={`${s.subtitle} ${s.note}`} />

      {total === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong bg-surface p-6 text-sm text-text-secondary">
          {s.empty}
        </p>
      ) : (
        <>
          <p className="text-sm text-text-secondary">
            {s.total}: <span className="font-mono tabular-nums text-text-primary">{formatMoney(sumText)}</span>
          </p>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface shadow-card">
            <table className="w-full min-w-96 border-collapse text-start">
              <thead>
                <tr className="border-b border-border-strong text-sm text-text-secondary">
                  <th scope="col" className="h-10 px-4 text-start font-medium">{s.status}</th>
                  <th scope="col" className="h-10 px-4 text-end font-medium">{s.count}</th>
                  <th scope="col" className="h-10 px-4 text-start font-medium">{s.share}</th>
                </tr>
              </thead>
              <tbody>
                {statusOrder.map((status) => {
                  const count = rows.filter((r) => r.status === status).length;
                  const share = Math.round((count / total) * 100);
                  return (
                    <tr key={status} className="border-b border-border last:border-b-0">
                      <td className="px-4 py-3 text-sm text-text-primary">{statusLabel(status)}</td>
                      <td className="px-4 py-3 text-end font-mono text-sm tabular-nums text-text-primary">{count}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <span aria-hidden={true} className="block h-2 w-24 max-w-full rounded-full bg-surface-subtle">
                            <span className="block h-2 rounded-full bg-action-primary" style={{ width: `${share}%` }} />
                          </span>
                          <span className="font-mono text-sm tabular-nums text-text-secondary">{share}%</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
