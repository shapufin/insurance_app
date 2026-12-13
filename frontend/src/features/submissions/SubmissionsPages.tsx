import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError } from "../../lib/api";
import { useDateTime } from "../../lib/useDateTime";
import { useMoney } from "../../lib/useMoney";
import { queryKeys } from "../../lib/queryKeys";
import { useLocale, useMessages } from "../../lib/locale";
import { ArrowLeft, FileText, Printer } from "lucide-react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Table, TBody, Td, THead, Th, Tr } from "../../components/ui/Table";
import { SubmissionStatus } from "./SubmissionStatus";
import { submissionFieldRows } from "./SubmissionFieldValue";
import { quotePdfUrl } from "./quotePdf";
import { AnswerList } from "./answers/AnswerList";
import { ConsentEvidenceList } from "./answers/ConsentEvidenceList";
import { PriceBreakdownList } from "./answers/PriceBreakdownList";

type SubmissionOut = components["schemas"]["SubmissionOut"];

const PAGE_SIZE = 50;

// A submission is priced once its stored total is a positive amount. Until then
// there is no quote to render, so the download stays disabled.
export function isPriced(price: string | null | undefined): boolean {
  if (!price) return false;
  const amount = Number(price);
  return Number.isFinite(amount) && amount > 0;
}

