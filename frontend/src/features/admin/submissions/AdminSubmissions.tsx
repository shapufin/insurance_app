import { useEffect, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, Download, Eye, FileText, Inbox, Printer, Search, Sparkles, Trash2, X } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { useDateTime } from "../../../lib/useDateTime";
import { useMoney } from "../../../lib/useMoney";
import { queryKeys } from "../../../lib/queryKeys";
import { useLocale, useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { IconButton } from "../../../components/ui/IconButton";
import { PageHeader } from "../../../components/ui/PageHeader";
import { SelectField } from "../../../components/ui/SelectField";
import { Skeleton } from "../../../components/ui/Skeleton";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { SegmentedControl, Tabs, TabsList, TabsTrigger } from "../../../components/ui/Tabs";
import { TextareaField } from "../../../components/ui/TextareaField";
import { SubmissionStatus } from "../../submissions/SubmissionStatus";
import {
  SubmissionFieldValue,
  submissionFieldRows,
} from "../../submissions/SubmissionFieldValue";
import { ReviewPdfCertificate } from "./ReviewPdfCertificate";

type SubmissionOut = components["schemas"]["SubmissionOut"];
type ApprovalEmailDeliveryOut = components["schemas"]["ApprovalEmailDeliveryOut"];

// The AI summary route is newer than the committed OpenAPI snapshot, so its shape is declared here.
type SubmissionSummaryOut = {
  submission_id: number;
  summary: string;
};

type SummaryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; text: string }
  | { status: "error"; message: string };

type SummaryQueryLike = {
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  data?: SubmissionSummaryOut;
};

type ReviewToolsMessages = AdminMessages["admin"]["submissions"]["detail"]["reviewTools"];

// Derived view state for the summary query. isFetching (not isPending) drives
// loading so a retry after a failure shows the spinner again, and the error
// branch surfaces the server message with a fix hint; 403 and 404 get their own copy.
export function toSummaryState(
  requested: boolean,
  query: SummaryQueryLike,
  rt: ReviewToolsMessages,
): SummaryState {
  if (!requested) return { status: "idle" };
  if (query.isFetching) return { status: "loading" };
  if (query.isError) {
    if (query.error instanceof ApiError) {
      if (query.error.status === 403) return { status: "error", message: rt.summaryErrorForbidden };
      if (query.error.status === 404) return { status: "error", message: rt.summaryErrorNotFound };
      return { status: "error", message: `${query.error.message} ${rt.summaryErrorFix}` };
    }
    return { status: "error", message: `${rt.summaryError} ${rt.summaryErrorFix}` };
  }
  return { status: "success", text: query.data?.summary ?? "" };
}

export function quotePdfUrl(id: number): string {
  return `/api/submissions/${id}/quote.pdf`;
}

// Presentational review tools: both actions are real buttons/links, keyboard reachable with a visible focus ring.
export function SubmissionReviewTools({
  pdfUrl,
  summary,
  onSummarise,
}: {
  pdfUrl: string;
  summary: SummaryState;
  onSummarise: () => void;
}) {
  const m = useMessages();
  const labels = m.admin.submissions.detail.reviewTools;
  const loading = summary.status === "loading";
  return (
    <section
      aria-label={labels.heading}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          loading={loading}
          onClick={onSummarise}
        >
          <Sparkles aria-hidden="true" className="size-4" />
          {loading ? labels.summarising : labels.summarise}
        </Button>
        <Button variant="secondary" asChild>
          <a href={pdfUrl} target="_blank" rel="noreferrer">
            <FileText aria-hidden="true" className="size-4" />
            {labels.pdf}
          </a>
        </Button>
      </div>
      <div aria-live="polite" className="flex flex-col gap-2">
        {summary.status === "success" ? (
          <div data-testid="submission-summary" className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-text-primary">{labels.summaryTitle}</h3>
            <p className="whitespace-pre-line break-words text-sm text-text-secondary">
              {summary.text}
            </p>
          </div>
        ) : null}
        {summary.status === "error" ? <Alert>{summary.message}</Alert> : null}
      </div>
    </section>
  );
}

function invalidateSubmission(
  queryClient: ReturnType<typeof useQueryClient>,
  id: number,
) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminSubmission(id) });
  void queryClient.invalidateQueries({ queryKey: ["admin", "submissions"] });
  void queryClient.invalidateQueries({ queryKey: queryKeys.adminRecent });
}

