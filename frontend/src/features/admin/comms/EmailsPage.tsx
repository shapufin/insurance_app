import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, FileText, Inbox, Mail, Pencil, Settings } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Switch } from "../../../components/ui/Switch";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/Tabs";
import { TextField } from "../../../components/ui/TextField";
import { TextareaField } from "../../../components/ui/TextareaField";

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
const t = sq.emails;

const PLACEHOLDERS = [
  "{reference}",
  "{status}",
  "{site_name}",
  "{submission_price}",
  "{recipient_name}",
  "{form_title}",
];

// Delivery logs are read-only; templates and SMTP transport settings are configured here.
export function EmailsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const templates = useQuery({
    queryKey: queryKeys.adminEmailTemplates,
    queryFn: () => api<TemplateOut[]>("/api/admin/email-templates"),
  });
  const logs = useQuery({
    queryKey: queryKeys.adminEmailLogs,
    queryFn: () => api<EmailLogOut[]>("/api/admin/email-logs"),
  });

  const [editing, setEditing] = useState<TemplateOut | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("tab") === "smtp") {
      void navigate("/admin/settings#smtp", { replace: true });
    }
  }, [location.search, navigate]);

  const openEditor = (template: TemplateOut) => {
    setEditing(template);
    setSubject(template.subject_template);
    setBody(template.body_template);
    setActive(template.is_active);
    setFormError(null);
    setSavedKey(null);
  };

  const closeEditor = () => {
    setEditing(null);
    setFormError(null);
  };

  const save = useMutation({
    mutationFn: (payload: { key: string; subject: string; body: string; active: boolean }) =>
      api<TemplateOut>(`/api/admin/email-templates/${encodeURIComponent(payload.key)}`, {
        method: "PUT",
        body: JSON.stringify({
          subject_template: payload.subject,
          body_template: payload.body,
          is_active: payload.active,
        }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<TemplateOut[]>(queryKeys.adminEmailTemplates, (prev) =>
        prev ? prev.map((item) => (item.key === data.key ? data : item)) : prev,
      );
      setSavedKey(data.key);
      closeEditor();
    },
    onError: (err) =>
      setFormError(err instanceof ApiError ? err.message : t.saveError),
  });

  const submitEditor = () => {
    if (!editing) return;
    if (subject.trim() === "" || body.trim() === "") {
      setFormError(t.saveError);
      return;
    }
    setFormError(null);
    save.mutate({ key: editing.key, subject: subject.trim(), body, active });
  };

  return (
    <section aria-labelledby="emails-title" className="flex flex-col gap-6">
      <PageHeader id="emails-title" title={e.title} description={e.subtitle} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle p-4">
        <p className="text-sm text-text-secondary">{e.smtpPointer}</p>
        <Button href="/admin/settings#smtp" variant="secondary">
          <Settings aria-hidden="true" className="size-4" />
          {e.smtpLink}
        </Button>
      </div>

      {savedKey ? (
        <p role="status" className="text-sm text-text-primary">
          {t.saved}
        </p>
      ) : null}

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
                <Th>{e.columns.action}</Th>
              </THead>
              <TBody>
                {templates.data.map((template) => (
                  <Tr key={template.key}>
                    <Td className="font-mono tabular-nums">{template.key}</Td>
                    <Td>{template.subject_template}</Td>
                    <Td>
                      <StatusChip tone={template.is_active ? "success" : "neutral"} icon={template.is_active ? CircleCheck : CircleX}>
                        {template.is_active ? e.active : e.inactive}
                      </StatusChip>
                    </Td>
                    <Td>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditor(template)}
                        aria-label={`${t.editAction}: ${template.key}`}
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                        {t.edit}
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : null}
        </TabsContent>

      </Tabs>

      <Dialog.Root
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        <Dialog.Content aria-describedby="template-editor-desc">
          <Dialog.Title>{t.editorTitle}</Dialog.Title>
          <Dialog.Description id="template-editor-desc">{t.editorDescription}</Dialog.Description>
          <div className="flex flex-col gap-4">
            <TextField
              label={t.subject}
              value={subject}
              maxLength={200}
              onChange={(event) => setSubject(event.target.value)}
            />
            <TextareaField
              label={t.body}
              value={body}
              rows={8}
              maxLength={5000}
              onChange={(event) => setBody(event.target.value)}
            />
            <div className="flex items-center justify-between gap-4">
              <span id="template-active-label" className="text-sm font-medium text-text-primary">
                {t.active}
              </span>
              <Switch
                checked={active}
                onCheckedChange={setActive}
                aria-labelledby="template-active-label"
              />
            </div>
            <div className="rounded-md border border-border bg-surface-subtle p-3">
              <p className="text-xs font-medium text-text-secondary">{t.placeholdersTitle}</p>
              <p className="mt-1 font-mono text-xs text-text-primary break-words">
                {PLACEHOLDERS.join("  ")}
              </p>
            </div>
            {formError ? <Alert>{formError}</Alert> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary">{t.cancel}</Button>
              </Dialog.Close>
              <Button loading={save.isPending} onClick={submitEditor}>
                {save.isPending ? t.saving : t.save}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </section>
  );
}
