import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { useMoney } from "../../lib/useMoney";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { ArrowLeft, FileText } from "lucide-react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Table, TBody, Td, THead, Th, Tr } from "../../components/ui/Table";
import { SubmissionStatus } from "./SubmissionStatus";

type SubmissionOut = components["schemas"]["SubmissionOut"];

const PAGE_SIZE = 50;

export function SubmissionsListPage() {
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
    return <p className="text-sm text-text-secondary">{sq.list.loading}</p>;
  }
  if (query.isError) {
    return <Alert>{sq.list.error}</Alert>;
  }

  const rows = query.data;
  const visible = rows.slice(0, PAGE_SIZE);
  const showPagination = page > 1 || rows.length > PAGE_SIZE;
  const goTo = (next: number) => {
    setSearchParams(next <= 1 ? {} : { page: String(next) });
  };

  return (
    <section className="flex flex-col gap-8">
      <PageHeader title={sq.list.title} actions={<Button asChild><Link to="/forms">{sq.nav.newSubmission}</Link></Button>} />

      {visible.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={sq.list.empty}
          body={sq.user_overview.subtitle}
          action={
            <Button asChild>
              <Link to="/forms">{sq.list.emptyAction}</Link>
            </Button>
          }
        />
      ) : (
        <Table className="min-w-0 sm:min-w-xl">
          <THead className="hidden sm:table-row"><Th>{sq.table.reference}</Th><Th>{sq.table.status}</Th><Th numeric>{sq.table.premium}</Th><Th>{sq.table.submitted}</Th></THead>
          <TBody>
            {visible.map((row) => (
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
            {visible.map((row) => (
              <Tr key={row.id} className="hidden sm:table-row">
                <Td><Link to={`/submissions/${row.id}`} className="font-mono font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus-ring">{row.reference_code}</Link></Td>
                <Td><SubmissionStatus status={row.status} /></Td>
                <Td numeric>{money(row.calculated_price)}</Td>
                <Td className="font-mono tabular-nums">{formatDateTime(row.created_at)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
      {showPagination ? (
        <nav aria-label={sq.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
            {sq.admin.submissions.newer}
          </Button>
          <p className="text-sm text-text-secondary">{sq.admin.submissions.page(page)}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={rows.length <= PAGE_SIZE}
            onClick={() => goTo(page + 1)}
          >
            {sq.admin.submissions.older}
          </Button>
        </nav>
      ) : null}
    </section>
  );
}

export function SubmissionDetailPage() {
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
    return <p className="text-sm text-text-secondary">{sq.detail.loading}</p>;
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <Alert>{notFound ? sq.detail.notFound : sq.detail.error}</Alert>;
  }

  const submission = query.data;
  const { annualPremium, breakdown, included, kinds } = sq.admin.submissions.detail;
  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/submissions"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        {sq.detail.back}
      </Link>
      <header className="flex flex-col gap-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 break-words font-mono text-2xl font-semibold tracking-tight tabular-nums text-text-primary">
            {submission.reference_code}
          </h1>
          <SubmissionStatus status={submission.status} />
        </div>
        <p className="text-sm text-text-secondary">
          {submission.form_title} · {sq.admin.form.version(submission.schema_version)} · {formatDateTime(submission.created_at)}
        </p>
      </header>

      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-text-secondary">{annualPremium}</span>
        <span className="font-mono text-2xl font-semibold tabular-nums text-action-primary">
          {money(submission.calculated_price)}
        </span>
      </p>

      <Card header={{ title: sq.detail.values }}>
        <dl className="flex flex-col gap-3">
          {Object.entries(submission.values).map(([key, value]) => (
            <div key={key} className="grid grid-cols-12 gap-x-4 gap-y-1">
              <dt className="col-span-12 min-w-0 break-words text-sm text-text-secondary sm:col-span-5">{key}</dt>
              <dd className="col-span-12 min-w-0 break-words text-sm text-text-primary sm:col-span-7">{String(value)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {submission.price_breakdown.length > 0 ? (
        <Card header={{ title: breakdown }}>
          <ul className="flex flex-col divide-y divide-border">
            {submission.price_breakdown.map((line, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0"
              >
                <span className="min-w-0 break-words text-text-primary">
                  {line.kind === "base" ? kinds.option : kinds[line.kind as keyof typeof kinds] ?? line.kind}
                  {" · "}
                  {line.selection === "Included" ? included : line.selection}
                </span>
                <span className="font-mono tabular-nums text-text-primary">{money(line.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </article>
  );
}