// The admin table: filter tabs with counts, search and form filter on one row,
// then a table with applicant and form columns plus a Review action, as in the
// mockup. Page size is 50; the server returns one extra row to learn whether a
// next page exists. Filters apply to the loaded page, which holds every row in
// normal use.
const PAGE_SIZE = 10;

type StatusFilter = "" | "pending" | "approved" | "rejected";

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function AdminSubmissionsPage() {
  const m = useMessages();
  const formatDate = useDateTime();
  const money = useMoney();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const status = (searchParams.get("status") ?? "") as StatusFilter;
  const [query, setQuery] = useState("");
  const [form, setForm] = useState("all");
  const searchId = useId();
  const listing = useQuery({
    queryKey: queryKeys.adminSubmissions(page),
    queryFn: () =>
      api<SubmissionOut[]>(
        `/api/submissions?scope=all&limit=${PAGE_SIZE + 1}&offset=${(page - 1) * PAGE_SIZE}`,
      ),
    placeholderData: (previous) => previous,
  });

  const goTo = (next: number) => {
    const params: Record<string, string> = {};
    if (next > 1) params.page = String(next);
    if (status) params.status = status;
    setSearchParams(params);
  };

  const setStatus = (next: string) => {
    const params: Record<string, string> = {};
    if (page > 1) params.page = String(page);
    if (next) params.status = next;
    setSearchParams(params);
  };

  const openRow = (id: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("submission", String(id));
    setSearchParams(next);
  };

  const rows = listing.data ?? [];
  const counts: Record<StatusFilter, number> = {
    "": rows.length,
    pending: rows.filter((row) => row.status === "pending").length,
    approved: rows.filter((row) => row.status === "approved").length,
    rejected: rows.filter((row) => row.status === "rejected").length,
  };
  const formOptions = [
    { value: "all", label: m.admin.submissions.allForms },
    ...Array.from(new Set(rows.map((row) => row.form_title)))
      .sort((a, b) => a.localeCompare(b))
      .map((title) => ({ value: title, label: title })),
  ];
  const term = query.trim().toLowerCase();
  const visible = rows.slice(0, PAGE_SIZE).filter((row) => {
    if (status && row.status !== status) return false;
    if (form !== "all" && row.form_title !== form) return false;
    if (!term) return true;
    return [row.reference_code, row.owner_name, row.owner_email, row.form_title]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(term));
  });

  const exportCsv = () => {
    const header = [
      m.admin.submissions.columns.reference,
      m.admin.submissions.columns.applicant,
      m.admin.submissions.columns.form,
      m.admin.submissions.columns.status,
      m.admin.submissions.columns.price,
      m.admin.submissions.columns.created,
    ];
    const lines = visible.map((row) =>
      [
        row.reference_code,
        row.owner_name || row.owner_email,
        row.form_title,
        m.status[row.status as keyof typeof m.status] ?? row.status,
        row.calculated_price,
        row.created_at,
      ]
        .map((value) => csvCell(String(value ?? "")))
        .join(","),
    );
    const blob = new Blob([`\ufeff${[header.join(","), ...lines].join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `applications-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="submissions-title" className="flex flex-col gap-4">
      <PageHeader
        id="submissions-title"
        title={m.admin.submissions.title}
        description={m.admin.submissions.subtitle}
        bordered={false}
        actions={
          <Button variant="secondary" className="py-2" onClick={exportCsv} disabled={visible.length === 0}>
            <Download aria-hidden="true" className="size-4" />
            {m.admin.submissions.exportCsv}
          </Button>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <SegmentedControl
          label={m.table.status}
          value={status || "all"}
          onValueChange={(value) => setStatus(value === "all" ? "" : value)}
          options={[
            { value: "all", label: `${m.admin.submissions.filters.all} (${counts[""]})` },
            { value: "pending", label: `${m.admin.submissions.filters.pending} (${counts.pending})` },
            { value: "approved", label: `${m.admin.submissions.filters.approved} (${counts.approved})` },
            { value: "rejected", label: `${m.admin.submissions.filters.rejected} (${counts.rejected})` },
          ]}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label htmlFor={searchId} className="sr-only">
            {m.admin.submissions.searchPlaceholder}
          </label>
          <span className="relative block">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted sm:top-[1.15rem]"
            />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={m.admin.submissions.searchPlaceholder}
              className="h-control w-full min-w-56 rounded-lg border border-border-strong bg-surface px-3 py-1.5 ps-9 pe-3 text-xs text-text-primary placeholder:text-text-muted transition-colors duration-fast ease-standard hover:border-border-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo motion-reduce:transition-none sm:h-control-md sm:w-64"
            />
          </span>
          <div className="w-full sm:w-56">
            <SelectField
              label={m.admin.submissions.formFilter}
              labelSrOnly
              value={form}
              options={formOptions}
              placeholder={m.admin.submissions.allForms}
              onChange={setForm}
              triggerClassName="shadow-none"
            />
          </div>
        </div>
      </div>

      {listing.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{m.admin.submissions.loading}</p>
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
      {listing.isError ? <Alert>{m.admin.submissions.error}</Alert> : null}

      {listing.isSuccess && rows.length === 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <EmptyState
            bare
            icon={Inbox}
            title={m.admin.submissions.empty}
            body={m.admin.submissions.emptyHint}
            action={
              <Button asChild>
                <Link to="/admin/forms">{m.admin.submissions.emptyAction}</Link>
              </Button>
            }
          />
        </div>
      ) : null}

      {listing.isSuccess && rows.length > 0 && visible.length === 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <EmptyState bare icon={Inbox} title={m.admin.submissions.empty} body={m.admin.submissions.emptyHint} />
        </div>
      ) : null}

      {listing.isSuccess && visible.length > 0 ? (
        <div className="mt-2 flex flex-col gap-4">
          <Table className="min-w-88">
            <THead>
              <Th>{m.admin.submissions.columns.reference}</Th>
              <Th className="hidden md:table-cell">{m.admin.submissions.columns.applicant}</Th>
              <Th className="hidden min-[1281px]:table-cell">{m.admin.submissions.columns.form}</Th>
              <Th>{m.admin.submissions.columns.status}</Th>
              <Th numeric>{m.admin.submissions.columns.price}</Th>
              <Th numeric aria-sort="descending" className="hidden md:table-cell">
                <span className="inline-flex items-center gap-1">
                  {m.admin.submissions.columns.created}
                  <ArrowDown aria-hidden={true} className="size-3.5" />
                </span>
              </Th>
              <Th className="text-end">{m.admin.submissions.columns.action}</Th>
            </THead>
            <TBody>
              {visible.map((row) => (
                <Tr key={row.id}>
                  <Td>
                    <button
                      type="button"
                      onClick={() => openRow(row.id)}
                      aria-haspopup="dialog"
                      className="font-mono text-xs tabular-nums text-text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                      {row.reference_code}
                    </button>
                  </Td>
                  <Td className="hidden md:table-cell">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-xs text-text-primary">{row.owner_name || row.owner_email}</span>
                      {row.owner_name ? (
                        <span className="truncate font-mono text-xs text-text-secondary">{row.owner_email}</span>
                      ) : null}
                    </span>
                  </Td>
                  <Td className="hidden max-w-48 truncate min-[1281px]:table-cell">{row.form_title}</Td>
                  <Td>
                    <SubmissionStatus status={row.status} />
                  </Td>
                  <Td numeric>{money(row.calculated_price)}</Td>
                  <Td numeric className="hidden text-text-secondary md:table-cell">
                    {formatDate(row.created_at)}
                  </Td>
                  <Td className="text-end">
                    <Button size="sm" variant="ghost" onClick={() => openRow(row.id)}>
                      <Eye aria-hidden="true" className="size-3.5" />
                      {m.admin.submissions.reviewAction}
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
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
        </div>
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
  const m = useMessages();
  const d = m.admin.submissions.detail;
  const formatDate = useDateTime();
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
      <Dialog.Content size="wide" position="right" className="sm:max-w-3xl">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <Dialog.Title asChild>
                <h2 className="truncate font-mono text-base font-semibold tracking-tight text-text-primary">
                  {query.data?.reference_code ?? m.admin.submissions.title}
                </h2>
              </Dialog.Title>
              {query.data ? (
                <>
                  <span aria-hidden="true" className="text-text-secondary">·</span>
                  <SubmissionStatus status={query.data.status} />
                  <span aria-hidden="true" className="text-text-secondary">·</span>
                  <span className="text-xs text-text-secondary">
                    {query.data.form_title} · {m.admin.form.version(query.data.schema_version)}
                  </span>
                </>
              ) : null}
            </div>
            {query.data ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-secondary">
                <span>{query.data.owner_name || query.data.owner_email}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{query.data.owner_email}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatDate(query.data.created_at)}</span>
              </p>
            ) : null}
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
  const m = useMessages();
  const d = m.admin.submissions.detail;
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
  const m = useMessages();
  const [locale] = useLocale();
  const formatDate = useDateTime();
  const d = m.admin.submissions.detail;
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

  const [summaryRequested, setSummaryRequested] = useState(false);
  const summaryQuery = useQuery({
    queryKey: ["ai", "submission-summary", row.id],
    queryFn: () =>
      api<SubmissionSummaryOut>(`/api/ai/submissions/${row.id}/summary`, {
        method: "POST",
        body: "{}",
      }),
    enabled: summaryRequested,
    retry: false,
  });

  const summary = toSummaryState(summaryRequested, summaryQuery, d.reviewTools);

  const requestSummary = () => {
    if (summaryRequested) void summaryQuery.refetch();
    else setSummaryRequested(true);
  };

  const [tab, setTab] = useState<"review" | "pdf">("review");

  useEffect(() => {
    setTab("review");
  }, [row.id]);

  const handlePrintPdf = () => {
    setTab("pdf");
    window.open(`${quotePdfUrl(row.id)}?inline=1`, "_blank", "noopener,noreferrer");
  };

  const fieldRows = submissionFieldRows(row, locale);

  return (
    <div className={inDialog ? "flex min-h-0 flex-1 flex-col" : "flex flex-col gap-5"}>
      <div
        className={
          inDialog
            ? "flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-subtle px-4 py-3 sm:px-6"
            : "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle px-4 py-3"
        }
      >
        <Tabs value={tab} onValueChange={(next) => setTab(next as "review" | "pdf")}>
          <TabsList>
            <TabsTrigger value="review" className="gap-1.5">
              <FileText aria-hidden="true" className="size-3.5" />
              {d.tabReview}
            </TabsTrigger>
            <TabsTrigger value="pdf" className="gap-1.5">
              <Printer aria-hidden="true" className="size-3.5" />
              {d.tabPdf}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="secondary" size="sm" onClick={handlePrintPdf}>
          <Printer aria-hidden="true" className="size-3.5" />
          {d.printPdf}
        </Button>
      </div>
      <div
        data-testid={inDialog ? "submission-scroll-region" : undefined}
        tabIndex={inDialog ? 0 : undefined}
        role={inDialog ? "region" : undefined}
        aria-label={inDialog ? d.scrollRegion : undefined}
        className={inDialog ? "min-h-0 flex-1 overflow-y-auto px-4 py-4 focus-visible:outline-2 focus-visible:outline-focus-ring sm:px-6" : "flex flex-col gap-5"}
      >
        {tab === "pdf" ? (
          <ReviewPdfCertificate row={row} />
        ) : (
          <div className="flex flex-col gap-5">
            <SubmissionReviewTools
              pdfUrl={quotePdfUrl(row.id)}
              summary={summary}
              onSummarise={requestSummary}
            />
        <Card fill={!inDialog} header={{ title: d.applicant }}>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.owner}</span>
              <span className="break-words text-text-primary">{row.owner_name || row.owner_email}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.email}</span>
              <span className="break-all font-mono text-text-primary">{row.owner_email}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.formTitle}</span>
              <span className="break-words text-text-primary">{row.form_title}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.version}</span>
              <span className="text-text-primary">{m.admin.form.version(row.schema_version)}</span>
            </p>
            <p className="flex min-w-0 flex-col gap-1">
              <span className="text-text-secondary">{d.submittedAt}</span>
              <span className="text-text-primary">{formatDate(row.created_at)}</span>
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
                      <SubmissionFieldValue
                        field={field}
                        empty={d.emptyValue}
                        signatureAlt={d.signatureAlt}
                        downloadAttachment={m.detail.downloadAttachment}
                      />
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

        {(row.consent_evidence ?? []).length > 0 ? (
          <Card fill={!inDialog} header={{ title: m.detail.consentEvidence }}>
            <ul className="flex flex-col gap-4">
              {(row.consent_evidence ?? []).map((evidence, index) => (
                <li key={`${evidence.field_key}-${index}`} className="flex flex-col gap-1">
                  <p className="text-sm font-medium text-text-primary">{evidence.accepted_text}</p>
                  <p className="text-xs text-text-secondary">
                    {m.detail.consentAccepted} Â· {evidence.locale.toUpperCase()} Â· {m.admin.form.version(evidence.schema_version)} Â· {formatDate(evidence.accepted_at)}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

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
        )}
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
