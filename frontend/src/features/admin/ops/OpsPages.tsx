import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleSlash, Info, ScrollText, TriangleAlert, Users } from "lucide-react";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { useAuth } from "../../auth/AuthProvider";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { KpiStrip } from "../../../components/ui/KpiStrip";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { TextareaField } from "../../../components/ui/TextareaField";
import { TextField } from "../../../components/ui/TextField";

type UserOut = components["schemas"]["UserOut"];
type LogOut = { id: number; actor_email: string; category: string; level: string; action: string; created_at: string };
type SiteSettings = {
  site_name: string;
  site_tagline: string;
  portal_headline: string;
  portal_description: string;
  support_email: string;
  currency_code: string;
  reference_prefix: string;
  footer_note: string;
};

const u = sq.admin.screens.users;
const l = sq.admin.screens.logs;
const st = sq.admin.screens.settings;

// Status is icon plus text in the shared chip; never carried by colour alone.
function ActiveChip({ active, activeText, inactiveText }: { active: boolean; activeText: string; inactiveText: string }) {
  return (
    <StatusChip tone={active ? "success" : "neutral"} icon={active ? CircleCheck : CircleSlash}>
      {active ? activeText : inactiveText}
    </StatusChip>
  );
}

// Backend level strings stay raw (Stage B maps them); the chip tone follows the level.
function LevelChip({ level }: { level: string }) {
  const tone = level === "error" ? "error" : level === "warn" || level === "warning" ? "warning" : "neutral";
  const Icon = level === "error" ? CircleAlert : level === "warn" || level === "warning" ? TriangleAlert : Info;
  return <StatusChip tone={tone} icon={Icon}>{level}</StatusChip>;
}


