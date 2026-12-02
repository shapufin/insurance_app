import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleSlash, ScrollText, Users } from "lucide-react";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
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

// Shared table shape: a bordered card, sticky header, row dividers only, numbers right, text left.
const tableShell = "overflow-x-auto rounded-lg border border-border bg-surface shadow-card";
const thClass = "h-10 px-4 text-start text-sm font-medium text-text-secondary";
const tdClass = "px-4 py-3 text-sm text-text-primary";
const rowClass = "transition-colors duration-fast ease-standard hover:bg-surface-subtle motion-reduce:transition-none";

// A chip with a full hairline and an icon; status is never carried by colour alone.
function Chip({ icon: Icon, children }: { icon: typeof CircleCheck; children: string }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border-strong bg-surface-subtle px-2 text-xs font-medium text-text-primary">
      <Icon aria-hidden="true" className="size-3.5" />
      {children}
    </span>
  );
}

// Lead number: one large figure per screen, with a quieter sibling beside it.
function LeadStat({ label, value, sibling }: { label: string; value: number; sibling?: { label: string; value: number } }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <p className="text-sm font-medium text-text-secondary">{label}</p>
        <p className="font-display text-6xl font-semibold tabular-nums leading-none text-text-primary">{value}</p>
      </Card>
      {sibling ? (
        <Card className="justify-center">
          <p className="text-sm font-medium text-text-secondary">{sibling.label}</p>
          <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">{sibling.value}</p>
        </Card>
      ) : null}
    </div>
  );
}

export function UsersPage() {
  const queryClient = useQueryClient();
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
    <section aria-labelledby="users-title" className="flex flex-col gap-8">
      <PageHeader id="users-title" title={u.title} description={u.subtitle} />
      {query.isPending ? <p className="text-sm text-text-secondary">{u.loading}</p> : null}
      {query.isError ? <Alert>{u.error}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      {query.isSuccess && rows.length === 0 ? (
        <EmptyState icon={Users} title={u.empty} body={u.subtitle} />
      ) : null}
      {query.isSuccess && rows.length > 0 ? (
        <>
          <LeadStat label={u.totalLabel} value={rows.length} sibling={{ label: u.adminLabel, value: admins }} />
          <div className={tableShell}>
            <table className="w-full min-w-128 border-collapse text-start">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr className="border-b border-border-strong">
                  <th scope="col" className={thClass}>{u.columns.name}</th>
                  <th scope="col" className={thClass}>{u.columns.email}</th>
                  <th scope="col" className={thClass}>{u.columns.role}</th>
                  <th scope="col" className={thClass}>{u.columns.status}</th>
                  <th scope="col" className={thClass}>{u.columns.action}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((user) => (
                  <tr key={user.id} className={rowClass}>
                    <td className={tdClass}>{user.full_name || "-"}</td>
                    <td className="px-4 py-3 font-mono text-sm tabular-nums text-text-primary [overflow-wrap:anywhere]">
                      {user.email}
                    </td>
                    <td className={tdClass}>{u.roles[user.role as "user" | "admin"] ?? user.role}</td>
                    <td className="px-4 py-3">
                      <Chip icon={user.is_active ? CircleCheck : CircleSlash}>
                        {user.is_active ? u.active : u.inactive}
                      </Chip>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          loading={patch.isPending && patch.variables?.id === user.id}
                          disabled={patch.isPending && patch.variables?.id === user.id}
                          onClick={() => patch.mutate({ id: user.id, body: { is_active: !user.is_active } })}
                        >
                          {user.is_active ? u.deactivate : u.activate}
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={patch.isPending && patch.variables?.id === user.id}
                          onClick={() =>
                            patch.mutate({ id: user.id, body: { role: user.role === "admin" ? "user" : "admin" } })
                          }
                        >
                          {user.role === "admin" ? u.makeUser : u.makeAdmin}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}

export function LogsPage() {
  const query = useQuery({ queryKey: queryKeys.adminLogs, queryFn: () => api<LogOut[]>("/api/admin/logs") });
  const rows = query.data ?? [];

  return (
    <section aria-labelledby="logs-title" className="flex flex-col gap-8">
      <PageHeader id="logs-title" title={l.title} description={l.subtitle} />
      {query.isPending ? <p className="text-sm text-text-secondary">{l.loading}</p> : null}
      {query.isError ? <Alert>{l.error}</Alert> : null}
      {query.isSuccess && rows.length === 0 ? <EmptyState icon={ScrollText} title={l.empty} body={l.subtitle} /> : null}
      {query.isSuccess && rows.length > 0 ? (
        <>
          <LeadStat label={l.totalLabel} value={rows.length} />
          <div className={tableShell}>
            <table className="w-full min-w-160 border-collapse text-start">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr className="border-b border-border-strong">
                  <th scope="col" className={thClass}>{l.columns.when}</th>
                  <th scope="col" className={thClass}>{l.columns.actor}</th>
                  <th scope="col" className={thClass}>{l.columns.category}</th>
                  <th scope="col" className={thClass}>{l.columns.action}</th>
                  <th scope="col" className={thClass}>{l.columns.level}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id} className={rowClass}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-sm tabular-nums text-text-secondary">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="px-4 py-3 font-mono text-sm text-text-primary [overflow-wrap:anywhere]">
                      {row.actor_email || "-"}
                    </td>
                    <td className={tdClass}>{row.category}</td>
                    <td className="px-4 py-3 font-mono text-sm text-text-primary">{row.action}</td>
                    <td className={tdClass}>{row.level}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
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
    onChange: (event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [key]: event.target.value }),
  });

  return (
    <section aria-labelledby="settings-title" className="flex flex-col gap-8">
      <PageHeader id="settings-title" title={st.title} description={st.subtitle} />
      <form onSubmit={onSubmit} className="flex max-w-4xl flex-col gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-text-primary">{st.groups.identity}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField {...field("site_name")} required />
            <TextField {...field("site_tagline")} />
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold text-text-primary">{st.groups.copy}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField {...field("portal_headline")} />
            <TextField {...field("portal_description")} />
            <div className="sm:col-span-2">
              <TextField {...field("footer_note")} />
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
