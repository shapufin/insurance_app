import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, CheckCircle2, Copy, FilePenLine, FolderKanban, Plus, Search, Trash2 } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { components } from "../../../types/api";
import { api, ApiError } from "../../../lib/api";
import { useDateTime } from "../../../lib/useDateTime";
import { useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import { queryKeys } from "../../../lib/queryKeys";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { Table, TBody, Td, THead, Th, Tr } from "../../../components/ui/Table";
import { tabsTriggerClass } from "../../../components/ui/Tabs";
import { TextareaField } from "../../../components/ui/TextareaField";
import { TextField } from "../../../components/ui/TextField";
import { cn } from "../../../lib/cn";
import { toPayload } from "../formBuilder/draft";
import { FORM_TEMPLATES, type FormTemplateId } from "../formBuilder/templates";

type AdminFormPageOut = components["schemas"]["AdminFormPageOut"];
type AdminFormDetailOut = components["schemas"]["AdminFormDetailOut"];
type StatusFilter = "all" | "draft" | "published" | "retired";
type LifecycleAction = { kind: "delete" | "retire"; key: string; title: string };

const PAGE_SIZE = 20;
const KEY_REGEX = /^[a-z][a-z0-9_-]{0,39}$/;
const STATUS_VALUES: StatusFilter[] = ["all", "draft", "published", "retired"];

function slugifyFormKey(title: string): string {
  const folded = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  let slug = folded
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return "";
  if (!/^[a-z]/.test(slug)) slug = `f-${slug}`;
  return slug.slice(0, 40).replace(/-+$/g, "");
}

function formStatusChip(m: AdminMessages, status: "draft" | "published" | "retired") {
  if (status === "published") {
    return (
      <StatusChip tone="success" icon={CheckCircle2}>
        {m.admin.form.state.published}
      </StatusChip>
    );
  }
  if (status === "retired") {
    return (
      <StatusChip tone="neutral" icon={Archive}>
        {m.admin.form.state.retired}
      </StatusChip>
    );
  }
  return (
    <StatusChip tone="warning" icon={FilePenLine}>
      <span className="text-text-primary">{m.admin.form.state.draft}</span>
    </StatusChip>
  );
}

export function AdminFormsCatalogPage() {
  const m = useMessages();
  const formatDate = useDateTime();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawStatus = searchParams.get("status") ?? "all";
  const status: StatusFilter = STATUS_VALUES.includes(rawStatus as StatusFilter)
    ? (rawStatus as StatusFilter)
    : "all";
  const search = (searchParams.get("search") ?? "").trim();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<FormTemplateId>("blank");
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [formErrors, setFormErrors] = useState<{ title?: string; key?: string; server?: string }>({});
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [lifecycleAction, setLifecycleAction] = useState<LifecycleAction | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const f = m.admin.forms;

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const handle = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set("search", trimmed);
      else next.delete("search");
      next.delete("page");
      setSearchParams(next, { replace: true });
    }, 200);
    return () => window.clearTimeout(handle);
  }, [searchInput, search, searchParams, setSearchParams]);

  const query = useQuery({
    queryKey: queryKeys.adminForms({ search, status, page }),
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
        status,
      });
      if (search) params.set("search", search);
      return api<AdminFormPageOut>(`/api/admin/forms?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const createMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      key: string;
      description: string;
      templateId: FormTemplateId;
    }) => {
      const tpl = FORM_TEMPLATES.find((t) => t.id === payload.templateId);
      const tplFields = tpl ? tpl.buildFields() : [];
      const draftPayload =
        tplFields.length > 0
          ? toPayload(tplFields, 1, {
              title: payload.title,
              description: payload.description,
              design: "classic",
              design_tokens: { surface: "paper", accent: "blue", density: "comfortable", corners: "soft" },
            }).fields
          : [];
      return api<AdminFormDetailOut>("/api/admin/forms", {
        method: "POST",
        body: JSON.stringify({
          title: payload.title,
          key: payload.key,
          description: payload.description,
          fields: draftPayload,
        }),
      });
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
      setCreateOpen(false);
      navigate(`/admin/forms/${encodeURIComponent(created.key)}`);
    },
    onError: (err) => {
      setFormErrors((prev) => ({
        ...prev,
        server: err instanceof ApiError ? err.message : m.errors.generic,
      }));
    },
  });

  const cloneMutation = useMutation({
    mutationFn: (sourceKey: string) =>
      api<AdminFormDetailOut>(`/api/admin/forms/${encodeURIComponent(sourceKey)}/clone`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: async (cloned) => {
      setCloneError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
      navigate(`/admin/forms/${encodeURIComponent(cloned.key)}`);
    },
    onError: (err) => {
      setCloneError(err instanceof ApiError ? err.message : f.cloneError);
    },
  });

  const lifecycleMutation = useMutation({
    mutationFn: async (action: LifecycleAction) => {
      const encodedKey = encodeURIComponent(action.key);
      const detail = await api<AdminFormDetailOut>(`/api/admin/forms/${encodedKey}`);
      if (action.kind === "delete") {
        await api<void>(
          `/api/admin/forms/${encodedKey}?draft_revision=${detail.draft_revision}`,
          { method: "DELETE" },
        );
      } else {
        await api<AdminFormDetailOut>(`/api/admin/forms/${encodedKey}/retire`, {
          method: "POST",
          body: JSON.stringify({ draft_revision: detail.draft_revision }),
        });
      }
      return action;
    },
    onSuccess: async (action) => {
      setLifecycleAction(null);
      setLifecycleError(null);
      setLifecycleNotice(action.kind === "delete" ? f.deleted : m.admin.form.retired);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminForm(action.key) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.portalFormsRoot }),
        queryClient.invalidateQueries({ queryKey: queryKeys.publishedForm(action.key) }),
      ]);
      if (page > 1 && query.data?.items.length === 1) {
        const next = new URLSearchParams(searchParams);
        if (page === 2) next.delete("page");
        else next.set("page", String(page - 1));
        setSearchParams(next, { replace: true });
      }
    },
    onError: async (err, action) => {
      if (err instanceof ApiError && err.status === 409) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot }),
          queryClient.invalidateQueries({ queryKey: queryKeys.adminForm(action.key) }),
          query.refetch(),
        ]);
        try {
          const latest = await api<AdminFormDetailOut>(`/api/admin/forms/${encodeURIComponent(action.key)}`);
          queryClient.setQueryData(queryKeys.adminForm(action.key), latest);
        } catch {
          // Keep the confirmation open with the server conflict so the admin can review it.
        }
      }
      setLifecycleError(err instanceof ApiError ? err.message : f.deleteError);
    },
  });

  const setStatus = (nextStatus: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextStatus === "all") next.delete("status");
    else next.set("status", nextStatus);
    next.delete("page");
    setSearchParams(next);
  };

  const goToPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete("page");
    else next.set("page", String(nextPage));
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchInput("");
    setSearchParams({});
  };

  const openCreateDialog = () => {
    setSelectedTemplate("blank");
    setTitle("");
    setTitleTouched(false);
    setKeyInput("");
    setKeyTouched(false);
    setDescription("");
    setFormErrors({});
    setCreateOpen(true);
  };

  const selectTemplate = (templateId: FormTemplateId) => {
    setSelectedTemplate(templateId);
    const tpl = FORM_TEMPLATES.find((t) => t.id === templateId);
    if (!titleTouched && tpl) {
      setTitle(tpl.defaultTitle);
      if (!keyTouched) setKeyInput(slugifyFormKey(tpl.defaultTitle));
      setFormErrors((prev) => ({ ...prev, title: undefined, key: undefined, server: undefined }));
    }
  };

  const onCreateSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanKey = (keyTouched ? keyInput : slugifyFormKey(cleanTitle)).trim().toLowerCase();
    const nextErrors: { title?: string; key?: string } = {};
    if (!cleanTitle) nextErrors.title = m.admin.forms.createDialog.titleRequired;
    if (!cleanKey || !KEY_REGEX.test(cleanKey)) nextErrors.key = m.admin.forms.createDialog.keyInvalid;
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }
    setFormErrors({});
    createMutation.mutate({
      title: cleanTitle,
      key: cleanKey,
      description: description.trim(),
      templateId: selectedTemplate,
    });
  };

  const rows = query.data?.items ?? [];
  const totalCount = query.data?.total_count ?? 0;
  const hasMore = query.data?.has_more ?? false;
  const hasActiveFilter = status !== "all" || search !== "";
  const openLifecycleAction = (action: LifecycleAction) => {
    setLifecycleError(null);
    setLifecycleNotice(null);
    setLifecycleAction(action);
  };

  return (
    <section aria-labelledby="forms-catalog-title" className="flex flex-col gap-6">
      <PageHeader
        id="forms-catalog-title"
        title={f.title}
        description={f.subtitle}
        actions={
          <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
            <Dialog.Trigger asChild>
              <Button onClick={openCreateDialog}>
                <Plus aria-hidden="true" className="size-4" />
                {f.createAction}
              </Button>
            </Dialog.Trigger>
            <Dialog.Content>
              <Dialog.Title>{f.createDialog.title}</Dialog.Title>
              <Dialog.Description>{f.createDialog.description}</Dialog.Description>
              <form className="flex flex-col gap-4" noValidate onSubmit={onCreateSubmit}>
                {formErrors.server ? <Alert>{formErrors.server}</Alert> : null}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-text-secondary">
                    {f.createDialog.templatesTitle}
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {FORM_TEMPLATES.map((tpl) => {
                      const active = selectedTemplate === tpl.id;
                      const copy = f.createDialog.templates[tpl.id];
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-pressed={active}
                          disabled={createMutation.isPending}
                          onClick={() => selectTemplate(tpl.id)}
                          className={cn(
                            "flex flex-col gap-0.5 rounded-md border p-2.5 text-start transition-colors duration-fast ease-standard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-50 motion-reduce:transition-none",
                            active
                              ? "border-action-primary bg-action-primary-tint"
                              : "border-border bg-surface hover:border-border-hover hover:bg-surface-subtle",
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-text-primary">{copy.title}</span>
                            {active ? (
                              <Check aria-hidden="true" className="size-4 shrink-0 text-action-primary" />
                            ) : null}
                          </span>
                          <span className="text-xs text-text-secondary">{copy.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-text-muted">{f.createDialog.templatesHint}</p>
                </div>
                <TextField
                  label={f.createDialog.formTitle}
                  value={title}
                  maxLength={150}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitleTouched(true);
                    setTitle(nextTitle);
                    if (!keyTouched) setKeyInput(slugifyFormKey(nextTitle));
                    setFormErrors((prev) => ({ ...prev, title: undefined, server: undefined }));
                  }}
                  error={formErrors.title}
                  required
                />
                <TextField
                  label={f.createDialog.formKey}
                  value={keyInput}
                  maxLength={40}
                  hint={f.createDialog.keyHint}
                  className="font-mono"
                  onChange={(e) => {
                    setKeyTouched(true);
                    setKeyInput(e.target.value.toLowerCase());
                    setFormErrors((prev) => ({ ...prev, key: undefined, server: undefined }));
                  }}
                  error={formErrors.key}
                />
                <TextareaField
                  label={f.createDialog.formDescription}
                  value={description}
                  maxLength={500}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <Dialog.Close asChild>
                    <Button variant="secondary" disabled={createMutation.isPending}>
                      {f.createDialog.cancel}
                    </Button>
                  </Dialog.Close>
                  <Button type="submit" loading={createMutation.isPending}>
                    {createMutation.isPending ? f.createDialog.submitting : f.createDialog.submit}
                  </Button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Root>
        }
      />

      <Card padding={5}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <TextField
              label={f.searchLabel}
              placeholder={f.searchPlaceholder}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="ps-9"
            />
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 size-4 text-text-muted sm:bottom-2.5"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-xs font-medium text-text-secondary">{f.statusLabel}</span>
            <div
              role="tablist"
              aria-label={f.statusLabel}
              className="flex max-w-full items-center gap-1 overflow-x-auto rounded-md bg-surface-subtle p-1"
              onKeyDown={(event) => {
                const idx = STATUS_VALUES.indexOf(status);
                let nextIdx: number | null = null;
                if (event.key === "ArrowRight") nextIdx = (idx + 1) % STATUS_VALUES.length;
                else if (event.key === "ArrowLeft")
                  nextIdx = (idx - 1 + STATUS_VALUES.length) % STATUS_VALUES.length;
                else if (event.key === "Home") nextIdx = 0;
                else if (event.key === "End") nextIdx = STATUS_VALUES.length - 1;
                if (nextIdx !== null) {
                  event.preventDefault();
                  const nextStatus = STATUS_VALUES[nextIdx];
                  setStatus(nextStatus);
                  requestAnimationFrame(() =>
                    document.getElementById(`status-tab-${nextStatus}`)?.focus(),
                  );
                }
              }}
            >
              {STATUS_VALUES.map((val) => {
                const active = status === val;
                return (
                  <button
                    key={val}
                    id={`status-tab-${val}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls="admin-forms-results"
                    data-state={active ? "active" : "inactive"}
                    onClick={() => setStatus(val)}
                    className={tabsTriggerClass}
                  >
                    {f.filters[val]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <div id="admin-forms-results" role="tabpanel" aria-labelledby={`status-tab-${status}`} className="flex flex-col gap-6">
      {cloneError ? <Alert>{cloneError}</Alert> : null}
      {lifecycleNotice ? <p role="status" className="text-sm text-text-primary">{lifecycleNotice}</p> : null}

      {query.isPending ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{f.loading}</p>
          <Table className="min-w-0 sm:min-w-xl">
            <TBody>
              {[0, 1, 2].map((i) => (
                <Tr key={i}>
                  <Td><Skeleton className="h-4 w-40" /></Td>
                  <Td><Skeleton className="h-4 w-20" /></Td>
                  <Td><Skeleton className="h-4 w-24" /></Td>
                  <Td className="hidden md:table-cell"><Skeleton className="h-4 w-28" /></Td>
                  <Td numeric><Skeleton className="h-8 w-20" /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}

      {query.isError ? (
        <Alert>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{f.error}</span>
            <Button size="sm" variant="secondary" onClick={() => query.refetch()}>
              {f.retry}
            </Button>
          </div>
        </Alert>
      ) : null}

      {query.isSuccess && rows.length === 0 ? (
        <div
          tabIndex={0}
          role="region"
          aria-label={hasActiveFilter ? f.filteredEmptyTitle : f.emptyTitle}
          className="overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          {hasActiveFilter ? (
            <EmptyState
              bare
              icon={FolderKanban}
              title={f.filteredEmptyTitle}
              body={f.filteredEmptyBody}
              action={
                <Button variant="secondary" onClick={resetFilters}>
                  {f.resetFilters}
                </Button>
              }
            />
          ) : (
            <EmptyState
              bare
              icon={FolderKanban}
              title={f.emptyTitle}
              body={f.emptyBody}
              action={
                <Button onClick={openCreateDialog}>
                  <Plus aria-hidden="true" className="size-4" />
                  {f.createAction}
                </Button>
              }
            />
          )}
        </div>
      ) : null}

      {query.isSuccess && rows.length > 0 ? (
        <>
          <Table className="min-w-0 sm:min-w-xl">
            <THead className="hidden sm:table-row">
              <Th>{f.columns.form}</Th>
              <Th>{f.columns.status}</Th>
              <Th>{f.columns.version}</Th>
              <Th className="hidden md:table-cell">{f.columns.updated}</Th>
              <Th numeric>{f.columns.action}</Th>
            </THead>
            <TBody>
              {rows.map((row) => (
                <Tr key={`${row.key}-mobile`} className="sm:hidden">
                  <Td colSpan={5}>
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-text-primary break-words">{row.title}</p>
                          <p className="font-mono text-xs text-text-muted break-all">{row.key}</p>
                        </div>
                        {formStatusChip(m, row.status)}
                      </div>
                      <dl className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <dt className="text-xs text-text-secondary">{f.columns.version}</dt>
                          <dd className="font-mono tabular-nums text-text-primary">
                            {row.latest_version !== null
                              ? m.admin.form.version(row.latest_version)
                              : m.admin.form.noVersion}
                            {" · "}
                            {f.fieldsCount(row.field_count)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-text-secondary">{f.columns.updated}</dt>
                          <dd className="font-mono tabular-nums text-text-secondary">
                            {formatDate(row.updated_at)}
                          </dd>
                        </div>
                      </dl>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="secondary" size="sm" className="flex-1">
                          <Link to={`/admin/forms/${encodeURIComponent(row.key)}`}>
                            {row.is_retired ? f.viewAction : f.editAction}
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={cloneMutation.isPending}
                          onClick={() => cloneMutation.mutate(row.key)}
                        >
                          <Copy aria-hidden="true" className="size-3.5" />
                          {f.cloneAction}
                        </Button>
                        {row.status === "draft" ? (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={lifecycleMutation.isPending}
                            onClick={() => openLifecycleAction({ kind: "delete", key: row.key, title: row.title })}
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            {f.deleteAction}
                          </Button>
                        ) : row.status === "published" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={lifecycleMutation.isPending}
                            onClick={() => openLifecycleAction({ kind: "retire", key: row.key, title: row.title })}
                          >
                            <Archive aria-hidden="true" className="size-3.5" />
                            {f.archiveAction}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </Td>
                </Tr>
              ))}
              {rows.map((row) => (
                <Tr key={row.key} className="hidden sm:table-row">
                  <Td>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium text-text-primary break-words">{row.title}</span>
                      <span className="font-mono text-xs text-text-muted">{row.key}</span>
                    </div>
                  </Td>
                  <Td>{formStatusChip(m, row.status)}</Td>
                  <Td>
                    <div className="flex flex-col gap-0.5 text-xs">
                      <span className="font-mono tabular-nums text-text-primary">
                        {row.latest_version !== null
                          ? m.admin.form.version(row.latest_version)
                          : m.admin.form.noVersion}
                      </span>
                      <span className="text-text-secondary">{f.fieldsCount(row.field_count)}</span>
                    </div>
                  </Td>
                  <Td className="hidden font-mono text-xs tabular-nums text-text-secondary md:table-cell">
                    {formatDate(row.updated_at)}
                  </Td>
                  <Td numeric>
                    <div className="inline-flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={cloneMutation.isPending}
                        onClick={() => cloneMutation.mutate(row.key)}
                      >
                        <Copy aria-hidden="true" className="size-3.5" />
                        {f.cloneAction}
                      </Button>
                      <Button asChild variant="secondary" size="sm">
                        <Link to={`/admin/forms/${encodeURIComponent(row.key)}`}>
                          {row.is_retired ? f.viewAction : f.editAction}
                        </Link>
                      </Button>
                      {row.status === "draft" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={lifecycleMutation.isPending}
                          onClick={() => openLifecycleAction({ kind: "delete", key: row.key, title: row.title })}
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                          {f.deleteAction}
                        </Button>
                      ) : row.status === "published" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={lifecycleMutation.isPending}
                          onClick={() => openLifecycleAction({ kind: "retire", key: row.key, title: row.title })}
                        >
                          <Archive aria-hidden="true" className="size-3.5" />
                          {f.archiveAction}
                        </Button>
                      ) : null}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>

          {page > 1 || hasMore || totalCount > rows.length ? (
            <nav aria-label={m.admin.submissions.page(page)} className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                {m.admin.submissions.newer}
              </Button>
              <p className="font-mono text-sm tabular-nums text-text-secondary">
                {m.admin.submissions.page(page)} · {f.totalCount(totalCount)}
              </p>
              <Button variant="secondary" size="sm" disabled={!hasMore} onClick={() => goToPage(page + 1)}>
                {m.admin.submissions.older}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
      </div>

      <Dialog.Root
        open={lifecycleAction !== null}
        onOpenChange={(open) => {
          if (!open && !lifecycleMutation.isPending) {
            setLifecycleAction(null);
            setLifecycleError(null);
          }
        }}
      >
        <Dialog.Content>
          <Dialog.Title>
            {lifecycleAction?.kind === "delete" ? f.deleteTitle : m.admin.form.retireConfirmTitle}
          </Dialog.Title>
          <Dialog.Description>
            {lifecycleAction?.kind === "delete"
              ? f.deleteBody(lifecycleAction.title)
              : m.admin.form.retireConfirmBody}
          </Dialog.Description>
          {lifecycleError ? <Alert>{lifecycleError}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={lifecycleMutation.isPending}>
                {m.admin.form.confirmCancel}
              </Button>
            </Dialog.Close>
            <Button
              variant={lifecycleAction?.kind === "delete" ? "destructive" : "primary"}
              loading={lifecycleMutation.isPending}
              disabled={lifecycleAction === null}
              onClick={() => {
                if (lifecycleAction) lifecycleMutation.mutate(lifecycleAction);
              }}
            >
              {lifecycleAction?.kind === "delete" ? f.deleteConfirm : m.admin.form.retireConfirmAction}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </section>
  );
}
