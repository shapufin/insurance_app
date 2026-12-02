import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, CircleCheck, CircleX, Clock, Inbox } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime, formatMoney } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";

type SubmissionOut = components["schemas"]["SubmissionOut"];

const PAGE_SIZE = 50;

const statusText: Record<string, string> = {
  pending: sq.status.pending,
  approved: sq.status.approved,
  rejected: sq.status.rejected,
};

// Status is carried by icon plus words. A rejection takes the error tone, pending the warning tone.
function SubmissionStatus({ status }: { status: string }) {
  const tone = status === "approved" ? "success" : status === "rejected" ? "error" : "warning";
  const Icon = status === "approved" ? CircleCheck : status === "rejected" ? CircleX : Clock;
  return <StatusChip tone={tone} icon={Icon}>{statusText[status] ?? status}</StatusChip>;
}

// The admin table. Page size is 50. The server returns one extra row to learn whether a next page exists.
export function AdminSubmissionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const query = useQuery({
    queryKey: queryKeys.adminSubmissions(page),
    queryFn: () =>
      api<SubmissionOut[]>(
        `/api/submissions?scope=all&limit=${PAGE_SIZE + 1}&offset=${(page - 1) * PAGE_SIZE}`,
      ),
    placeholderData: (previous) => previous,
  });

  const goTo = (next: number) => {
    setSearchParams(next <= 1 ? {} : { page: String(next) });
  };

  return (
    <section aria-labelledby="submissions-title" className="flex flex-col gap-6">
      <PageHeader id="submissions-title" title={sq.admin.submissions.title} description={sq.admin.submissions.subtitle} />

      {query.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{sq.admin.submissions.loading}</p>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-11" />
            <Skeleton className="h-11" />
            <Skeleton className="h-11" />
          </div>
        </div>
      ) : null}
      {query.isError ? <Alert>{sq.admin.submissions.error}</Alert> : null}

      {query.isSuccess && query.data.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={sq.admin.submissions.empty}
          body={sq.admin.submissions.emptyHint}
          action={
            <Button asChild>
              <Link to="/admin/form">{sq.admin.submissions.emptyAction}</Link>
            </Button>
          }
        />
      ) : null}

      {query.isSuccess && query.data.length > 0 ? (
        <>
          <Table className="min-w-88">
            <THead>
              <Th>{sq.admin.submissions.columns.reference}</Th>
              <Th>{sq.admin.submissions.columns.status}</Th>
              <Th numeric>{sq.admin.submissions.columns.price}</Th>
              <Th numeric aria-sort="descending" className="hidden md:table-cell">
                <span className="inline-flex items-center gap-1">
                  {sq.admin.submissions.columns.created}
                  <ArrowDown aria-hidden={true} className="size-3.5" />
                </span>
              </Th>
            </THead>
            <TBody>
              {query.data.slice(0, PAGE_SIZE).map((row) => (
                <Tr key={row.id}>
                  <Td>
                    <Link
                      to={`/admin/submissions/${row.id}`}
                      className="font-mono text-sm tabular-nums text-text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                      {row.reference_code}
                    </Link>
                  </Td>
                  <Td>
                    <SubmissionStatus status={row.status} />
                  </Td>
                  <Td numeric>{formatMoney(row.calculated_price)}</Td>
                  <Td numeric className="hidden text-text-secondary md:table-cell">
                    {formatDateTime(row.created_at)}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <nav aria-label={sq.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
            <Button variant="secondary" disabled={page <= 1} onClick={() => goTo(page - 1)}>
              {sq.admin.submissions.newer}
            </Button>
            <p className="text-sm text-text-secondary">{sq.admin.submissions.page(page)}</p>
            <Button
              variant="secondary"
              disabled={query.data.length <= PAGE_SIZE}
              onClick={() => goTo(page + 1)}
            >
              {sq.admin.submissions.older}
            </Button>
          </nav>
        </>
      ) : null}
    </section>
  );
}

export function AdminSubmissionDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const query = useQuery({
    queryKey: queryKeys.adminSubmission(id),
    enabled: Number.isInteger(id) && id > 0,
    queryFn: () => api<SubmissionOut>(`/api/submissions/${id}`),
    retry: false,
  });

  if (query.isPending) {
    return <p className="text-sm text-text-secondary">{sq.admin.submissions.detail.loading}</p>;
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <Alert>{notFound ? sq.admin.submissions.detail.notFound : sq.admin.submissions.detail.error}</Alert>;
  }

  const row = query.data;
  const d = sq.admin.submissions.detail;
  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/admin/submissions"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <ArrowLeft aria-hidden={true} className="size-4 shrink-0" />
        {d.back}
      </Link>
      <PageHeader
        title={row.reference_code}
        description={formatDateTime(row.created_at)}
      />

      <dl className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <dt className="text-sm text-text-secondary">{d.price}</dt>
          <dd className="font-display text-6xl font-semibold tabular-nums leading-none text-text-primary">
            {formatMoney(row.calculated_price)}
          </dd>
        </Card>
        <Card>
          <dt className="text-sm text-text-secondary">{d.status}</dt>
          <dd className="text-3xl">
            <SubmissionStatus status={row.status} />
          </dd>
        </Card>
      </dl>

      <section aria-labelledby="values-title" className="flex flex-col gap-3">
        <h2 id="values-title" className="text-base font-semibold text-text-primary">
          {d.values}
        </h2>
        <Card>
          <dl className="grid gap-3">
            {Object.entries(row.values).map(([key, value]) => (
              <div key={key} className="grid gap-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:gap-4">
                <dt className="break-all text-sm text-text-secondary">{key}</dt>
                <dd className="break-words text-sm text-text-primary">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>

      <section aria-labelledby="breakdown-title" className="flex flex-col gap-3">
        <h2 id="breakdown-title" className="text-base font-semibold text-text-primary">
          {d.breakdown}
        </h2>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface shadow-card">
          {row.price_breakdown.map((line, index) => (
            <li key={index} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
              <span className="text-text-primary">
                {d.kinds[line.kind as keyof typeof d.kinds] ?? line.kind}
                {" · "}
                {line.selection === "Included" ? d.included : line.selection}
              </span>
              <span className="font-mono tabular-nums text-text-primary">{formatMoney(line.amount)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="notes-title" className="flex flex-col gap-3">
        <h2 id="notes-title" className="text-base font-semibold text-text-primary">
          {d.notes}
        </h2>
        <Card>
          <p className="text-sm text-text-secondary">{row.admin_notes ? row.admin_notes : d.noNotes}</p>
        </Card>
      </section>
    </article>
  );
}
