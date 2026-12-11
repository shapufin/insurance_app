import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowUpRight, FileText } from "lucide-react";
import type { components } from "../../types/api";
import { api } from "../../lib/api";
import { countByStatus } from "../../lib/aggregate";
import { useDateTime } from "../../lib/useDateTime";
import { useMessages } from "../../lib/locale";
import { useMoney } from "../../lib/useMoney";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { queryKeys } from "../../lib/queryKeys";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { KpiStrip, type KpiItem } from "../../components/ui/KpiStrip";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../auth/AuthProvider";
import { SubmissionStatus } from "../submissions/SubmissionStatus";

type SubmissionOut = components["schemas"]["SubmissionOut"];
type PublishedFormPageOut = components["schemas"]["PublishedFormPageOut"];

// The mockup welcome hero: one card leads the screen, eyebrow, display headline,
// quiet subtitle, single action on the right.
function OverviewHero({ firstName }: { firstName: string }) {
  const m = useMessages();
  const { data: siteConfig } = useSiteConfig();
  const brand = siteConfig?.site_name || m.appName;
  const headline = siteConfig?.portal_headline?.trim()
    ? siteConfig.portal_headline
    : `${m.user_overview.welcome}${firstName ? ` ${firstName}` : ""}`;
  const subtitle = siteConfig?.portal_description?.trim() || m.user_overview.subtitle;

  return (
    <Card>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 max-w-2xl flex-col gap-2">
          <p className="text-xs font-medium text-action-primary">
            {brand} · {m.crumb.user_overview}
          </p>
          <h1
            id="overview-title"
            className="font-display text-2xl font-semibold tracking-tight text-text-primary"
          >
            {headline}
          </h1>
          <p className="text-sm text-text-secondary">{subtitle}</p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/forms">{m.nav.newSubmission}</Link>
        </Button>
      </div>
    </Card>
  );
}

export function OverviewPage() {
  const m = useMessages();
  const formatDate = useDateTime();
  const { user } = useAuth();
  const money = useMoney();
  const query = useQuery({
    queryKey: queryKeys.submissions("own"),
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=own"),
  });
  const formsQuery = useQuery({
    queryKey: queryKeys.portalForms(1),
    queryFn: () => api<PublishedFormPageOut>("/api/forms?limit=50&offset=0"),
  });
  const firstName = user?.full_name.trim().split(/\s+/)[0] ?? "";

  if (query.isPending) {
    return (
      <section className="flex flex-col gap-8" aria-label={m.crumb.user_overview}>
        <Skeleton className="h-36 rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
        <Skeleton className="h-72 rounded-lg" />
      </section>
    );
  }
  if (query.isError) {
    return (
      <section aria-labelledby="overview-title" className="flex flex-col gap-6">
        <OverviewHero firstName={firstName} />
        <Alert>{m.list.error}</Alert>
      </section>
    );
  }

  const rows = query.data;
  const counts = countByStatus(rows);
  const approved = counts.approved ?? 0;
  const kpis: KpiItem[] = [
    { label: m.user_overview.kpi_submissions, value: rows.length },
    { label: m.user_overview.kpi_approved, value: approved, tone: "success" },
    { label: m.user_overview.kpi_available_forms, value: formsQuery.data?.items.length ?? 0 },
  ];

  return (
    <section aria-labelledby="overview-title" className="flex flex-col gap-6">
      <OverviewHero firstName={firstName} />

      <KpiStrip items={kpis} className="lg:grid-cols-3" />

      <Card>
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-title" className="text-sm font-semibold text-text-primary">{m.user_overview.recent_title}</h2>
          <Button asChild variant="ghost" size="sm">
            <Link to="/submissions">
              {m.common.view_all}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </Button>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            bare
            icon={FileText}
            title={m.user_overview.empty_title}
            body={m.user_overview.subtitle}
            action={<Button asChild><Link to="/forms">{m.user_overview.empty_cta}</Link></Button>}
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {rows.slice(0, 6).map((row) => (
              <li key={row.id}>
                <Link
                  to={`/submissions/${row.id}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-visible:outline-(length:--width-focus-ring) focus-visible:-outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-mono text-sm font-medium tabular-nums text-text-primary">{row.reference_code}</span>
                    <span className="text-xs text-text-secondary">{formatDate(row.created_at)}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-4">
                    <SubmissionStatus status={row.status} />
                    <span className="font-mono text-sm tabular-nums text-text-primary">{money(row.calculated_price)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