export function SubmissionsListPage() {
  const m = useMessages();
  const [locale] = useLocale();
  const formatDate = useDateTime();
  const money = useMoney();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const query = useQuery({
    queryKey: queryKeys.submissionsPage("own", page),
    queryFn: () =>
      api<SubmissionOut[]>(
        `/api/submissions?scope=own&limit=${PAGE_SIZE + 1}&offset=${(page - 1) * PAGE_SIZE}`,
      ),
    placeholderData: (previous) => previous,
  });

  if (query.isPending) {
    return <p className="text-sm text-text-secondary">{m.list.loading}</p>;
  }
  if (query.isError) {
    return <Alert>{m.list.error}</Alert>;
  }

  const rows = query.data;
  const visible = rows.slice(0, PAGE_SIZE);
  const showPagination = page > 1 || rows.length > PAGE_SIZE;
  const goTo = (next: number) => {
    setSearchParams(next <= 1 ? {} : { page: String(next) });
  };

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={m.list.title}
        description={m.list.subtitle}
        bordered={false}
        actions={
          <Button asChild>
            <Link to="/forms">
              <FileText aria-hidden="true" className="size-4" />
              {m.nav.newSubmission}
            </Link>
          </Button>
        }
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={m.list.empty}
          body={m.user_overview.subtitle}
          action={
            <Button asChild>
              <Link to="/forms">{m.list.emptyAction}</Link>
            </Button>
          }
        />
      ) : (
        <Table className="min-w-0 sm:min-w-xl">
          <THead className="hidden sm:table-row">
            <Th>{m.table.reference}</Th>
            <Th>{m.table.product}</Th>
            <Th>{m.table.status}</Th>
            <Th numeric>{m.table.premium}</Th>
            <Th>{m.table.submitted}</Th>
            <Th className="text-end">PDF</Th>
          </THead>
          <TBody className="text-sm">
            {visible.map((row) => (
              <Tr key={`${row.id}-mobile`} className="sm:hidden">
                <Td colSpan={6}>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <Link to={`/submissions/${row.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">{row.reference_code}</Link>
                        <span className="break-words text-xs text-text-secondary">{row.form_title}</span>
                      </div>
                      <SubmissionStatus status={row.status} />
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-sm">
                      <div><dt className="text-xs text-text-secondary">{m.table.premium}</dt><dd className="font-mono tabular-nums">{money(row.calculated_price)}</dd></div>
                      <div><dt className="text-xs text-text-secondary">{m.table.submitted}</dt><dd className="font-mono tabular-nums">{formatDate(row.created_at)}</dd></div>
                    </dl>
                    {isPriced(row.calculated_price) ? (
                      <Button asChild variant="ghost" size="sm">
                        <a href={quotePdfUrl(row.id, locale)} target="_blank" rel="noreferrer">
                          <Printer aria-hidden="true" className="size-3.5" />
                          {m.table.quotePdf}
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </Td>
              </Tr>
            ))}
            {visible.map((row) => (
              <Tr key={row.id} className="hidden sm:table-row">
                <Td><Link to={`/submissions/${row.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">{row.reference_code}</Link></Td>
                <Td>{row.form_title}</Td>
                <Td><SubmissionStatus status={row.status} /></Td>
                <Td numeric>{money(row.calculated_price)}</Td>
                <Td className="font-mono tabular-nums">{formatDate(row.created_at)}</Td>
                <Td className="text-end">
                  {isPriced(row.calculated_price) ? (
                    <Button asChild variant="ghost" size="sm">
                      <a href={quotePdfUrl(row.id, locale)} target="_blank" rel="noreferrer">
                        <Printer aria-hidden="true" className="size-3.5" />
                        {m.table.quotePdf}
                      </a>
                    </Button>
                  ) : (
                    <span className="text-xs text-text-muted">—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
      {showPagination ? (
        <nav aria-label={m.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
            {m.admin.submissions.newer}
          </Button>
          <p className="text-sm text-text-secondary">{m.admin.submissions.page(page)}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={rows.length <= PAGE_SIZE}
            onClick={() => goTo(page + 1)}
          >
            {m.admin.submissions.older}
          </Button>
        </nav>
      ) : null}
    </section>
  );
}

export function SubmissionDetailPage() {
  const m = useMessages();
  const [locale] = useLocale();
  const formatDate = useDateTime();
  const money = useMoney();
  const params = useParams();
  const id = Number(params.id);
  const query = useQuery({
    queryKey: queryKeys.submission(id),
    enabled: Number.isInteger(id) && id > 0,
    queryFn: () => api<SubmissionOut>(`/api/submissions/${id}`),
    retry: false,
  });

  if (query.isPending) {
    return <p className="text-sm text-text-secondary">{m.detail.loading}</p>;
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <Alert>{notFound ? m.detail.notFound : m.detail.error}</Alert>;
  }

  const submission = query.data;
  const { annualPremium } = m.admin.submissions.detail;
  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/submissions"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        {m.detail.back}
      </Link>
      <header className="flex flex-col gap-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 break-words font-mono text-2xl font-semibold tracking-tight tabular-nums text-text-primary">
            {submission.reference_code}
          </h1>
          <SubmissionStatus status={submission.status} />
        </div>
        <p className="text-sm text-text-secondary">
          {submission.form_title} · {m.admin.form.version(submission.schema_version)} · {formatDate(submission.created_at)}
        </p>
      </header>

      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-text-secondary">{annualPremium}</span>
        <span className="font-mono text-2xl font-semibold tabular-nums text-action-primary">
          {money(submission.calculated_price)}
        </span>
      </p>

      {isPriced(submission.calculated_price) ? (
        <Button asChild variant="secondary" size="sm" className="w-fit">
          <a href={quotePdfUrl(submission.id, locale)} target="_blank" rel="noreferrer">
            {m.detail.quotePdf}
          </a>
        </Button>
      ) : (
        <Button variant="secondary" size="sm" className="w-fit" disabled>
          {m.detail.quotePdf}
        </Button>
      )}

      <section className="flex flex-col gap-3" aria-label={m.detail.values}>
        <h2 className="text-sm font-semibold text-text-primary">{m.detail.values}</h2>
        <AnswerList
          rows={submissionFieldRows(submission, locale)}
          emptyText={m.detail.emptyValue}
          signatureAlt={m.detail.signatureAlt}
          downloadAttachment={m.detail.downloadAttachment}
        />
      </section>

      {(submission.consent_evidence ?? []).length > 0 ? (
        <Card header={{ title: m.detail.consentEvidence }}>
          <ConsentEvidenceList evidence={submission.consent_evidence ?? []} />
        </Card>
      ) : null}

      {submission.price_breakdown.length > 0 ? (
        <Card header={{ title: m.admin.submissions.detail.breakdown }}>
          <PriceBreakdownList lines={submission.price_breakdown} />
        </Card>
      ) : null}
    </article>
  );
}
