import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, Inbox, Trash2, X } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { useMoney } from "../../../lib/useMoney";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { IconButton } from "../../../components/ui/IconButton";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { TextareaField } from "../../../components/ui/TextareaField";
import { SubmissionStatus } from "../../submissions/SubmissionStatus";

type SubmissionOut = components["schemas"]["SubmissionOut"];
type ApprovalEmailDeliveryOut = components["schemas"]["ApprovalEmailDeliveryOut"];

const PAGE_SIZE = 50;
const d = sq.admin.submissions.detail;

function invalidateSubmission(
  queryClient: ReturnType<typeof useQueryClient>,
  id: number,
) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminSubmission(id) });
  void queryClient.invalidateQueries({ queryKey: ["admin", "submissions"] });
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminRecent });
}

// The admin table. Page size is 50. The server returns one extra row to learn whether a next page exists.
export function AdminSubmissionsPage() {
  const money = useMoney();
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

  const openRow = (id: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("submission", String(id));
    setSearchParams(next);
  };

  return (
    <section aria-labelledby="submissions-title" className="flex flex-col gap-6">
      <PageHeader id="submissions-title" title={sq.admin.submissions.title} description={sq.admin.submissions.subtitle} />

      {query.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{sq.admin.submissions.loading}</p>
          <Table className="min-w-88">
            <TBody>
              {[0, 1, 2].map((row) => (
                <Tr key={row}>
                  <Td><Skeleton className="h-4 w-24" /></Td>
                  <Td><Skeleton className="h-4 w-20" /></Td>
                  <Td numeric><Skeleton className="h-4 w-16" /></Td>
                  <Td numeric className="hidden md:table-cell"><Skeleton className="h-4 w-28" /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}
      {query.isError ? <Alert>{sq.admin.submissions.error}</Alert> : null}

      {query.isSuccess && query.data.length === 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <EmptyState
            bare
            icon={Inbox}
            title={sq.admin.submissions.empty}
            body={sq.admin.submissions.emptyHint}
            action={
              <Button asChild>
                <Link to="/admin/forms">{sq.admin.submissions.emptyAction}</Link>
              </Button>
            }
          />
        </div>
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
                    <button
                      type="button"
                      onClick={() => openRow(row.id)}
                      aria-haspopup="dialog"
                      className="font-mono text-sm tabular-nums text-text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                      {row.reference_code}
                    </button>
                  </Td>
                  <Td>
                    <SubmissionStatus status={row.status} />
                  </Td>
                  <Td numeric>{money(row.calculated_price)}</Td>
                  <Td numeric className="hidden text-text-secondary md:table-cell">
                    {formatDateTime(row.created_at)}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <nav aria-label={sq.admin.submissions.page(page)} className="flex items-center justify-between gap-3">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
              {sq.admin.submissions.newer}
            </Button>
            <p className="text-sm text-text-secondary">{sq.admin.submissions.page(page)}</p>
            <Button
              variant="secondary"
              size="sm"
              disabled={query.data.length <= PAGE_SIZE}
              onClick={() => goTo(page + 1)}
            >
              {sq.admin.submissions.older}
            </Button>
          </nav>
        </>
      ) : null}

      <SubmissionModal />
    </section>
  );
}

function useSubmissionQuery(id: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.adminSubmission(id),
    enabled: enabled && Number.isInteger(id) && id > 0,
    queryFn: () => api<SubmissionOut>(`/api/submissions/${id}`),
    retry: false,
  });
}

function SubmissionModal() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get("submission");
  const id = Number(raw);
  const enabled = raw !== null && Number.isInteger(id) && id > 0;
  const query = useSubmissionQuery(id, enabled);

  const close = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("submission");
    setSearchParams(next, { replace: true });
  };

  return (
    <Dialog.Root
      open={enabled}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Content size="wide">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
          <Dialog.Title asChild>
            <h2 className="truncate font-mono text-lg font-semibold tracking-tight text-text-primary sm:text-xl">
              {query.data?.reference_code ?? sq.admin.submissions.title}
            </h2>
          </Dialog.Title>
          {query.data ? <SubmissionStatus status={query.data.status} /> : null}
          </div>
          <Dialog.Close asChild>
            <IconButton
              label={d.close}
              icon={<X aria-hidden={true} className="size-4" />}
            />
          </Dialog.Close>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {query.isPending ? (
            <p className="p-6 text-sm text-text-secondary">{d.loading}</p>
          ) : query.isError ? (
            <div className="p-6">
              <Alert>
                {query.error instanceof ApiError && query.error.status === 404 ? d.notFound : d.error}
              </Alert>
            </div>
          ) : query.data ? (
            <SubmissionDetailPanel row={query.data} onDeleted={close} inDialog />
          ) : null}
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}