export function UsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const query = useQuery({ queryKey: queryKeys.adminUsers, queryFn: () => api<UserOut[]>("/api/admin/users") });
  const [error, setError] = useState<string | null>(null);

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      api<UserOut>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : u.actionError),
  });

  const rows = query.data ?? [];
  const admins = rows.filter((user) => user.role === "admin").length;

  return (
    <section aria-labelledby="users-title" className="flex flex-col gap-6">
      <PageHeader id="users-title" title={u.title} description={u.subtitle} />
      {query.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{u.loading}</p>
          <Table className="min-w-128">
            <TBody>
              {[0, 1, 2].map((row) => (
                <Tr key={row}>
                  <Td><Skeleton className="h-4 w-40" /></Td>
                  <Td><Skeleton className="h-4 w-24" /></Td>
                  <Td><Skeleton className="h-4 w-20" /></Td>
                  <Td><Skeleton className="h-4 w-28" /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}
      {query.isError ? <Alert>{u.error}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      {query.isSuccess && rows.length === 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <EmptyState bare icon={Users} title={u.empty} body={u.subtitle} />
        </div>
      ) : null}
      {query.isSuccess && rows.length > 0 ? (
        <>
          <KpiStrip
            items={[
              { label: u.totalLabel, value: rows.length },
              { label: u.adminLabel, value: admins },
            ]}
          />
          <Table className="min-w-128">
            <THead>
              <Th>{u.columns.name}</Th>
              <Th>{u.columns.role}</Th>
              <Th>{u.columns.status}</Th>
              <Th>{u.columns.action}</Th>
            </THead>
            <TBody>
              {rows.map((user) => (
                <Tr key={user.id}>
                  <Td>
                    <div className="flex flex-col gap-0.5">
                      <span className="flex items-center gap-2 text-sm font-medium text-text-primary">
                        {user.full_name || user.email}
                        {currentUser?.id === user.id ? (
                          <span className="rounded border border-border px-1.5 py-0.5 text-xs font-medium text-text-secondary">
                            {sq.common.you}
                          </span>
                        ) : null}
                      </span>
                      {user.full_name ? (
                        <span className="font-mono text-xs tabular-nums text-text-secondary">{user.email}</span>
                      ) : null}
                    </div>
                  </Td>
                  <Td>{u.roles[user.role as "user" | "admin"] ?? user.role}</Td>
                  <Td>
                    <ActiveChip active={user.is_active} activeText={u.active} inactiveText={u.inactive} />
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={patch.isPending && patch.variables?.id === user.id}
                        disabled={patch.isPending && patch.variables?.id === user.id}
                        onClick={() => patch.mutate({ id: user.id, body: { is_active: !user.is_active } })}
                      >
                        {user.is_active ? u.deactivate : u.activate}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={patch.isPending && patch.variables?.id === user.id}
                        onClick={() =>
                          patch.mutate({ id: user.id, body: { role: user.role === "admin" ? "user" : "admin" } })
                        }
                      >
                        {user.role === "admin" ? u.makeUser : u.makeAdmin}
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </>
      ) : null}
    </section>
  );
}

export function LogsPage() {
  const query = useQuery({ queryKey: queryKeys.adminLogs, queryFn: () => api<LogOut[]>("/api/admin/logs") });
  const rows = query.data ?? [];

  return (
    <section aria-labelledby="logs-title" className="flex flex-col gap-6">
      <PageHeader id="logs-title" title={sq.smtp.title} description={sq.smtp.subtitle} />
      {query.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{l.loading}</p>
          <Table className="min-w-160">
            <TBody>
              {[0, 1, 2].map((row) => (
                <Tr key={row}>
                  <Td numeric><Skeleton className="h-4 w-32" /></Td>
                  <Td><Skeleton className="h-4 w-16" /></Td>
                  <Td><Skeleton className="h-4 w-24" /></Td>
                  <Td><Skeleton className="h-4 w-36" /></Td>
                  <Td><Skeleton className="h-4 w-20" /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}
      {query.isError ? <Alert>{l.error}</Alert> : null}
      {query.isSuccess ? (
        <section aria-labelledby="logs-table-title" className="flex flex-col gap-3">
          <h2 id="logs-table-title" className="text-base font-semibold text-text-primary">
            {sq.smtp.tab_logs}
          </h2>
          {rows.length === 0 ? (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <EmptyState bare icon={ScrollText} title={l.empty} body={l.subtitle} />
            </div>
          ) : (
            <Table className="min-w-160">
              <THead>
                <Th numeric>{l.columns.when}</Th>
                <Th>{l.columns.level}</Th>
                <Th>{l.columns.category}</Th>
                <Th>{l.columns.actor}</Th>
                <Th>{l.columns.action}</Th>
              </THead>
              <TBody>
                {rows.map((row) => (
                  <Tr key={row.id}>
                    <Td numeric className="whitespace-nowrap text-text-secondary">
                      {formatDateTime(row.created_at)}
                    </Td>
                    <Td>
                      <LevelChip level={row.level} />
                    </Td>
                    <Td>{row.category}</Td>
                    <Td>{row.actor_email}</Td>
                    <Td className="font-mono tabular-nums">{row.action}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </section>
      ) : null}
    </section>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.adminSettings,
    queryFn: () => api<SiteSettings>("/api/admin/site-settings"),
  });
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (draft === null && query.data) setDraft(query.data);
  }, [draft, query.data]);

  const save = useMutation({
    mutationFn: (body: SiteSettings) =>
      api<SiteSettings>("/api/admin/site-settings", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.adminSettings, data);
      setDraft(data);
      setMessage(st.saved);
    },
    onError: (err) => setMessage(err instanceof ApiError ? err.message : st.saveError),
  });

  if (query.isError) return <Alert>{st.error}</Alert>;
  if (query.isPending || draft === null) return <p className="text-sm text-text-secondary">{st.loading}</p>;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft);
  };
  const field = (key: keyof SiteSettings) => ({
    label: st.fields[key],
    value: draft[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft({ ...draft, [key]: event.target.value }),
  });

  return (
    <section aria-labelledby="settings-title" className="flex flex-col gap-8">
      <PageHeader id="settings-title" title={st.title} description={st.subtitle} />
      <form onSubmit={onSubmit} className="flex max-w-4xl flex-col gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-text-primary">{st.groups.identity}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField {...field("site_name")} required />
            <TextareaField {...field("site_tagline")} />
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold text-text-primary">{st.groups.copy}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField {...field("portal_headline")} />
            <TextareaField {...field("portal_description")} />
            <div className="sm:col-span-2">
              <TextareaField {...field("footer_note")} />
            </div>
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold text-text-primary">{st.groups.contact}</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            <TextField {...field("support_email")} type="email" />
            <TextField {...field("currency_code")} maxLength={3} />
            <TextField {...field("reference_prefix")} maxLength={8} />
          </div>
        </Card>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={save.isPending}>
            {save.isPending ? st.saving : st.save}
          </Button>
          {message ? (
            <p role={save.isError ? "alert" : "status"} className="text-sm text-text-primary">
              {message}
            </p>
          ) : null}
        </div>
      </form>
    </section>
  );
}
