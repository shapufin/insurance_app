import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileText } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import type { components } from "../../types/api";
import { api } from "../../lib/api";
import { useLocale, useMessages } from "../../lib/locale";
import { useMoney } from "../../lib/useMoney";
import { queryKeys } from "../../lib/queryKeys";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Skeleton } from "../../components/ui/Skeleton";

type PublishedFormSummaryOut = components["schemas"]["PublishedFormSummaryOut"];

// The portal endpoint already filters retired forms. Keep a defensive guard for cached or
// partially migrated payloads so a retired record can never reach the catalogue.
export type CatalogueForm = PublishedFormSummaryOut & { retired_at?: string | null };

export function isActiveForm(form: CatalogueForm): boolean {
  return !form.retired_at;
}

const PAGE_SIZE = 50;

export function FormsCatalogue({ forms }: { forms: CatalogueForm[] }) {
  const m = useMessages();
  const [locale] = useLocale();
  const money = useMoney();
  const pf = m.portalForms;
  const active = forms.filter(isActiveForm);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {active.map((form) => (
        <Card
          key={form.key}
          padding={5}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
                <span>{pf.baseFee}</span>
                <span className="font-mono font-medium tabular-nums text-text-primary">{money(form.base_fee)}</span>
              </p>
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
            <p className="text-xs font-medium text-text-secondary">
              {pf.versionLabel(form.latest_version)} <span aria-hidden="true">·</span> {pf.fieldCount(form.field_count)}
            </p>
            <h2 className="font-display text-lg font-semibold text-text-primary break-words">
              {((form.translations?.[locale] as { title?: string } | undefined)?.title) || form.title}
            </h2>
            {(((form.translations?.[locale] as { description?: string } | undefined)?.description) || form.description) ? (
              <p className="text-sm text-text-secondary break-words">
                {((form.translations?.[locale] as { description?: string } | undefined)?.description) || form.description}
              </p>
            ) : null}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function PortalFormsPage() {
  const m = useMessages();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const query = useQuery({
    queryKey: queryKeys.portalForms(page),
    queryFn: () =>
      api<components["schemas"]["PublishedFormPageOut"]>(
        `/api/forms?limit=${PAGE_SIZE}&offset=${(page - 1) * PAGE_SIZE}`,
      ),
    placeholderData: (prev) => prev,
  });

  const goToPage = (nextPage: number) => {
    setSearchParams(nextPage <= 1 ? {} : { page: String(nextPage) });
  };

  const pf = m.portalForms;
  const items = query.data?.items ?? [];
  const hasMore = query.data?.has_more ?? false;

  return (
    <section aria-labelledby="portal-forms-title" className="flex flex-col gap-6">
      <PageHeader id="portal-forms-title" title={pf.title} description={pf.subtitle} bordered={false} />

      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">{pf.loading}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-52 rounded-xl" />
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
          <FormsCatalogue forms={items} />

          {page > 1 || hasMore ? (
            <nav aria-label={m.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                {m.admin.submissions.newer}
              </Button>
              <p className="text-sm text-text-secondary">{m.admin.submissions.page(page)}</p>
              <Button variant="secondary" size="sm" disabled={!hasMore} onClick={() => goToPage(page + 1)}>
                {m.admin.submissions.older}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
