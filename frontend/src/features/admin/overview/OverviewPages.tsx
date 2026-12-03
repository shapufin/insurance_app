import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ChartColumn, CircleCheck, CircleX, Clock, Inbox } from "lucide-react";
import type { components } from "../../../types/api";
import { api } from "../../../lib/api";
import { formatDateTime, formatMoney } from "../../../lib/format";
import { countByStatus, dailySeries, rowsInWindow, sumPrices } from "../../../lib/aggregate";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { AreaChart } from "../../../components/charts/AreaChart";
import { BarChart, type BarItem } from "../../../components/charts/BarChart";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { KpiStrip, type KpiItem } from "../../../components/ui/KpiStrip";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";

type SubmissionOut = components["schemas"]["SubmissionOut"];
type UserOut = components["schemas"]["UserOut"];
type EmailLogOut = {
  id: number;
  submission_id: number | null;
  recipient_email: string;
  recipient_role: string;
  template_key: string;
  subject: string;
  status: string;
  created_at: string;
};

// One query feeds the dashboard, the analytics screen and the chart pair. The
// newest 100 rows are enough for a summary; the screens say so, so nobody reads
// them as a full report.
function useRecent() {
  return useQuery({
    queryKey: queryKeys.adminRecent,
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=all&limit=100&offset=0"),
  });
}

const ao = sq.admin_overview;
const d = sq.admin.screens.dashboard;
const s = sq.admin.screens.analytics;
const em = sq.admin.screens.emails;

const statusLabel = (status: string): string =>
  ({ pending: sq.status.pending, approved: sq.status.approved, rejected: sq.status.rejected })[status] ?? status;

const statusOrder = ["pending", "approved", "rejected"] as const;

function SubmissionStatus({ status }: { status: string }) {
  const tone = status === "approved" ? "success" : status === "rejected" ? "error" : "warning";
  const Icon = status === "approved" ? CircleCheck : status === "rejected" ? CircleX : Clock;
  return <StatusChip tone={tone} icon={Icon}>{statusLabel(status)}</StatusChip>;
}

function statusBarItems(counts: Record<string, number>): BarItem[] {
  return statusOrder.map((status) => ({
    key: status,
    label: <SubmissionStatus status={status} />,
    srLabel: statusLabel(status),
    value: counts[status] ?? 0,
    display: counts[status] ?? 0,
    tone: status,
  }));
}

function statusBarAriaLabel(counts: Record<string, number>): string {
  return `${sq.table.status}: ${statusOrder.map((st) => `${statusLabel(st)} ${counts[st] ?? 0}`).join(", ")}`;
}

function emailStatusChip(status: string) {
  return (
    <StatusChip
      tone={status === "sent" ? "success" : status === "captured" ? "neutral" : "error"}
      icon={status === "sent" ? CircleCheck : status === "captured" ? Inbox : CircleX}
    >
      {status === "sent" ? em.statusSent : status === "captured" ? em.statusCaptured : em.statusFailed}
    </StatusChip>
  );
}

