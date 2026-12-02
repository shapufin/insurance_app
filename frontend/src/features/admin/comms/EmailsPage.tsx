import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { CircleCheck, CircleX, FileText, Inbox, Mail } from "lucide-react";
import { Alert } from "../../../components/ui/Alert";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";

type TemplateOut = { key: string; subject_template: string; body_template: string; is_active: boolean; updated_at: string };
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

const e = sq.admin.screens.emails;
// Captured means SMTP is not configured: the mail was stored, not sent. Shown as its own state.
const thClass = "h-10 px-4 text-start text-sm font-medium text-text-secondary";
const tdClass = "px-4 py-3 text-sm text-text-primary";
const tableWrap = "overflow-x-auto rounded-lg border border-border bg-surface shadow-card";
const rowClass = "transition-colors duration-fast ease-standard hover:bg-surface-subtle motion-reduce:transition-none";
const monoClass = "font-mono text-sm tabular-nums";
const chipClass =
  "inline-flex h-6 items-center gap-1.5 rounded-md border border-border-strong bg-surface-subtle px-2 text-xs font-medium text-text-primary";
const chipErrorClass =
  "inline-flex h-6 items-center gap-1.5 rounded-md border border-feedback-error bg-feedback-error-subtle px-2 text-xs font-medium text-feedback-error";

function StatusChip({ status }: { status: string }) {
  if (status === "sent") {
    return (
      <span className={chipClass}>
        <CircleCheck aria-hidden="true" className="size-3.5 shrink-0" />
        {e.statusSent}
      </span>
    );
  }
  if (status === "captured") {
    return (
      <span className={chipClass}>
        <Inbox aria-hidden="true" className="size-3.5 shrink-0" />
        {e.statusCaptured}
      </span>
    );
  }
  return (
    <span className={chipErrorClass}>
      <CircleX aria-hidden="true" className="size-3.5 shrink-0" />
      {e.statusFailed}
    </span>
  );
}

// Read-only for now. Template editing and SMTP settings are open items in SETUP/phase-6.md.
export function EmailsPage() {
  const templates = useQuery({
    queryKey: queryKeys.adminEmailTemplates,
    queryFn: () => api<TemplateOut[]>("/api/admin/email-templates"),
  });
  const logs = useQuery({
    queryKey: queryKeys.adminEmailLogs,
    queryFn: () => api<EmailLogOut[]>("/api/admin/email-logs"),
  });

  return (
    <section aria-labelledby="emails-title" className="flex flex-col gap-10">
      <PageHeader id="emails-title" title={e.title} description={e.subtitle} />

      <section aria-labelledby="templates-title" className="flex flex-col gap-3">
        <h2 id="templates-title" className="text-base font-semibold text-text-primary">{e.templates}</h2>
        {templates.isPending ? <p className="text-sm text-text-secondary">{e.loading}</p> : null}
        {templates.isError ? <Alert>{e.error}</Alert> : null}
        {templates.isSuccess && templates.data.length === 0 ? (
          <EmptyState icon={FileText} title={e.emptyTemplates} body={e.subtitle} />
        ) : null}
        {templates.isSuccess && templates.data.length > 0 ? (
          <div className={tableWrap}>
            <table className="w-full min-w-md border-collapse text-start">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th scope="col" className={thClass}>{e.columns.template}</th>
                  <th scope="col" className={thClass}>{e.columns.subject}</th>
                  <th scope="col" className={thClass}>{e.columns.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {templates.data.map((t) => (
                  <tr key={t.key} className={rowClass}>
                    <td className={`${tdClass} ${monoClass}`}>{t.key}</td>
                    <td className={tdClass}>{t.subject_template}</td>
                    <td className={tdClass}>
                      <span className={chipClass}>
                        {t.is_active ? <CircleCheck aria-hidden="true" className="size-3.5 shrink-0" /> : <CircleX aria-hidden="true" className="size-3.5 shrink-0" />}
                        {t.is_active ? e.active : e.inactive}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sent-title" className="flex flex-col gap-3">
        <h2 id="sent-title" className="text-base font-semibold text-text-primary">{e.logs}</h2>
        {logs.isPending ? <p className="text-sm text-text-secondary">{e.loading}</p> : null}
        {logs.isError ? <Alert>{e.error}</Alert> : null}
        {logs.isSuccess && logs.data.length === 0 ? (
          <EmptyState icon={Mail} title={e.emptyLogs} body={e.subtitle} />
        ) : null}
        {logs.isSuccess && logs.data.length > 0 ? (
          <div className={tableWrap}>
            <table className="w-full min-w-2xl border-collapse text-start">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th scope="col" className={thClass}>{e.columns.to}</th>
                  <th scope="col" className={thClass}>{e.columns.template}</th>
                  <th scope="col" className={thClass}>{e.columns.subject}</th>
                  <th scope="col" className={thClass}>{e.columns.status}</th>
                  <th scope="col" className={thClass}>{e.columns.sent}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.data.map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className={`${tdClass} ${monoClass} break-all`}>{row.recipient_email}</td>
                    <td className={`${tdClass} ${monoClass}`}>{row.template_key}</td>
                    <td className={tdClass}>{row.subject}</td>
                    <td className={tdClass}>
                      <StatusChip status={row.status} />
                    </td>
                    <td className={`${tdClass} ${monoClass} whitespace-nowrap text-text-secondary`}>{formatDateTime(row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </section>
  );
}