export function AdminSubmissionDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const query = useSubmissionQuery(id, true);

  if (query.isPending) {
    return <p className="text-sm text-text-secondary">{d.loading}</p>;
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <Alert>{notFound ? d.notFound : d.error}</Alert>;
  }

  return (
    <article className="flex flex-col gap-6">
      <Link
        to="/admin/submissions"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-(length:--width-focus-ring) focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <ArrowLeft aria-hidden={true} className="size-4 shrink-0" />
        {d.back}
      </Link>
      <h1 className="font-mono text-xl font-semibold tracking-tight text-text-primary">
        {query.data.reference_code}
      </h1>
      <SubmissionDetailPanel row={query.data} />
    </article>
  );
}

function SubmissionDetailPanel({
  row,
  onDeleted,
  inDialog = false,
}: {
  row: SubmissionOut;
  onDeleted?: () => void;
  inDialog?: boolean;
}) {
  const money = useMoney();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(row.admin_notes ?? "");
  const [message, setMessage] = useState<{ tone: "status" | "error"; text: string } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [resendOpen, setResendOpen] = useState(false);

  useEffect(() => {
    setNotes(row.admin_notes ?? "");
  }, [row.id, row.admin_notes]);

  const review = useMutation({
    mutationFn: (body: { status?: "approved" | "rejected"; admin_notes?: string }) =>
      api<SubmissionOut>(`/api/admin/submissions/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(queryKeys.adminSubmission(row.id), updated);
      invalidateSubmission(queryClient, row.id);
      if (variables.status === "approved") setMessage({ tone: "status", text: d.approvedDone });
      else if (variables.status === "rejected") setMessage({ tone: "status", text: d.rejectedDone });
      else setMessage({ tone: "status", text: d.notesSaved });
    },
    onError: (err) =>
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : d.reviewError }),
  });

  const remove = useMutation({
    mutationFn: () =>
      api<{ deleted: boolean }>(`/api/admin/submissions/${row.id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidateSubmission(queryClient, row.id);
      setDeleteOpen(false);
      onDeleted?.();
    },
    onError: (err) =>
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : d.deleteError }),
  });

  const resend = useMutation({
    mutationFn: () =>
      api<ApprovalEmailDeliveryOut>(
        `/api/admin/submissions/${row.id}/approval-email/resend`,
        { method: "POST", body: "{}" },
      ),
    onSuccess: (delivery) => {
      setResendOpen(false);
      invalidateSubmission(queryClient, row.id);
      if (delivery.status === "failed") {
        setMessage({ tone: "error", text: d.deliveryFailed(delivery.error_message || d.resendError) });
      } else if (delivery.status === "captured") {
        setMessage({ tone: "status", text: d.deliveryCaptured });
      } else {
        setMessage({ tone: "status", text: d.deliverySent });
      }
    },
    onError: (err) =>
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : d.resendError }),
  });

  const pending = row.status === "pending";
  const approved = row.status === "approved";
  const busy = review.isPending || remove.isPending || resend.isPending;

  const fieldRows =
    row.field_values && row.field_values.length > 0
      ? row.field_values
      : Object.entries(row.values).map(([key, value]) => ({
          key,
          label: key,
          field_type: "text",
          value,
          display_value: String(value),
        }));

  return (
    <div className={inDialog ? "flex min-h-0 flex-1 flex-col" : "flex flex-col gap-5"}>
      <div data-testid={inDialog ? "submission-scroll-region" : undefined} className={inDialog ? "min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" : "flex flex-col gap-5"}>
        <Card fill={!inDialog} header={{ title: d.applicant }}>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.owner}</span>
              <span className="break-words text-text-primary">{row.owner_name || row.owner_email}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">Email</span>
              <span className="break-all font-mono text-text-primary">{row.owner_email}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.formTitle}</span>
              <span className="break-words text-text-primary">{row.form_title}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.version}</span>
              <span className="text-text-primary">{sq.admin.form.version(row.schema_version)}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.submittedAt}</span>
              <span className="text-text-primary">{formatDateTime(row.created_at)}</span>
            </p>
          </div>
        </Card>

        <Card fill={!inDialog} header={{ title: d.answersAndPrice }}>
          <div className="flex flex-col gap-5">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-sm text-text-secondary">{d.annualPremium}</span>
              <span className="font-mono text-2xl font-semibold text-action-primary">
                {money(row.calculated_price)}
              </span>
            </p>
            <section className="flex flex-col gap-3" aria-label={d.values}>
              <h3 className="text-sm font-semibold text-text-primary">{d.values}</h3>
              <dl className="flex flex-col gap-3">
                {fieldRows.map((field, index) => (
                  <div key={`${field.key}-${index}`} className="grid grid-cols-12 gap-x-4">
                    <dt className="col-span-12 min-w-0 break-words text-sm text-text-secondary sm:col-span-5">
                      {field.label}
                    </dt>
                    <dd className="col-span-12 min-w-0 break-words text-sm text-text-primary sm:col-span-7">
                      {field.display_value || String(field.value ?? "") || d.emptyValue}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="flex flex-col gap-3 border-t border-border pt-4" aria-label={d.breakdown}>
              <h3 className="text-sm font-semibold text-text-primary">{d.breakdown}</h3>
              <ul className="flex flex-col divide-y divide-border">
                {row.price_breakdown.map((line, index) => (
                  <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                    <span className="text-text-primary">
                      {line.kind === "base" ? d.kinds.option : d.kinds[line.kind as keyof typeof d.kinds] ?? line.kind}
                      {" · "}
                      {line.selection === "Included" ? d.included : line.selection}
                    </span>
                    <span className="font-mono tabular-nums text-text-primary">{money(line.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </Card>

        <Card fill={!inDialog} header={{ title: d.reviewTitle }}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 border-b border-border pb-3">
              <span className="text-sm font-medium text-text-primary">{d.notes}</span>
              <p className="break-words text-sm text-text-secondary">
                {row.admin_notes?.trim() ? row.admin_notes : d.noNotes}
              </p>
            </div>
            <TextareaField
              label={d.notesLabel}
              hint={d.notesHint}
              value={notes}
              rows={4}
              maxLength={2000}
              disabled={busy}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
        </Card>
      </div>

      <footer data-testid={inDialog ? "submission-persistent-actions" : undefined} className={inDialog ? "flex shrink-0 flex-col gap-3 border-t border-border bg-surface px-4 py-3 sm:px-6" : "flex flex-col gap-4"}>
        <div className="flex flex-wrap items-center gap-2">
          {pending ? (
            <>
              <Button loading={review.isPending && review.variables?.status === "approved"} disabled={busy}
                onClick={() => review.mutate({ status: "approved" })}>{d.approve}</Button>
              <Button variant="secondary" loading={review.isPending && review.variables?.status === "rejected"} disabled={busy}
                onClick={() => review.mutate({ status: "rejected" })}>{d.reject}</Button>
            </>
          ) : null}
          <Button
            variant="secondary"
            loading={review.isPending && review.variables?.status === undefined}
            disabled={busy || notes === (row.admin_notes ?? "")}
            onClick={() => review.mutate({ admin_notes: notes })}
          >
            {review.isPending ? d.reviewing : d.saveNotes}
          </Button>
          <Button variant="secondary" loading={resend.isPending} disabled={busy || !approved}
            onClick={() => setResendOpen(true)}>{resend.isPending ? d.resending : d.resend}</Button>
          <Button variant="destructive" disabled={busy} onClick={() => setDeleteOpen(true)}>
            <Trash2 aria-hidden="true" className="size-4" />
            {d.delete}
          </Button>
          {!pending ? <span className="text-sm text-text-secondary">{d.reviewPendingOnly}</span> : null}
        </div>
        {message ? message.tone === "error" ? <Alert>{message.text}</Alert> : (
          <p role="status" className="text-sm text-text-primary">{message.text}</p>
        ) : null}
      </footer>

      <Dialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <Dialog.Content>
          <Dialog.Title>{d.deleteTitle}</Dialog.Title>
          <Dialog.Description>{d.deleteBody(row.reference_code)}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={remove.isPending}>
                {d.cancel}
              </Button>
            </Dialog.Close>
            <Button variant="destructive" loading={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? d.deleting : d.deleteConfirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
      <Dialog.Root open={resendOpen} onOpenChange={setResendOpen}>
        <Dialog.Content>
          <Dialog.Title>{d.resendTitle}</Dialog.Title>
          <Dialog.Description>{d.resendBody(row.owner_email)}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={resend.isPending}>{d.cancel}</Button>
            </Dialog.Close>
            <Button loading={resend.isPending} disabled={resend.isPending} onClick={() => resend.mutate()}>
              {resend.isPending ? d.resending : d.resendConfirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}