const linkClass =
  "w-fit text-sm font-medium text-text-primary underline underline-offset-4 focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export function DashboardPage() {
  const subs = useRecent();
  const users = useQuery({
    queryKey: queryKeys.adminUsers,
    queryFn: () => api<UserOut[]>("/api/admin/users"),
  });
  const logs = useQuery({
    queryKey: queryKeys.adminEmailLogs,
    queryFn: () => api<EmailLogOut[]>("/api/admin/email-logs"),
  });

  if (subs.isPending) {
    return (
      <section aria-labelledby="dashboard-title" className="flex flex-col gap-6">
        <PageHeader id="dashboard-title" title={ao.title} description={ao.subtitle} />
        <p className="text-sm text-text-secondary">{d.loading}</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-lg" />
      </section>
    );
  }
  if (subs.isError) return <Alert>{d.error}</Alert>;

  const rows = subs.data;
  const counts = countByStatus(rows);
  const pending = counts.pending ?? 0;
  const approved = counts.approved ?? 0;
  const rejected = counts.rejected ?? 0;
  const decided = approved + rejected;
  const approvalRate = decided > 0 ? Math.round((approved / decided) * 100) : null;
  const pendingRows = rows.filter((r) => r.status === "pending").slice(0, 6);
  const windowRows = rowsInWindow(rows, 30);
  const series = dailySeries(rows, 30);
  // No submissions inside the window means the chart shows its empty text, not a
  // flat line over an all-zero domain with meaningless axis ticks.
  const chartPoints =
    windowRows.length === 0 ? [] : series.map((p) => ({ label: p.day, value: p.totalMinor }));
  const emailRows = (logs.data ?? []).slice(0, 5);
  const windowMinor = sumPrices(windowRows);
  const areaAriaLabel =
    windowMinor === null
      ? `${sq.charts.portfolio_prefix} ${sq.charts.quote_value_30d}`
      : `${sq.charts.portfolio_prefix} ${sq.charts.quote_value_30d}. ${sq.charts.total}: ${formatMoney((windowMinor / 100).toFixed(2))}`;

  // KPI cells render only where the data behind them is complete (D2): the users
  // list endpoint returns every account; the email-logs endpoint is capped, so
  // no delivery-rate cell is shown; the portfolio total is omitted as partial.
  const kpis: KpiItem[] = [];
  if (users.isSuccess) {
    kpis.push({ label: ao.kpi_users, value: users.data.length, sub: ao.kpi_users_sub });
  }
  kpis.push({ label: sq.status.pending, value: pending });
  if (approvalRate !== null) {
    kpis.push({
      label: ao.kpi_approval,
      value: `${approvalRate}%`,
      tone: "success",
      sub: `${sq.status.approved} ${approved} · ${sq.status.rejected} ${rejected}`,
    });
  }

  return (
    <section aria-labelledby="dashboard-title" className="flex flex-col gap-8">
      <PageHeader
        id="dashboard-title"
        title={ao.title}
        description={ao.subtitle}
        actions={
          <Button asChild>
            <Link to="/admin/form">{ao.edit_form}</Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-2">
        <KpiStrip items={kpis} />
        <p className="text-xs text-text-muted">{s.note}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          className="lg:col-span-7"
          header={{
            title: `${sq.charts.portfolio_prefix} ${sq.charts.quote_value_30d}`,
            description: sq.charts.quote_value_sub,
          }}
        >
          <AreaChart
            points={chartPoints}
            formatY={(v) => formatMoney((v / 100).toFixed(2))}
            formatX={(label) => label.slice(5)}
            ariaLabel={areaAriaLabel}
            emptyText={sq.charts.no_activity}
          />
        </Card>
        <Card className="lg:col-span-5" header={{ title: sq.table.status }}>
          <BarChart
            items={statusBarItems(counts)}
            ariaLabel={statusBarAriaLabel(counts)}
            emptyText={sq.charts.no_activity}
          />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card
          className="lg:col-span-7"
          header={{ title: ao.queue_title, description: ao.queue_sub }}
          footer={<Link to="/admin/submissions" className={linkClass}>{ao.all_subs}</Link>}
        >
          {pendingRows.length === 0 ? (
            <p className="text-sm text-text-secondary">{ao.queue_empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {pendingRows.map((row) => (
                <li key={row.id}>
                  <Link
                    to={`/admin/submissions/${row.id}`}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-visible:outline-(length:--width-focus-ring) focus-visible:-outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
                  >
                    <span className="font-mono text-sm tabular-nums text-text-primary">{row.reference_code}</span>
                    <span className="font-mono text-sm tabular-nums text-text-primary">{formatMoney(row.calculated_price)}</span>
                    <span className="text-xs text-text-secondary">{formatDateTime(row.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          className="lg:col-span-5"
          header={{ title: ao.emails_title, description: ao.emails_sub }}
          footer={<Link to="/admin/emails" className={linkClass}>{ao.verify_log}</Link>}
        >
          {logs.isPending ? (
            <p className="text-sm text-text-secondary">{em.loading}</p>
          ) : logs.isError ? (
            <Alert>{em.error}</Alert>
          ) : emailRows.length === 0 ? (
            <p className="text-sm text-text-secondary">{ao.emails_empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {emailRows.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="font-mono text-xs tabular-nums text-text-primary [overflow-wrap:anywhere]">
                      {row.recipient_email}
                    </span>
                    {emailStatusChip(row.status)}
                  </span>
                  <span className="truncate text-sm text-text-secondary">{row.subject}</span>
                  <span className="text-xs text-text-muted">{formatDateTime(row.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </section>
  );
}

export function AnalyticsPage() {
  const query = useRecent();
  if (query.isPending) {
    return (
      <section aria-labelledby="analytics-title" className="flex flex-col gap-6">
        <PageHeader id="analytics-title" title={s.title} description={`${s.subtitle} ${s.note}`} />
        <p className="text-sm text-text-secondary">{s.loading}</p>
        <Skeleton className="h-48 rounded-lg" />
      </section>
    );
  }
  if (query.isError) return <Alert>{s.error}</Alert>;

  const rows = query.data;
  const total = rows.length;
  const totalMinor = sumPrices(rows);
  const counts = countByStatus(rows);

  return (
    <section aria-labelledby="analytics-title" className="flex flex-col gap-8">
      <PageHeader id="analytics-title" title={s.title} description={`${s.subtitle} ${s.note}`} />

      {total === 0 ? (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <EmptyState bare icon={ChartColumn} title={s.empty} body={s.subtitle} />
        </div>
      ) : (
        <>
          {totalMinor !== null ? (
            <p className="text-sm text-text-secondary">
              {s.total}: <span className="font-mono tabular-nums text-text-primary">{formatMoney((totalMinor / 100).toFixed(2))}</span>
            </p>
          ) : null}

          <Card className="max-w-md" header={{ title: sq.table.status }}>
            <BarChart
              items={statusBarItems(counts)}
              ariaLabel={statusBarAriaLabel(counts)}
              emptyText={sq.charts.no_activity}
            />
          </Card>

          <Table className="min-w-96">
            <THead>
              <Th>{s.status}</Th>
              <Th numeric>{s.count}</Th>
              <Th numeric>{s.share}</Th>
            </THead>
            <TBody>
              {statusOrder.map((status) => {
                const count = counts[status] ?? 0;
                const share = Math.round((count / total) * 100);
                return (
                  <Tr key={status}>
                    <Td>
                      <SubmissionStatus status={status} />
                    </Td>
                    <Td numeric>{count}</Td>
                    <Td numeric className="font-mono tabular-nums text-text-secondary">{share}%</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </>
      )}
    </section>
  );
}
