import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { FileText } from "lucide-react";
import type { components } from "../../types/api";
import { api } from "../../lib/api";
import { countByStatus, dailySeries, rowsInWindow, sumPrices } from "../../lib/aggregate";
import { formatDateTime } from "../../lib/format";
import { useMoney } from "../../lib/useMoney";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { AreaChart } from "../../components/charts/AreaChart";
import { BarChart, type BarItem } from "../../components/charts/BarChart";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { KpiStrip, type KpiItem } from "../../components/ui/KpiStrip";
import { Skeleton } from "../../components/ui/Skeleton";
import { Table, TBody, Td, THead, Th, Tr } from "../../components/ui/Table";
import { useAuth } from "../auth/AuthProvider";
import { SubmissionStatus } from "../submissions/SubmissionStatus";

type SubmissionOut = components["schemas"]["SubmissionOut"];

const statusOrder = ["pending", "approved", "rejected"] as const;

export function OverviewPage() {
  const { user } = useAuth();
  const money = useMoney();
  const query = useQuery({
    queryKey: queryKeys.submissions("own"),
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=own"),
  });

  if (query.isPending) {
    return (
      <section className="flex flex-col gap-8" aria-label={sq.crumb.user_overview}>
        <header className="flex flex-col gap-3">
          <Skeleton className="h-12 max-w-2xl rounded-md" />
          <Skeleton className="h-5 max-w-xl rounded-md" />
        </header>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
        <Skeleton className="h-72 rounded-lg" />
      </section>
    );
  }
  if (query.isError) return <Alert>{sq.list.error}</Alert>;

  const rows = query.data;
  const counts = countByStatus(rows);
  const approved = counts.approved ?? 0;
  const rejected = counts.rejected ?? 0;
  const decided = approved + rejected;
  const approvalRate = decided > 0 ? `${Math.round((approved / decided) * 100)}%` : null;
  const totalMinor = sumPrices(rows);
  const now = new Date();
  const windowRows = rowsInWindow(rows, 30, now);
  const series = dailySeries(rows, 30, now);
  const windowMinor = sumPrices(windowRows);
  const points = windowRows.length === 0 || windowMinor === null
    ? []
    : series.map((point) => ({ label: point.day, value: point.totalMinor }));
  const chartEmptyText = windowRows.length > 0 && windowMinor === null ? sq.charts.unavailable : sq.charts.no_activity;
  const areaLabel = windowMinor === null
    ? `${sq.charts.my_prefix} ${sq.charts.quote_value_30d}`
    : `${sq.charts.my_prefix} ${sq.charts.quote_value_30d}. ${sq.charts.total}: ${money((windowMinor / 100).toFixed(2))}`;
  const barItems: BarItem[] = statusOrder.map((status) => ({
    key: status,
    label: <SubmissionStatus status={status} />,
    srLabel: sq.status[status],
    value: counts[status] ?? 0,
    display: counts[status] ?? 0,
    tone: status,
  }));
  const kpis: KpiItem[] = [
    { label: sq.user_overview.kpi_submissions, value: rows.length, sub: sq.user_overview.kpi_submissions_sub },
    ...(totalMinor === null ? [] : [{ label: sq.user_overview.kpi_value, value: money((totalMinor / 100).toFixed(2)), sub: sq.user_overview.kpi_value_sub }]),
    { label: sq.user_overview.kpi_pending, value: counts.pending ?? 0, sub: sq.user_overview.kpi_pending_sub, tone: "warning" },
    { label: sq.user_overview.kpi_approved, value: approved, sub: approvalRate ? `${approvalRate} ${sq.user_overview.kpi_approved_sub}` : undefined, tone: "success" },
  ];
  const firstName = user?.full_name.trim().split(/\s+/)[0] ?? "";

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-xs font-medium text-text-secondary">{sq.crumb.user_overview}</p>
          <h1 className="max-w-4xl font-display text-display font-semibold tracking-tight text-text-primary sm:text-5xl">
            {sq.user_overview.welcome}{firstName ? ` ${firstName}` : ""}
          </h1>
          <p className="max-w-prose text-sm text-text-secondary">{sq.user_overview.subtitle}</p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/forms">{sq.nav.newSubmission}</Link>
        </Button>
      </header>

      <KpiStrip items={kpis} />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7" header={{ title: `${sq.charts.my_prefix} ${sq.charts.quote_value_30d}`, description: sq.charts.quote_value_sub }}>
          <AreaChart points={points} formatY={(value) => money((value / 100).toFixed(2))} formatX={(label) => label.slice(5)} ariaLabel={areaLabel} emptyText={chartEmptyText} />
        </Card>
        <Card className="lg:col-span-5" header={{ title: sq.common.status }}>
            <BarChart items={barItems} ariaLabel={`${sq.common.status}: ${barItems.map((item) => `${item.srLabel} ${item.value}`).join(", ")}`} emptyText={sq.charts.no_activity} />
        </Card>
      </div>

      <section aria-labelledby="recent-title" className="flex flex-col gap-4">
        <header className="flex flex-col gap-2 border-b border-border pb-5">
          <h2 id="recent-title" className="font-display text-base font-semibold tracking-tight text-text-primary">{sq.user_overview.recent_title}</h2>
        </header>
        {rows.length === 0 ? (
          <EmptyState icon={FileText} title={sq.user_overview.empty_title} body={sq.user_overview.subtitle} action={<Button asChild><Link to="/forms">{sq.user_overview.empty_cta}</Link></Button>} />
        ) : (
          <>
            <Table className="min-w-0 sm:min-w-xl">
              <THead className="hidden sm:table-row"><Th>{sq.table.reference}</Th><Th>{sq.table.status}</Th><Th numeric>{sq.table.premium}</Th><Th>{sq.table.submitted}</Th></THead>
              <TBody>
                {rows.slice(0, 6).map((row) => (
                  <Tr key={`${row.id}-mobile`} className="sm:hidden">
                    <Td colSpan={4}>
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link to={`/submissions/${row.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">{row.reference_code}</Link>
                          <SubmissionStatus status={row.status} />
                        </div>
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                          <div><dt className="text-xs text-text-secondary">{sq.table.premium}</dt><dd className="font-mono tabular-nums">{money(row.calculated_price)}</dd></div>
                          <div><dt className="text-xs text-text-secondary">{sq.table.submitted}</dt><dd className="font-mono tabular-nums">{formatDateTime(row.created_at)}</dd></div>
                        </dl>
                      </div>
                    </Td>
                  </Tr>
                ))}
                {rows.slice(0, 6).map((row) => (
                  <Tr key={row.id} className="hidden sm:table-row">
                    <Td><Link to={`/submissions/${row.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">{row.reference_code}</Link></Td>
                    <Td><SubmissionStatus status={row.status} /></Td>
                    <Td numeric>{money(row.calculated_price)}</Td>
                    <Td className="font-mono tabular-nums">{formatDateTime(row.created_at)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Button asChild variant="ghost" size="sm" className="self-start">
              <Link to="/submissions">{sq.common.view_all}</Link>
            </Button>
          </>
        )}
      </section>
    </section>
  );
}
