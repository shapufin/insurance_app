import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowUpRight, ChartColumn, CircleCheck, CircleX, Clock3, Mail, PencilLine } from "lucide-react";
import type { components } from "../../../types/api";
import { api } from "../../../lib/api";
import { useDateTime } from "../../../lib/useDateTime";
import { useMoney } from "../../../lib/useMoney";
import { useSiteConfig } from "../../../lib/useSiteConfig";
import { countByStatus, dailySeries, groupPrices, rowsInWindow, sumPrices } from "../../../lib/aggregate";
import { queryKeys } from "../../../lib/queryKeys";
import { useLocale, useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import { AreaChart } from "../../../components/charts/AreaChart";
import { DonutChart, type DonutSegment } from "../../../components/charts/DonutChart";
import { Sparkline } from "../../../components/charts/Sparkline";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { KpiStrip, type KpiItem } from "../../../components/ui/KpiStrip";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { Tabs, TabsList, TabsTrigger } from "../../../components/ui/Tabs";

type SubmissionOut = components["schemas"]["SubmissionOut"];
type UserPageOut = components["schemas"]["AdminUserPageOut"];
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

// One query feeds the analytics screen, the sidebar count and the queue. The
// newest 100 rows are enough for a summary; the screen says so.
function useRecent() {
  return useQuery({
    queryKey: queryKeys.adminRecent,
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=all&limit=100&offset=0"),
  });
}

const statusOrder = ["pending", "approved", "rejected"] as const;

function statusBarAriaLabel(m: AdminMessages, counts: Record<string, number>): string {
  return `${m.table.status}: ${statusOrder.map((status) => `${m.status[status]} ${counts[status] ?? 0}`).join(", ")}`;
}

type AnalyticsRange = 14 | 30 | 365;
type AnalyticsMode = "volume" | "count";

// The mockup Analytics screen: one lead heading, a four-cell KPI strip with an
// inline trend, an 8/4 chart row (dual-series area plus underwriting mix), then
// the review queue and recent email deliveries.
export function AnalyticsPage() {
  const m = useMessages();
  const [locale] = useLocale();
  const ao = m.admin_overview;
  const money = useMoney();
  const formatDate = useDateTime();
  const { data: site } = useSiteConfig();
  const currencySymbol = useMemo(() => {
    try {
      const parts = new Intl.NumberFormat(locale === "sq" ? "sq-AL" : "en-GB", {
        style: "currency",
        currency: site?.currency_code ?? "EUR",
      }).formatToParts(0);
      return site?.currency_symbol ?? parts.find((part) => part.type === "currency")?.value ?? site?.currency_code ?? "";
    } catch {
      return site?.currency_code ?? "";
    }
  }, [locale, site?.currency_code, site?.currency_symbol]);
  const subs = useRecent();
  const users = useQuery({
    queryKey: queryKeys.adminUsers,
    queryFn: () => api<UserPageOut>("/api/admin/users?limit=1&offset=0"),
  });
  const logs = useQuery({
    queryKey: queryKeys.adminEmailLogs,
    queryFn: () => api<EmailLogOut[]>("/api/admin/email-logs"),
  });
  const [range, setRange] = useState<AnalyticsRange>(30);
  const [mode, setMode] = useState<AnalyticsMode>("volume");

  if (subs.isPending) {
    return (
      <section aria-labelledby="analytics-title" className="flex flex-col gap-6">
        <PageHeader id="analytics-title" title={ao.title} description={ao.subtitle} bordered={false} />
        <p className="text-sm text-text-secondary">{m.admin.screens.analytics.loading}</p>
        <Skeleton className="h-28 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </section>
    );
  }
  if (subs.isError) {
    return (
      <section aria-labelledby="analytics-title" className="flex flex-col gap-6">
        <PageHeader id="analytics-title" title={ao.title} description={ao.subtitle} bordered={false} />
        <Alert>{m.admin.screens.analytics.error}</Alert>
      </section>
    );
  }

  const rows = subs.data;
  if (rows.length === 0) {
    return (
      <section aria-labelledby="analytics-title" className="flex flex-col gap-8">
        <PageHeader id="analytics-title" title={ao.title} description={ao.subtitle} bordered={false} />
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <EmptyState bare icon={ChartColumn} title={m.admin.screens.analytics.empty} body={ao.subtitle} />
        </div>
      </section>
    );
  }

  const counts = countByStatus(rows);
  const pending = counts.pending ?? 0;
  const approved = counts.approved ?? 0;
  const rejected = counts.rejected ?? 0;
  const decided = approved + rejected;
  const approvalRate = decided > 0 ? Math.round((approved / decided) * 100) : 0;
  const totalMinor = sumPrices(rows);
  const approvedMinor = sumPrices(rows.filter((row) => row.status === "approved"));
  const series = dailySeries(rows, range);
  const windowRows = rowsInWindow(rows, range);
  const activeDays = series.filter((point) => point.count > 0).length;
  // The mockup's "Avg day" divides by days that actually had submissions,
  // not by every calendar day in the range.
  const activeTotalMinor = series.reduce((sum, point) => sum + point.totalMinor, 0);
  const avgMinor = activeDays > 0 ? activeTotalMinor / activeDays : 0;
  const chartPoints =
    windowRows.length === 0
      ? []
      : series.map((point) =>
          mode === "volume"
            ? { label: point.day, value: point.totalMinor, secondary: point.approvedMinor }
            : { label: point.day, value: point.count },
        );
  const chartTitle = mode === "volume" ? ao.chart_title_volume : ao.chart_title_count;
  const chartSub = mode === "volume" ? ao.chart_sub_volume : ao.chart_sub_count;

  const kpis: KpiItem[] = [
    {
      label: ao.kpi_written_premium,
      value: totalMinor === null ? m.charts.unavailable : money((totalMinor / 100).toFixed(2)),
      sub:
        approvedMinor === null
          ? undefined
          : `${money((approvedMinor / 100).toFixed(2))} ${ao.kpi_bound}`,
      spark: <Sparkline values={series.map((point) => point.totalMinor)} />,
    },
    { label: m.status.pending, value: pending, sub: ao.kpi_under_review_sub, subTone: "warning" },
    {
      label: ao.kpi_approval,
      value: `${approvalRate}%`,
      tone: "success",
      sub: `${m.status.approved} ${approved} · ${m.status.rejected} ${rejected}`,
    },
    {
      label: ao.kpi_users,
      value: users.isSuccess ? users.data.total_count : "-",
      sub: ao.kpi_users_sub,
    },
  ];

  const donutSegments: DonutSegment[] = [
    {
      key: "approved",
      label: m.status.approved,
      value: approved,
      color: "var(--chart-approved)",
      icon: <CircleCheck className="size-3.5" />,
    },
    {
      key: "pending",
      label: m.status.pending,
      value: pending,
      color: "var(--chart-pending)",
      icon: <Clock3 className="size-3.5" />,
    },
    {
      key: "rejected",
      label: m.status.rejected,
      value: rejected,
      color: "var(--chart-rejected)",
      icon: <CircleX className="size-3.5" />,
    },
  ];

  const productGroups = groupPrices(rows, (row) => row.form_title);

  const queue = rows.filter((row) => row.status === "pending").slice(0, 5);
  const emailRows = (logs.data ?? []).slice(0, 5);
  const formatChartLabel = (label: string) => {
    const date = new Date(`${label}T12:00:00`);
    if (Number.isNaN(date.getTime())) return label;
    return new Intl.DateTimeFormat(locale === "sq" ? "sq-AL" : "en-GB", {
      day: "2-digit",
      month: "short",
    }).format(date);
  };

  return (
    <section aria-labelledby="analytics-title" className="flex flex-col gap-6">
      <PageHeader
        id="analytics-title"
        title={ao.title}
        description={ao.subtitle}
        bordered={false}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/admin/submissions">{ao.open_queue}</Link>
            </Button>
            <Button asChild>
              <Link to="/admin/forms">
                <PencilLine aria-hidden="true" className="size-4" />
                {ao.edit_form}
              </Link>
            </Button>
          </>
        }
      />

      <KpiStrip items={kpis} />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-8" padding={6}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-sm font-semibold text-text-primary">{chartTitle}</h2>
              <p className="text-xs text-text-secondary">{chartSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={mode} onValueChange={(value) => setMode(value === "count" ? "count" : "volume")}>
                <TabsList>
                  <TabsTrigger value="volume">
                    {ao.mode_volume}
                    {currencySymbol ? ` (${currencySymbol})` : ""}
                  </TabsTrigger>
                  <TabsTrigger value="count">{ao.mode_count}</TabsTrigger>
                </TabsList>
              </Tabs>
              <Tabs
                value={String(range)}
                onValueChange={(value) => setRange(value === "14" ? 14 : value === "365" ? 365 : 30)}
              >
                <TabsList>
                  <TabsTrigger value="14">14D</TabsTrigger>
                  <TabsTrigger value="30">30D</TabsTrigger>
                  <TabsTrigger value="365">{m.admin.forms.filters.all}</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          <AreaChart
            points={chartPoints}
            formatY={mode === "volume" ? (value) => money((value / 100).toFixed(2)) : (value) => String(value)}
            secondaryFormatY={(value) => money((value / 100).toFixed(2))}
            formatX={formatChartLabel}
            ariaLabel={`${chartTitle}: ${mode === "volume" ? ao.legend_submitted : ao.mode_count}, ${ao.legend_approved}`}
            emptyText={m.charts.no_activity}
            referenceValue={mode === "volume" ? avgMinor : undefined}
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 text-xs text-text-secondary">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-xs bg-chart-series" />
                {ao.legend_submitted}
              </span>
              {mode === "volume" ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-xs bg-chart-approved" />
                    {ao.legend_approved}
                  </span>
                  <span className="font-mono tabular-nums">
                    {ao.legend_avg}: {money((avgMinor / 100).toFixed(2))}
                  </span>
                </>
              ) : null}
            </div>
            <span className="font-mono text-[11px] tabular-nums">{ao.active_days(activeDays)}</span>
          </div>
        </Card>

        <Card className="min-w-0 lg:col-span-4" padding={6}>
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-text-primary">{ao.mix_title}</h2>
            <p className="text-xs text-text-secondary">{ao.mix_sub}</p>
          </div>
          <DonutChart
            segments={donutSegments}
            centerValue={`${approvalRate}%`}
            centerLabel={ao.mix_center}
            ariaLabel={statusBarAriaLabel(m, counts)}
            className="mt-2"
          />
          <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4">
            <p className="text-[11px] font-semibold text-text-secondary">{ao.product_title}</p>
            {productGroups.length === 0 ? (
              <p className="text-sm text-text-secondary">{m.charts.no_lines}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {productGroups.map((group) => {
                  const pct = totalMinor && totalMinor > 0 ? Math.round((group.totalMinor / totalMinor) * 100) : 0;
                  return (
                    <li key={group.key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-text-primary">{group.key}</span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-secondary">
                          {pct}% · {money((group.totalMinor / 100).toFixed(2))}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-inset">
                        <div className="h-full rounded-full bg-chart-series" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-surface shadow-card">
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-sm font-semibold text-text-primary">{ao.queue_title}</h2>
              <p className="text-xs text-text-secondary">{ao.queue_hint}</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/submissions">
                {ao.view_all}
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          </div>
          {queue.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-text-secondary">{ao.queue_empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {queue.map((row) => (
                <li key={row.id}>
                  <Link
                    to={`/admin/submissions/${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5 transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-visible:outline-(length:--width-focus-ring) focus-visible:-outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-medium tabular-nums text-text-primary">{row.reference_code}</span>
                        <span aria-hidden="true" className="text-text-muted">·</span>
                        <span className="truncate font-medium text-text-primary">{row.owner_name || row.owner_email}</span>
                      </span>
                      <span className="truncate text-xs text-text-secondary">
                        {row.form_title} · {formatDate(row.created_at)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-text-primary">
                      {money(row.calculated_price)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex min-w-0 flex-col rounded-xl border border-border bg-surface shadow-card">
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-sm font-semibold text-text-primary">{ao.emails_title}</h2>
              <p className="text-xs text-text-secondary">{ao.emails_hint}</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/emails">
                {ao.templates}
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
          </div>
          {logs.isPending ? (
            <p className="px-5 py-8 text-center text-xs text-text-secondary">{m.admin.screens.emails.loading}</p>
          ) : logs.isError ? (
            <div className="px-5 py-4">
              <Alert>{m.admin.screens.emails.error}</Alert>
            </div>
          ) : emailRows.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-text-secondary">{ao.emails_empty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {emailRows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs">
                  <span className="flex min-w-0 items-center gap-3">
                    <Mail aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate font-medium text-text-primary">{row.subject}</span>
                      <span className="truncate font-mono text-text-secondary">
                        {row.recipient_email || ao.unknown_recipient}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-muted">
                    {formatDate(row.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
