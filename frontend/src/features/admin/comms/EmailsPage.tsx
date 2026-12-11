import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, FileText, Inbox, Mail, Settings } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { api, ApiError } from "../../../lib/api";
import { useDateTime } from "../../../lib/useDateTime";
import { queryKeys } from "../../../lib/queryKeys";
import { useMessages } from "../../../lib/locale";
import { useSiteConfig } from "../../../lib/useSiteConfig";
import { cn } from "../../../lib/cn";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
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


const PLACEHOLDERS = [
  "{{reference_code}}",
  "{{status_label}}",
  "{{total}}",
  "{{applicant_email}}",
  "{{status}}",
];

// Delivery logs are read-only; templates and SMTP transport settings are configured here.
export function EmailsPage() {
  const m = useMessages();
  const formatDate = useDateTime();
  const t = m.emails;
  const e = m.admin.screens.emails;
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: siteConfig } = useSiteConfig();
  const templates = useQuery({
    queryKey: queryKeys.adminEmailTemplates,
    queryFn: () => api<TemplateOut[]>("/api/admin/email-templates"),
  });
  const logs = useQuery({
    queryKey: queryKeys.adminEmailLogs,
    queryFn: () => api<EmailLogOut[]>("/api/admin/email-logs"),
  });

  const [selected, setSelected] = useState<TemplateOut | null>(null);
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

  const selectTemplate = (template: TemplateOut) => {
    setSelected(template);
    setSubject(template.subject_template);
    setBody(template.body_template);
    setActive(template.is_active);
    setFormError(null);
    setSavedKey(null);
  };

  useEffect(() => {
    if (selected !== null || !templates.data || templates.data.length === 0) return;
    const first = templates.data[0];
    setSelected(first);
    setSubject(first.subject_template);
    setBody(first.body_template);
    setActive(first.is_active);
  }, [selected, templates.data]);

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
      setSelected(data);
      setSubject(data.subject_template);
      setBody(data.body_template);
      setActive(data.is_active);
      setFormError(null);
      setSavedKey(data.key);
    },
    onError: (err) =>
      setFormError(err instanceof ApiError ? err.message : t.saveError),
  });

  const submitEditor = () => {
    if (!selected) return;
    if (subject.trim() === "" || body.trim() === "") {
      setFormError(t.saveError);
      return;
    }
    setFormError(null);
    save.mutate({ key: selected.key, subject: subject.trim(), body, active });
  };

  const previewSamples: Record<string, string> = {
    "{{reference_code}}": m.emails.previewSamples.reference,
    "{{status_label}}": m.emails.previewSamples.status,
    "{{status}}": m.emails.previewSamples.status,
    "{{total}}": m.emails.previewSamples.submissionPrice,
    "{{applicant_email}}": "elira.berisha@example.test",
    "{{site_name}}": siteConfig?.site_name || m.appName,
    "{{recipient_name}}": m.emails.previewSamples.recipientName,
    "{{form_title}}": m.emails.previewSamples.formTitle,
    "{reference}": m.emails.previewSamples.reference,
    "{status}": m.emails.previewSamples.status,
    "{site_name}": siteConfig?.site_name || m.appName,
    "{submission_price}": m.emails.previewSamples.submissionPrice,
    "{recipient_name}": m.emails.previewSamples.recipientName,
    "{form_title}": m.emails.previewSamples.formTitle,
  };
  const renderPreview = (text: string) =>
    Object.entries(previewSamples).reduce(
      (acc, [token, value]) => acc.split(token).join(value),
      text,
    );

  const appendPlaceholder = (token: string) => {
    setBody((prev) => `${prev}${prev !== "" && !prev.endsWith(" ") ? " " : ""}${token}`);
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

      <Tabs defaultValue="templates">
        <TabsList aria-label={e.title}>
          <TabsTrigger value="templates">
            {m.emails.tab_templates}
            {templates.data ? ` (${templates.data.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="logs">
            {m.emails.tab_logs}
            {logs.data ? ` (${logs.data.length})` : ""}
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
            <div
              tabIndex={0}
              role="region"
              aria-label={e.emptyLogs}
              className="overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-focus-ring"
            >
              <EmptyState bare icon={Mail} title={e.emptyLogs} body={e.subtitle} />
            </div>
          ) : null}
          {logs.isSuccess && logs.data.length > 0 ? (
            <Table className="min-w-2xl">
              <THead>
                <Th>{e.columns.to}</Th>
                <Th>{e.columns.subject}</Th>
                <Th>{m.table.delivery_status}</Th>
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
                    <Td numeric className="whitespace-nowrap text-text-secondary">{formatDate(row.created_at)}</Td>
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
            <div
              tabIndex={0}
              role="region"
              aria-label={e.emptyTemplates}
              className="overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-focus-ring"
            >
              <EmptyState bare icon={FileText} title={e.emptyTemplates} body={e.subtitle} />
            </div>
          ) : null}
          {templates.isSuccess && templates.data.length > 0 ? (
            <div className="grid items-start gap-6 lg:grid-cols-12">
              <aside className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface lg:col-span-4">
                {templates.data.map((template) => {
                  const isSelected = selected?.key === template.key;
                  return (
                    <button
                      key={template.key}
                      type="button"
                      onClick={() => selectTemplate(template)}
                      aria-current={isSelected || undefined}
                      className={cn(
                        "flex w-full items-start justify-between gap-3 px-4 py-3.5 text-start transition-colors duration-fast ease-standard motion-reduce:transition-none",
                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
                        isSelected ? "bg-action-primary-tint" : "hover:bg-surface-subtle",
                      )}
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-mono text-xs font-medium text-text-primary">{template.key}</span>
                        <span className="truncate text-xs text-text-secondary">{template.subject_template}</span>
                      </span>
                      <StatusChip
                        tone={template.is_active ? "success" : "neutral"}
                        icon={template.is_active ? CircleCheck : CircleX}
                        className="shrink-0"
                      >
                        {template.is_active ? e.active : e.inactive}
                      </StatusChip>
                    </button>
                  );
                })}
              </aside>
              {selected ? (
                <div className="flex flex-col gap-5 lg:col-span-8">
                  <Card
                    header={{
                      title: <span className="font-mono">{selected.key}</span>,
                      description: t.lastUpdated(formatDate(selected.updated_at)),
                    }}
                    footer={
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <Button loading={save.isPending} onClick={submitEditor}>
                          {save.isPending ? t.saving : t.save}
                        </Button>
                      </div>
                    }
                  >
                    <div className="flex flex-col gap-4">
                      <TextField
                        label={t.subject}
                        value={subject}
                        maxLength={200}
                        onChange={(event) => setSubject(event.target.value)}
                      />
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-text-secondary">{t.placeholdersTitle}</span>
                        <div className="flex flex-wrap gap-1.5">
                          {PLACEHOLDERS.map((token) => (
                            <button
                              key={token}
                              type="button"
                              onClick={() => appendPlaceholder(token)}
                              className="rounded-sm px-1.5 py-0.5 font-mono text-xs text-action-primary transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
                            >
                              {token}
                            </button>
                          ))}
                        </div>
                      </div>
                      <TextareaField
                        label={t.body}
                        value={body}
                        rows={10}
                        maxLength={5000}
                        className="font-mono text-xs leading-relaxed"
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
                      {formError ? <Alert>{formError}</Alert> : null}
                    </div>
                  </Card>
                  <Card header={{ title: t.previewTitle }}>
                    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-subtle p-4 text-sm">
                      <p className="text-text-primary">
                        <span className="font-medium text-text-secondary">{t.subject}:</span>{" "}
                        <span>{renderPreview(subject)}</span>
                      </p>
                      <div className="h-px bg-border" />
                      <p className="whitespace-pre-line text-text-secondary">{renderPreview(body)}</p>
                    </div>
                  </Card>
                </div>
              ) : null}
            </div>
          ) : null}
        </TabsContent>

      </Tabs>
    </section>
  );
}
