import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router";
import { CircleAlert, CircleCheck, CircleSlash, Download, Info, KeyRound, Pencil, ScrollText, ShieldCheck, TriangleAlert, Upload, Users } from "lucide-react";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { formatDateTime } from "../../../lib/format";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { useAuth } from "../../auth/AuthProvider";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { KpiStrip } from "../../../components/ui/KpiStrip";
import { PageHeader } from "../../../components/ui/PageHeader";
import { SelectField } from "../../../components/ui/SelectField";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Switch } from "../../../components/ui/Switch";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { TextareaField } from "../../../components/ui/TextareaField";
import { TextField } from "../../../components/ui/TextField";

type UserOut = components["schemas"]["UserOut"];
type UserPageOut = components["schemas"]["AdminUserPageOut"];
type AdminUserCreateIn = components["schemas"]["AdminUserCreateIn"];
type LogOut = { id: number; actor_email: string; category: string; level: string; action: string; created_at: string };
type SiteSettings = components["schemas"]["SiteSettingsOut"];
type BackupRestoreOut = components["schemas"]["BackupRestoreOut"];
type SmtpOut = components["schemas"]["SmtpOut"];
type SmtpIn = components["schemas"]["SmtpIn"];
type EmailLogOut = components["schemas"]["LogOut"];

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
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = 50;
  const query = useQuery({
    queryKey: queryKeys.adminUsersPage(page),
    queryFn: () => api<UserPageOut>(`/api/admin/users?limit=${pageSize}&offset=${(page - 1) * pageSize}`),
    placeholderData: (previous) => previous,
  });
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    role: "user" as "user" | "admin",
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<
    { kind: "deactivate" | "demote"; user: UserOut } | null
  >(null);
  const [editUser, setEditUser] = useState<UserOut | null>(null);
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "" });
  const [editError, setEditError] = useState<string | null>(null);
  const [resetUser, setResetUser] = useState<UserOut | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");
  const [resetPasswordConfirmError, setResetPasswordConfirmError] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      api<UserOut>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      setError(null);
      setConfirm(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : u.actionError),
  });

  const create = useMutation({
    mutationFn: (body: AdminUserCreateIn) =>
      api<UserOut>("/api/admin/users", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      setCreateOpen(false);
      setCreateError(null);
      setCreateForm({ first_name: "", last_name: "", email: "", password: "", role: "user" });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers });
    },
    onError: (err) => setCreateError(err instanceof ApiError ? err.message : u.createError),
  });

  const updateName = useMutation({
    mutationFn: ({ id, body }: { id: number; body: { first_name: string; last_name: string } }) =>
      api<UserOut>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      setEditUser(null);
      setEditError(null);
      setActionSuccess(u.nameSaved);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers });
    },
    onError: (err) => setEditError(err instanceof ApiError ? err.message : u.actionError),
  });

  const reset = useMutation({
    mutationFn: ({ id, new_password }: { id: number; new_password: string }) =>
      api<void>(`/api/admin/users/${id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ new_password }),
      }),
    onSuccess: () => {
      setResetUser(null);
      setResetPassword("");
      setResetPasswordConfirm("");
      setResetPasswordConfirmError(null);
      setResetError(null);
      setActionSuccess(u.passwordResetSuccess);
    },
    onError: (err) => setResetError(err instanceof ApiError ? err.message : u.actionError),
  });

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    if (createForm.password.length < 8) {
      setCreateError(u.passwordMin);
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(createForm.email.trim())) {
      setCreateError(u.emailInvalid);
      return;
    }
    setCreateError(null);
    create.mutate({
      full_name: "",
      email: createForm.email.trim(),
      password: createForm.password,
      first_name: createForm.first_name.trim(),
      last_name: createForm.last_name.trim(),
      role: createForm.role,
    });
  };

  const submitName = (event: FormEvent) => {
    event.preventDefault();
    if (!editUser || updateName.isPending) return;
    setEditError(null);
    updateName.mutate({
      id: editUser.id,
      body: { first_name: editForm.first_name.trim(), last_name: editForm.last_name.trim() },
    });
  };

  const submitReset = (event: FormEvent) => {
    event.preventDefault();
    if (!resetUser || reset.isPending) return;
    if (resetPassword.length < 8) {
      setResetError(u.passwordMin);
      return;
    }
    if (resetPassword !== resetPasswordConfirm) {
      setResetPasswordConfirmError(u.passwordMismatch);
      return;
    }
    setResetError(null);
    setResetPasswordConfirmError(null);
    reset.mutate({ id: resetUser.id, new_password: resetPassword });
  };

  const askDeactivate = (user: UserOut) => setConfirm({ kind: "deactivate", user });
  const askDemote = (user: UserOut) => setConfirm({ kind: "demote", user });
  const runConfirm = () => {
    if (!confirm) return;
    if (confirm.kind === "deactivate") {
      patch.mutate({ id: confirm.user.id, body: { is_active: false } });
    } else {
      patch.mutate({ id: confirm.user.id, body: { role: "user" } });
    }
  };

  const rows = query.data?.items ?? [];
  const total = query.data?.total_count ?? rows.length;
  const admins = query.data?.admin_count ?? 0;
  const activeAdmins = query.data?.active_admin_count ?? 0;
  const hasMore = query.data?.has_more ?? false;
  const goTo = (next: number) => setSearchParams(next <= 1 ? {} : { page: String(next) });

  return (
    <section aria-labelledby="users-title" className="flex flex-col gap-6">
      <PageHeader
        id="users-title"
        title={u.title}
        description={u.subtitle}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Users aria-hidden="true" className="size-4" />
            {u.create}
          </Button>
        }
      />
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
          <nav aria-label={u.pagination.page(page)} className="flex items-center justify-between gap-3">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
              {u.pagination.newer}
            </Button>
            <p className="text-sm text-text-secondary">{u.pagination.page(page)}</p>
            <Button
              variant="secondary"
              size="sm"
              disabled={!hasMore}
              onClick={() => goTo(page + 1)}
            >
              {u.pagination.older}
            </Button>
          </nav>
        </div>
      ) : null}
      {query.isError ? <Alert>{u.error}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      {actionSuccess ? <p role="status" className="text-sm text-text-primary">{actionSuccess}</p> : null}
      {query.isSuccess && rows.length === 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <EmptyState bare icon={Users} title={u.empty} body={u.subtitle} />
        </div>
      ) : null}
      {query.isSuccess && rows.length > 0 ? (
        <>
          <KpiStrip
            items={[
              { label: u.totalLabel, value: total },
              { label: u.adminLabel, value: admins },
              { label: u.activeAdminLabel, value: activeAdmins },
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
                      {(() => {
                        const isSelf = currentUser?.id === user.id;
                        const isLastActiveAdmin = user.role === "admin" && user.is_active && activeAdmins <= 1;
                        const isMutating = patch.isPending && patch.variables?.id === user.id;
                        const blockDeactivate = user.is_active && (isSelf || isLastActiveAdmin);
                        const blockDemote = user.role === "admin" && (isSelf || isLastActiveAdmin);
                        return (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isMutating || updateName.isPending || reset.isPending}
                              onClick={() => {
                                setActionSuccess(null);
                                setEditForm({ first_name: user.first_name, last_name: user.last_name });
                                setEditError(null);
                                setEditUser(user);
                              }}
                            >
                              <Pencil aria-hidden="true" className="size-4" />
                              {u.editName}
                            </Button>
                            {!isSelf ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={isMutating || updateName.isPending || reset.isPending}
                                onClick={() => {
                                  setActionSuccess(null);
                                  setResetPassword("");
                                  setResetPasswordConfirm("");
                                  setResetPasswordConfirmError(null);
                                  setResetError(null);
                                  setResetUser(user);
                                }}
                              >
                                <KeyRound aria-hidden="true" className="size-4" />
                                {u.resetPassword}
                              </Button>
                            ) : null}
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={isMutating}
                              disabled={isMutating || blockDeactivate}
                              onClick={() =>
                                user.is_active
                                  ? askDeactivate(user)
                                  : patch.mutate({ id: user.id, body: { is_active: true } })
                              }
                            >
                              {user.is_active ? u.deactivate : u.activate}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isMutating || blockDemote}
                              onClick={() =>
                                user.role === "admin"
                                  ? askDemote(user)
                                  : patch.mutate({ id: user.id, body: { role: "admin" } })
                              }
                            >
                              {user.role === "admin" ? u.makeUser : u.makeAdmin}
                            </Button>
                          </>
                        );
                      })()}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </>
      ) : null}

      <Dialog.Root
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreateError(null);
        }}
      >
        <Dialog.Content aria-describedby="create-user-desc">
          <Dialog.Title>{u.createTitle}</Dialog.Title>
          <Dialog.Description id="create-user-desc">{u.createDescription}</Dialog.Description>
          <form onSubmit={submitCreate} className="flex flex-col gap-4">
            <TextField
              label={u.firstName}
              autoComplete="given-name"
              value={createForm.first_name}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, first_name: event.target.value }))}
            />
            <TextField
              label={u.lastName}
              autoComplete="family-name"
              value={createForm.last_name}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, last_name: event.target.value }))}
            />
            <TextField
              label={u.email}
              type="email"
              required
              autoComplete="email"
              value={createForm.email}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))}
            />
            <TextField
              label={u.password}
              type="password"
              required
              autoComplete="new-password"
              hint={u.passwordMin}
              value={createForm.password}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, password: event.target.value }))}
            />
            <SelectField
              label={u.role}
              value={createForm.role}
              options={[
                { value: "user", label: u.roles.user },
                { value: "admin", label: u.roles.admin },
              ]}
              placeholder={u.role}
              onChange={(value) =>
                setCreateForm((prev) => ({ ...prev, role: value === "admin" ? "admin" : "user" }))
              }
            />
            {createError ? <Alert>{createError}</Alert> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  {u.cancel}
                </Button>
              </Dialog.Close>
              <Button type="submit" loading={create.isPending}>
                {create.isPending ? u.creating : u.createSubmit}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={editUser !== null} onOpenChange={(open) => {
        if (!open) {
          setEditUser(null);
          setEditError(null);
        }
      }}>
        <Dialog.Content aria-describedby="edit-user-desc">
          <Dialog.Title>{u.editNameTitle}</Dialog.Title>
          <Dialog.Description id="edit-user-desc">
            {editUser ? u.editNameDescription(editUser.email) : null}
          </Dialog.Description>
          <form onSubmit={submitName} className="flex flex-col gap-4">
            <TextField
              label={u.firstName}
              autoComplete="given-name"
              value={editForm.first_name}
              onChange={(event) => setEditForm((current) => ({ ...current, first_name: event.target.value }))}
            />
            <TextField
              label={u.lastName}
              autoComplete="family-name"
              value={editForm.last_name}
              onChange={(event) => setEditForm((current) => ({ ...current, last_name: event.target.value }))}
            />
            {editError ? <Alert>{editError}</Alert> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">{u.cancel}</Button>
              </Dialog.Close>
              <Button type="submit" loading={updateName.isPending}>{u.saveName}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={resetUser !== null} onOpenChange={(open) => {
        if (!open) {
          setResetUser(null);
          setResetPassword("");
          setResetPasswordConfirm("");
          setResetPasswordConfirmError(null);
          setResetError(null);
        }
      }}>
        <Dialog.Content aria-describedby="reset-user-desc">
          <Dialog.Title>{u.resetPasswordTitle}</Dialog.Title>
          <Dialog.Description id="reset-user-desc">
            {resetUser ? u.resetPasswordDescription(resetUser.email) : null}
          </Dialog.Description>
          <form onSubmit={submitReset} className="flex flex-col gap-4">
            <TextField
              label={u.newPassword}
              type="password"
              required
              autoComplete="new-password"
              minLength={8}
              hint={u.passwordMin}
              value={resetPassword}
              onChange={(event) => {
                setResetPassword(event.target.value);
                setResetError(null);
              }}
            />
            <TextField
              label={u.confirmNewPassword}
              type="password"
              required
              autoComplete="new-password"
              minLength={8}
              error={resetPasswordConfirmError ?? undefined}
              value={resetPasswordConfirm}
              onChange={(event) => {
                setResetPasswordConfirm(event.target.value);
                setResetPasswordConfirmError(null);
              }}
            />
            {resetError ? <Alert>{resetError}</Alert> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">{u.cancel}</Button>
              </Dialog.Close>
              <Button type="submit" loading={reset.isPending}>{u.resetPasswordSubmit}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <Dialog.Content>
          <Dialog.Title>
            {confirm?.kind === "demote" ? u.confirmDemoteTitle : u.confirmDeactivateTitle}
          </Dialog.Title>
          <Dialog.Description>
            {confirm
              ? (confirm.kind === "demote" ? u.confirmDemoteBody : u.confirmDeactivateBody)(
                  confirm.user.full_name || confirm.user.email,
                )
              : null}
          </Dialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary">{u.cancel}</Button>
            </Dialog.Close>
            <Button
              variant={confirm?.kind === "deactivate" ? "destructive" : "primary"}
              loading={patch.isPending}
              onClick={runConfirm}
            >
              {u.confirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </section>
  );
}

export function LogsPage() {
  const query = useQuery({ queryKey: queryKeys.adminLogs, queryFn: () => api<LogOut[]>("/api/admin/logs") });
  const rows = query.data ?? [];

  return (
    <section aria-labelledby="logs-title" className="flex flex-col gap-6">
      <PageHeader id="logs-title" title={l.title} description={l.subtitle} />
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
  const location = useLocation();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.adminSettings,
    queryFn: () => api<SiteSettings>("/api/admin/site-settings"),
  });
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [pendingBundle, setPendingBundle] = useState<Record<string, unknown> | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    bundle: Record<string, unknown>;
    preview: BackupRestoreOut;
  } | null>(null);

  useEffect(() => {
    if (draft === null && query.data) {
      setDraft({
        ...query.data,
        site_tagline: query.data.site_tagline.replace(/\s*\r?\n\s*/g, " "),
        footer_note: query.data.footer_note.replace(/\s*\r?\n\s*/g, " "),
      });
    }
  }, [draft, query.data]);

  const settingsReady = draft !== null;
  useEffect(() => {
    if (location.hash === "#smtp" && settingsReady) {
      const section = document.getElementById("smtp");
      section?.scrollIntoView({ block: "start" });
      section?.focus({ preventScroll: true });
    }
  }, [location.hash, settingsReady]);

  const save = useMutation({
    mutationFn: (body: SiteSettings) =>
      api<SiteSettings>("/api/admin/site-settings", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.adminSettings, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.siteConfig });
      setDraft(data);
      setMessage(st.saved);
    },
    onError: (err) => setMessage(err instanceof ApiError ? err.message : st.saveError),
  });

  const dryRunMutation = useMutation({
    mutationFn: async (bundle: Record<string, unknown>) => ({
      bundle,
      preview: await api<BackupRestoreOut>("/api/admin/backup/restore", {
        method: "POST",
        body: JSON.stringify({ bundle, dry_run: true }),
      }),
    }),
    onSuccess: (result) => {
      setRestorePreview(result);
      setBackupMessage(null);
    },
    onError: (err) => {
      setPendingBundle(null);
      setRestorePreview(null);
      setBackupMessage({
        tone: "alert",
        text: err instanceof ApiError ? err.message : sq.site.backup.restoreError,
      });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (bundle: Record<string, unknown>) =>
      api<BackupRestoreOut>("/api/admin/backup/restore", {
        method: "POST",
        body: JSON.stringify({ bundle, dry_run: false }),
      }),
    onSuccess: async () => {
      setPendingBundle(null);
      setRestorePreview(null);
      setDraft(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminSettings }),
        queryClient.invalidateQueries({ queryKey: queryKeys.siteConfig }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot }),
        queryClient.invalidateQueries({ queryKey: queryKeys.portalFormsRoot }),
        queryClient.invalidateQueries({ queryKey: ["forms"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminEmailTemplates }),
      ]);
      setBackupMessage({ tone: "status", text: sq.site.backup.restoreSuccess });
    },
    onError: (err) => {
      setBackupMessage({
        tone: "alert",
        text: err instanceof ApiError ? err.message : sq.site.backup.restoreError,
      });
    },
  });

  const handleExportBackup = async () => {
    setExporting(true);
    setBackupMessage(null);
    try {
      const bundle = await api<Record<string, unknown>>("/api/admin/backup/export");
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `site-backup-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBackupMessage({ tone: "status", text: sq.site.backup.exportSuccess });
    } catch (err) {
      setBackupMessage({
        tone: "alert",
        text: err instanceof ApiError ? err.message : sq.site.backup.exportError,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleBackupFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setPendingBundle(null);
      setRestorePreview(null);
      setBackupMessage({ tone: "alert", text: sq.site.backup.restoreError });
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setBackupMessage({ tone: "alert", text: sq.site.backup.invalidFile });
        return;
      }
      const bundle = parsed as Record<string, unknown>;
      setPendingBundle(bundle);
      dryRunMutation.mutate(bundle);
    } catch {
      setPendingBundle(null);
      setRestorePreview(null);
      setBackupMessage({ tone: "alert", text: sq.site.backup.invalidFile });
    }
  };

  if (query.isError) return <Alert>{st.error}</Alert>;
  if (query.isPending || draft === null) return <p className="text-sm text-text-secondary">{st.loading}</p>;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft);
  };
  const field = (key: Exclude<keyof SiteSettings, "submissions_enabled">) => ({
    value: draft[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft({ ...draft, [key]: event.target.value }),
  });
  const isDirty = query.data !== undefined && JSON.stringify(draft) !== JSON.stringify(query.data);

  return (
    <section aria-labelledby="settings-title" className="flex flex-col gap-6">
      <PageHeader
        id="settings-title"
        title={sq.site.title}
        description={sq.site.subtitle}
        actions={
          <>
            <Button type="submit" form="site-settings-form" loading={save.isPending}>
              {save.isPending ? st.saving : sq.site.save_btn}
            </Button>
            {message ? (
              <p role={save.isError ? "alert" : "status"} className="text-sm text-text-primary">
                {message}
              </p>
            ) : null}
          </>
        }
      />
      <form id="site-settings-form" onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <Card header={{ title: sq.site.identity_title, description: sq.site.identity_sub }}>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField {...field("site_name")} label={sq.site.site_name} required />
              <TextField {...field("site_tagline")} label={sq.site.tagline} />
              <TextField {...field("support_email")} label={sq.site.support_email} type="email" />
              <TextField {...field("footer_note")} label={sq.site.pdf_footer} />
            </div>
          </Card>
          <Card header={{ title: sq.site.welcome_title, description: sq.site.welcome_sub }}>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField {...field("portal_headline")} label={sq.site.headline} />
              <TextareaField {...field("portal_description")} label={sq.site.description} rows={2} compact />
            </div>
          </Card>
          <Card header={{ title: sq.site.currency_title, description: sq.site.currency_sub }}>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField {...field("currency_code")} label={sq.site.display_currency} required minLength={3} maxLength={3} />
              <TextField {...field("reference_prefix")} label={sq.site.ref_prefix} maxLength={8} />
          <SelectField
            label={sq.site.ref_separator}
            value={draft.reference_separator}
            options={[
              { value: "", label: sq.site.ref_separator_none },
              { value: "-", label: sq.site.ref_separator_dash },
              { value: "/", label: sq.site.ref_separator_slash },
              { value: ".", label: sq.site.ref_separator_dot },
            ]}
            placeholder={sq.site.ref_separator}
            onChange={(value) => setDraft({ ...draft, reference_separator: value })}
          />
          <TextField
            label={sq.site.ref_width}
            type="number"
            min={4}
            max={10}
            value={String(draft.reference_width)}
            onChange={(event) => setDraft({ ...draft, reference_width: Number(event.target.value) })}
          />
          <TextField
            label={sq.site.ref_next}
            hint={sq.site.ref_next_help}
            type="number"
            min={query.data?.reference_next ?? 0}
            max={9999999999}
            value={String(draft.reference_next)}
            onChange={(event) => setDraft({ ...draft, reference_next: Number(event.target.value) })}
          />
            </div>
        <p className="mt-5 rounded-md border border-border bg-surface-subtle px-4 py-3 text-sm text-text-primary" aria-live="polite">
          <span className="text-text-secondary">{sq.site.ref_preview}: </span>
          <span className="font-mono font-semibold tabular-nums" data-testid="reference-preview">
            {`${draft.reference_prefix.trim()}${draft.reference_separator}${String(draft.reference_next).padStart(draft.reference_width, "0")}`}
          </span>
        </p>
        {draft.reference_next < (query.data?.reference_next ?? 0) ? (
          <p role="alert" className="mt-2 text-sm text-feedback-error">{sq.site.ref_counter_error}</p>
        ) : null}
          </Card>
          <Card header={{ title: sq.site.controls_title, description: sq.site.controls_sub }}>
            <div className="flex flex-col gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="submissions-enabled-switch" className="text-sm font-medium text-text-primary">
                    {sq.site.submissions_enabled}
                  </label>
                  <p className="text-xs text-text-secondary">{sq.site.submissions_enabled_help}</p>
                </div>
                <Switch
                  id="submissions-enabled-switch"
                  checked={draft.submissions_enabled}
                  onCheckedChange={(checked) => setDraft({ ...draft, submissions_enabled: checked })}
                />
              </div>
              <TextareaField
                {...field("maintenance_banner")}
                label={sq.site.maintenance_banner}
                hint={sq.site.maintenance_banner_help}
                rows={2}
                compact
                maxLength={300}
              />
            </div>
          </Card>
        </div>
        <div className="lg:col-span-5">
          <Card
            className="lg:sticky lg:top-20 lg:h-auto"
            header={{
              title: sq.site.preview_title,
              description: (
                <span className="inline-flex items-center rounded-sm border border-border-strong px-2 py-0.5 text-xs font-medium text-text-secondary">
                  {isDirty ? sq.site.preview_unsaved : sq.site.preview_published}
                </span>
              ),
            }}
          >
            <div className="flex flex-col gap-4">
              {!draft.submissions_enabled ? (
                <StatusChip tone="warning" icon={TriangleAlert}>
                  {sq.site.submissions_paused_badge}
                </StatusChip>
              ) : null}
              {draft.maintenance_banner.trim() ? (
                <Alert><span className="whitespace-pre-line">{draft.maintenance_banner}</span></Alert>
              ) : null}
              <div className="flex items-center gap-2.5 border-b border-border pb-4">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-action-primary text-action-primary-text">
                  <ShieldCheck aria-hidden="true" className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-text-primary">
                    {draft.site_name.trim() === "" ? sq.appName : draft.site_name}
                  </span>
                  {draft.site_tagline.trim() === "" ? null : (
                    <span className="truncate text-xs text-text-muted">{draft.site_tagline}</span>
                  )}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {draft.portal_headline.trim() === "" ? null : (
                  <h3 className="font-display text-lg font-semibold text-text-primary">
                    {draft.portal_headline}
                  </h3>
                )}
                <p className="whitespace-pre-line text-sm text-text-secondary">{draft.portal_description}</p>
              </div>
              <p className="text-sm text-text-secondary">
                <span className="font-medium text-text-primary">{sq.site.support_contact}:</span>{" "}
                {draft.support_email}
              </p>
              {draft.footer_note.trim() === "" ? null : (
                <p className="border-t border-border pt-3 text-xs text-text-muted">{draft.footer_note}</p>
              )}
            </div>
          </Card>
        </div>
      </form>
      <section id="smtp" aria-label={sq.smtp.title} tabIndex={-1} className="scroll-mt-16">
        <SmtpCard />
      </section>
      <Card header={{ title: sq.site.backup.title, description: sq.site.backup.sub }}>
        <div className="flex flex-col gap-4">
          <p className="text-xs text-text-secondary">{sq.site.backup.note}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              loading={exporting}
              onClick={handleExportBackup}
            >
              <Download aria-hidden="true" className="size-4" />
              {exporting ? sq.site.backup.exporting : sq.site.backup.exportBtn}
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-text-primary transition-colors duration-fast ease-standard hover:bg-surface-subtle focus-within:ring-2 focus-within:ring-focus-ring">
              <Upload aria-hidden="true" className="size-4" />
              <span>{sq.site.backup.restoreLabel}</span>
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={handleBackupFileChange}
              />
            </label>
          </div>
          <p className="text-xs text-text-muted">{sq.site.backup.restoreHint}</p>
          {backupMessage ? (
            backupMessage.tone === "alert" ? (
              <Alert>{backupMessage.text}</Alert>
            ) : (
              <p role="status" className="text-sm text-text-primary">
                {backupMessage.text}
              </p>
            )
          ) : null}
          {restorePreview && pendingBundle ? (
            <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-subtle p-4">
              <p className="text-sm font-semibold text-text-primary">{sq.site.backup.previewTitle}</p>
              <p className="text-sm text-text-secondary">
                {sq.site.backup.previewSummary(
                  restorePreview.preview.forms_created,
                  restorePreview.preview.forms_updated,
                  restorePreview.preview.versions_added,
                  restorePreview.preview.templates_updated,
                )}
              </p>
              {restorePreview.preview.warnings.length > 0 ? (
                <ul className="list-disc space-y-1 ps-5 text-xs text-text-secondary">
                  {restorePreview.preview.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              ) : null}
              <Alert>{sq.site.backup.restoreWarning}</Alert>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  loading={restoreMutation.isPending}
                  onClick={() => restoreMutation.mutate(restorePreview.bundle)}
                >
                  {restoreMutation.isPending ? sq.site.backup.restoring : sq.site.backup.confirmRestore}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={restoreMutation.isPending}
                  onClick={() => {
                    setPendingBundle(null);
                    setRestorePreview(null);
                  }}
                >
                  {sq.site.backup.cancel}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

export function SmtpCard() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.adminSmtp,
    queryFn: () => api<SmtpOut>("/api/admin/smtp"),
  });
  const [draft, setDraft] = useState<SmtpIn | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ tone: "status" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (draft === null && query.data) {
      setDraft({
        host: query.data.host,
        port: query.data.port,
        security: query.data.security as SmtpIn["security"],
        username: query.data.username,
        from_email: query.data.from_email,
        admin_notify_email: query.data.admin_notify_email,
        password: null,
      });
    }
  }, [draft, query.data]);

  const save = useMutation({
    mutationFn: (body: SmtpIn) =>
      api<SmtpOut>("/api/admin/smtp", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.adminSmtp, data);
      setDraft({
        host: data.host,
        port: data.port,
        security: data.security as SmtpIn["security"],
        username: data.username,
        from_email: data.from_email,
        admin_notify_email: data.admin_notify_email,
        password: null,
      });
      setPassword("");
      setMessage({ tone: "status", text: sq.smtp.saved });
    },
    onError: (err) =>
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : sq.smtp.saveError }),
  });

  const test = useMutation({
    mutationFn: () => api<EmailLogOut>("/api/admin/smtp/test", { method: "POST", body: JSON.stringify({}) }),
    onSuccess: (log) => {
      setMessage({
        tone: log.status === "sent" || log.status === "captured" ? "status" : "error",
        text:
          log.status === "sent"
            ? sq.smtp.testSent
            : log.status === "captured"
              ? sq.smtp.testCaptured
              : `${sq.smtp.testFailed} ${log.error_message}`.trim(),
      });
    },
    onError: (err) =>
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : sq.smtp.testFailed }),
  });

  if (query.isError) return <Alert>{sq.smtp.loadError}</Alert>;
  if (query.isPending || draft === null) {
    return <p className="text-sm text-text-secondary">{sq.smtp.loading}</p>;
  }

  const dirty = password !== "" || JSON.stringify(draft) !== JSON.stringify({ ...query.data, password: null });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ ...draft, password: password.trim() === "" ? null : password });
  };

  return (
    <Card
      header={{
        title: sq.smtp.cardTitle,
        description: sq.smtp.cardSub,
      }}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div>
          <StatusChip tone={query.data?.has_password ? "success" : "neutral"} icon={query.data?.has_password ? CircleCheck : CircleSlash}>
            {query.data?.has_password ? sq.smtp.passwordSet : sq.smtp.passwordEmpty}
          </StatusChip>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={sq.smtp.host}
            value={draft.host}
            autoComplete="off"
            onChange={(event) => setDraft({ ...draft, host: event.target.value })}
          />
          <TextField
            label={sq.smtp.port}
            inputMode="numeric"
            value={String(draft.port)}
            onChange={(event) =>
              setDraft({ ...draft, port: Math.max(1, Math.min(65535, Number(event.target.value) || 0)) })
            }
          />
          <SelectField
            label={sq.smtp.security}
            value={draft.security}
            options={[
              { value: "none", label: sq.smtp.securityNone },
              { value: "starttls", label: sq.smtp.securityStarttls },
              { value: "ssl", label: sq.smtp.securitySsl },
            ]}
            placeholder={sq.smtp.security}
            onChange={(value) => setDraft({ ...draft, security: value as SmtpIn["security"] })}
          />
          <TextField
            label={sq.smtp.username}
            value={draft.username}
            autoComplete="off"
            onChange={(event) => setDraft({ ...draft, username: event.target.value })}
          />
          <TextField
            label={sq.smtp.fromEmail}
            type="email"
            value={draft.from_email}
            onChange={(event) => setDraft({ ...draft, from_email: event.target.value })}
          />
          <TextField
            label={sq.smtp.adminNotify}
            type="email"
            value={draft.admin_notify_email}
            onChange={(event) => setDraft({ ...draft, admin_notify_email: event.target.value })}
          />
          <TextField
            label={sq.smtp.password}
            type="password"
            autoComplete="new-password"
            hint={sq.smtp.passwordKeep}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={save.isPending} disabled={!dirty}>
            {save.isPending ? sq.smtp.saving : sq.smtp.save}
          </Button>
          <Button type="button" variant="secondary" loading={test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? sq.smtp.testing : sq.smtp.test}
          </Button>
          {message ? (
            message.tone === "error" ? (
              <Alert>{message.text}</Alert>
            ) : (
              <p role="status" className="text-sm text-text-primary">
                {message.text}
              </p>
            )
          ) : null}
        </div>
      </form>
    </Card>
  );
}
