import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError } from "../../lib/api";
import { formatDateTime, formatMoney } from "../../lib/format";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { FileText } from "lucide-react";
import { Alert } from "../../components/ui/Alert";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";

type SubmissionOut = components["schemas"]["SubmissionOut"];

const statusLabel: Record<string, string> = {
  pending: sq.status.pending,
  approved: sq.status.approved,
  rejected: sq.status.rejected,
};

export function SubmissionsListPage() {
  const query = useQuery({
    queryKey: queryKeys.submissions("own"),
    queryFn: () => api<SubmissionOut[]>("/api/submissions?scope=own"),
  });

  if (query.isPending) {
    return <p className="text-sm text-text-secondary">{sq.list.loading}</p>;
  }
  if (query.isError) {
    return <Alert>{sq.list.error}</Alert>;
  }

  const rows = query.data;
  return (
    <section aria-labelledby="list-title" className="flex flex-col gap-8">
      <PageHeader
        title={sq.list.title}
        actions={
          <Link
            to="/submissions/new"
            className="inline-flex min-h-control items-center rounded-md bg-action-primary px-4 text-sm font-medium text-action-primary-text hover:bg-action-primary-hover active:bg-action-primary-active focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {sq.nav.newSubmission}
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={sq.list.empty}
          body={sq.list.emptyHint}
          action={
            <Link
              to="/submissions/new"
              className="inline-flex min-h-control items-center rounded-md bg-action-primary px-4 text-sm font-medium text-action-primary-text hover:bg-action-primary-hover active:bg-action-primary-active focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {sq.list.emptyAction}
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-card">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                to={`/submissions/${row.id}`}
                className="grid gap-2 p-4 hover:bg-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center sm:gap-6"
              >
                <span className="min-w-0 break-all font-medium text-text-primary">{row.reference_code}</span>
                <span className="text-sm text-text-secondary">{statusLabel[row.status] ?? row.status}</span>
                <span className="text-sm tabular-nums text-text-primary">{formatMoney(row.calculated_price)}</span>
                <span className="text-sm text-text-secondary">{formatDateTime(row.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SubmissionDetailPage() {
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
  return (
    <article className="flex flex-col gap-6">
      <Link to="/" className="text-sm font-medium text-text-secondary underline">
        {sq.detail.back}
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-semibold text-text-primary break-all">
          {submission.reference_code}
        </h1>
        <p className="text-sm text-text-secondary">{formatDateTime(submission.created_at)}</p>
      </header>
      <dl className="grid gap-4 rounded-lg border border-border bg-surface p-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-text-secondary">{sq.detail.status}</dt>
          <dd className="text-base font-medium text-text-primary">
            {statusLabel[submission.status] ?? submission.status}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-text-secondary">{sq.detail.price}</dt>
          <dd className="text-base font-medium tabular-nums text-text-primary">
            {formatMoney(submission.calculated_price)}
          </dd>
        </div>
      </dl>
      <section aria-labelledby="values-title" className="flex flex-col gap-3">
        <h2 id="values-title" className="text-base font-semibold text-text-primary">
          {sq.detail.values}
        </h2>
        <dl className="grid gap-3 rounded-lg border border-border bg-surface p-5">
          {Object.entries(submission.values).map(([key, value]) => (
            <div key={key} className="grid gap-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:gap-4">
              <dt className="break-all text-sm text-text-secondary">{key}</dt>
              <dd className="break-words text-sm text-text-primary">{String(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  );
}
