import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, FileText } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import type { components } from "../../types/api";
import { api } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { sq } from "../../lib/messages";
import { queryKeys } from "../../lib/queryKeys";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Skeleton } from "../../components/ui/Skeleton";
import { StatusChip } from "../../components/ui/StatusChip";

type PublishedFormPageOut = components["schemas"]["PublishedFormPageOut"];

const PAGE_SIZE = 50;

export function PortalFormsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const query = useQuery({
    queryKey: queryKeys.portalForms(page),
    queryFn: () =>
      api<PublishedFormPageOut>(
        `/api/forms?limit=${PAGE_SIZE}&offset=${(page - 1) * PAGE_SIZE}`,
      ),
    placeholderData: (prev) => prev,
  });

  const goToPage = (nextPage: number) => {
    setSearchParams(nextPage <= 1 ? {} : { page: String(nextPage) });
  };

  const pf = sq.portalForms;
  const items = query.data?.items ?? [];
  const hasMore = query.data?.has_more ?? false;

  return (
    <section aria-labelledby="portal-forms-title" className="flex flex-col gap-8">
      <PageHeader id="portal-forms-title" title={pf.title} description={pf.subtitle} />

      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">{pf.loading}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-44 rounded-lg" />
            ))}
          </div>
        </div>
      ) : null}

      {query.isError ? (
        <Alert>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{pf.error}</span>
            <Button size="sm" variant="secondary" onClick={() => query.refetch()}>
              {pf.retry}
            </Button>
          </div>
        </Alert>
      ) : null}

      {query.isSuccess && items.length === 0 ? (
        <EmptyState icon={FileText} title={pf.emptyTitle} body={pf.emptyBody} />
      ) : null}

      {query.isSuccess && items.length > 0 ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((form) => (
              <Card
                key={form.key}
                padding={5}
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-xs tabular-nums text-text-muted">
                      {pf.versionLabel(form.latest_version)} · {formatDateTime(form.published_at)}
                    </span>
                    <Button asChild size="sm">
                      <Link to={`/forms/${encodeURIComponent(form.key)}`}>
                        {pf.startAction}
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </Link>
                    </Button>
                  </div>
                }
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold text-text-primary break-words">
                        {form.title}
                      </h2>
                      <p className="font-mono text-xs text-text-muted">{form.key}</p>
                    </div>
                    <StatusChip tone="success" icon={CheckCircle2}>
                      {pf.available}
                    </StatusChip>
                  </div>
                  {form.description ? (
                    <p className="text-sm text-text-secondary break-words">{form.description}</p>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>

          {page > 1 || hasMore ? (
            <nav aria-label={sq.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                {sq.admin.submissions.newer}
              </Button>
              <p className="text-sm text-text-secondary">{sq.admin.submissions.page(page)}</p>
              <Button variant="secondary" size="sm" disabled={!hasMore} onClick={() => goToPage(page + 1)}>
                {sq.admin.submissions.older}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
