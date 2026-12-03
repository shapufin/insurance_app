import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { CircleCheck, CircleX, FileText, Inbox, Mail } from "lucide-react";
import { Alert } from "../../../components/ui/Alert";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/Tabs";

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
    <section aria-labelledby="emails-title" className="flex flex-col gap-6">
      <PageHeader id="emails-title" title={e.title} description={e.subtitle} />

      <Tabs defaultValue="logs">
        <TabsList aria-label={e.title}>
          <TabsTrigger value="logs">
            {sq.emails.tab_logs}
            {logs.data ? ` (${logs.data.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="templates">
            {sq.emails.tab_templates}
            {templates.data ? ` (${templates.data.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="logs">
          {logs.isPending ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-text-secondary">{e.loading}</p>
              <Table className="min-w-2xl">
                <TBody>
                  {[0, 1, 2].map((row) => (
                    <Tr key={row}>
                      <Td><Skeleton className="h-4 w-44" /></Td>
                      <Td><Skeleton className="h-4 w-56" /></Td>
                      <Td><Skeleton className="h-4 w-24" /></Td>
                      <Td numeric><Skeleton className="h-4 w-28" /></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          ) : null}
          {logs.isError ? <Alert>{e.error}</Alert> : null}
          {logs.isSuccess && logs.data.length === 0 ? (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <EmptyState bare icon={Mail} title={e.emptyLogs} body={e.subtitle} />
            </div>
          ) : null}
          {logs.isSuccess && logs.data.length > 0 ? (
            <Table className="min-w-2xl">
              <THead>
                <Th>{e.columns.to}</Th>
                <Th>{e.columns.subject}</Th>
                <Th>{sq.table.delivery_status}</Th>
                <Th numeric>{e.columns.sent}</Th>
              </THead>
              <TBody>
                {logs.data.map((row) => (
                  <Tr key={row.id}>
                    <Td className="font-mono tabular-nums break-all">{row.recipient_email}</Td>
                    <Td>{row.subject}</Td>
                    <Td>
                      <StatusChip tone={row.status === "sent" ? "success" : row.status === "captured" ? "neutral" : "error"} icon={row.status === "sent" ? CircleCheck : row.status === "captured" ? Inbox : CircleX}>
                        {row.status === "sent" ? e.statusSent : row.status === "captured" ? e.statusCaptured : e.statusFailed}
                      </StatusChip>
                    </Td>
                    <Td numeric className="whitespace-nowrap text-text-secondary">{formatDateTime(row.created_at)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : null}
        </TabsContent>

        <TabsContent value="templates">
          {templates.isPending ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-text-secondary">{e.loading}</p>
              <Table className="min-w-md">
                <TBody>
                  {[0, 1, 2].map((row) => (
                    <Tr key={row}>
                      <Td><Skeleton className="h-4 w-32" /></Td>
                      <Td><Skeleton className="h-4 w-48" /></Td>
                      <Td><Skeleton className="h-4 w-16" /></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          ) : null}
          {templates.isError ? <Alert>{e.error}</Alert> : null}
          {templates.isSuccess && templates.data.length === 0 ? (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <EmptyState bare icon={FileText} title={e.emptyTemplates} body={e.subtitle} />
            </div>
          ) : null}
          {templates.isSuccess && templates.data.length > 0 ? (
            <Table className="min-w-md">
              <THead>
                <Th>{e.columns.template}</Th>
                <Th>{e.columns.subject}</Th>
                <Th>{e.columns.status}</Th>
              </THead>
              <TBody>
                {templates.data.map((t) => (
                  <Tr key={t.key}>
                    <Td className="font-mono tabular-nums">{t.key}</Td>
                    <Td>{t.subject_template}</Td>
                    <Td>
                      <StatusChip tone={t.is_active ? "success" : "neutral"} icon={t.is_active ? CircleCheck : CircleX}>
                        {t.is_active ? e.active : e.inactive}
                      </StatusChip>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : null}
        </TabsContent>
      </Tabs>
    </section>
  );
}
