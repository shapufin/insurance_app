import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, CheckCircle2, ChevronDown, Code2, FilePenLine, Redo2, Undo2 } from "lucide-react";
import { Link, useBlocker, useParams } from "react-router";
import { api, ApiError } from "../../../lib/api";
import { sq } from "../../../lib/messages";
import { queryKeys } from "../../../lib/queryKeys";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { Dialog } from "../../../components/ui/Dialog";
import { IconButton } from "../../../components/ui/IconButton";
import { PageHeader } from "../../../components/ui/PageHeader";
import { StatusChip } from "../../../components/ui/StatusChip";
import { tabsTriggerClass } from "../../../components/ui/Tabs";
import { TextField } from "../../../components/ui/TextField";
import { TextareaField } from "../../../components/ui/TextareaField";
import { FieldCanvas } from "./FieldCanvas";
import { FormDesignManager } from "./FormDesignManager";
import { FieldInspector } from "./FieldInspector";
import { FieldPalette } from "./FieldPalette";
import { FormPreviewPane } from "./FormPreviewPane";
import { JsonSchemaEditor } from "./JsonSchemaEditor";
import { PublishBar } from "./PublishBar";
import {
  OPTION_TYPES,
  diffAgainstPublished,
  duplicateField,
  fromServer,
  newField,
  newPresetField,
  newRowKey,
  newUid,
  parseDraftJson,
  signature,
  toDraftJson,
  toPayload,
  validate,
  type AdminFormDetail,
  type DraftField,
  type DraftOption,
  type FieldPresetId,
  type FieldType,
  type FormDesign,
  type DesignTokens,
  type FormMetaDraft,
  type FormPublishOut,
} from "./draft";

type EditorMode = "visual" | "json" | "preview";
type HistoryState = {
  present: DraftField[] | null;
  past: DraftField[][];
  future: DraftField[][];
};
const EMPTY_HISTORY: HistoryState = { present: null, past: [], future: [] };
const DEFAULT_DESIGN_TOKENS: DesignTokens = { surface: "paper", accent: "blue", density: "comfortable", corners: "soft" };
type NarrowPane = "palette" | "canvas" | "inspector";
const PRIMARY_MODES: EditorMode[] = ["visual", "preview"];
const NARROW_PANES: NarrowPane[] = ["palette", "canvas", "inspector"];

function statusChip(status: "draft" | "published" | "retired") {
  if (status === "published") {
    return (
      <StatusChip tone="success" icon={CheckCircle2}>
        {sq.admin.form.state.published}
      </StatusChip>
    );
  }
  if (status === "retired") {
    return (
      <StatusChip tone="neutral" icon={Archive}>
        {sq.admin.form.state.retired}
      </StatusChip>
    );
  }
  return (
    <StatusChip tone="warning" icon={FilePenLine}>
      <span className="text-text-primary">{sq.admin.form.state.draft}</span>
    </StatusChip>
  );
}

export function FormBuilderPage() {
  const { key } = useParams();
  const formKey = key ?? "default";
  const queryClient = useQueryClient();

  const draftQuery = useQuery({
    queryKey: queryKeys.adminForm(formKey),
    queryFn: () => api<AdminFormDetail>(`/api/admin/forms/${encodeURIComponent(formKey)}`),
    retry: false,
    // Refetch would replace the saved baseline under unsaved local edits. Refetch only on explicit actions.
    refetchOnWindowFocus: false,
  });

  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [fieldState, setFieldState] = useState<HistoryState>(EMPTY_HISTORY);
  const local = fieldState.present;
  const resetFields = (next: DraftField[] | null) =>
    setFieldState({ present: next, past: [], future: [] });
  const [meta, setMeta] = useState<FormMetaDraft>({ title: "", description: "", design: "classic", design_tokens: DEFAULT_DESIGN_TOKENS });
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [mode, setMode] = useState<EditorMode>("visual");
  const [narrowPane, setNarrowPane] = useState<NarrowPane>("canvas");
  const [jsonText, setJsonText] = useState("");
  const [jsonErrors, setJsonErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [conflictRemote, setConflictRemote] = useState<AdminFormDetail | null>(null);
  const [retireConfirmOpen, setRetireConfirmOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const advancedMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!advancedOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (advancedMenuRef.current && !advancedMenuRef.current.contains(event.target as Node)) {
        setAdvancedOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [advancedOpen]);

  useEffect(() => {
    setLoadedKey(null);
    resetFields(null);
    setSelectedUid(null);
    setMode("visual");
    setNarrowPane("canvas");
    setJsonText("");
    setJsonErrors([]);
    setMessage(null);
    setConflictRemote(null);
    setRetireConfirmOpen(false);
    setAdvancedOpen(false);
  }, [formKey]);

  useEffect(() => {
    if (draftQuery.data && (loadedKey !== formKey || local === null)) {
      const serverFields = fromServer(draftQuery.data);
      setLoadedKey(formKey);
      resetFields(serverFields);
      setMeta({
        title: draftQuery.data.title,
        description: draftQuery.data.description,
        design: (draftQuery.data.design ?? "classic") as FormDesign,
        design_tokens: draftQuery.data.design_tokens as DesignTokens,
      });
      setJsonText(toDraftJson(serverFields));
      setJsonErrors([]);
    }
  }, [draftQuery.data, formKey, loadedKey, local]);

  const saved = useMemo(
    () => (draftQuery.data ? fromServer(draftQuery.data) : []),
    [draftQuery.data],
  );
  const savedMeta = useMemo<FormMetaDraft>(
    () => ({
      title: draftQuery.data?.title ?? "",
      description: draftQuery.data?.description ?? "",
      design: (draftQuery.data?.design ?? "classic") as FormDesign,
      design_tokens: (draftQuery.data?.design_tokens as DesignTokens | undefined) ?? DEFAULT_DESIGN_TOKENS,
    }),
    [draftQuery.data],
  );

  const fields = local ?? [];
  const metaTitleInvalid = meta.title.trim() === "";
  const unsaved =
    local !== null &&
    signature(local, meta) !== signature(saved, savedMeta);
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);
  const errors = useMemo(() => validate(fields), [fields]);
  const blocked = metaTitleInvalid || Object.keys(errors).length > 0;
  const activeFieldCount = useMemo(() => fields.filter((f) => f.is_active).length, [fields]);
  const changes = useMemo(() => {
    const fieldChanges = diffAgainstPublished(fields, draftQuery.data?.published_fields ?? []);
    const designChanged =
      draftQuery.data?.latest_version !== null &&
      draftQuery.data?.latest_version !== undefined &&
      JSON.stringify(meta.design_tokens) !== JSON.stringify(draftQuery.data.published_design_tokens);
    return designChanged
      ? [...fieldChanges, { kind: "changed" as const, label: sq.admin.form.designChanged }]
      : fieldChanges;
  }, [fields, draftQuery.data, meta.design_tokens]);
  const selected = fields.find((f) => f.uid === selectedUid) ?? null;
  const isRetired = draftQuery.data?.is_retired ?? false;

  const applyServerState = (detail: AdminFormDetail, nextMessage: string | null) => {
    queryClient.setQueryData(queryKeys.adminForm(formKey), detail);
    const nextFields = fromServer(detail);
    resetFields(nextFields);
    setMeta({
      title: detail.title,
      description: detail.description,
      design: (detail.design ?? "classic") as FormDesign,
      design_tokens: detail.design_tokens as DesignTokens,
    });
    setJsonText(toDraftJson(nextFields));
    setJsonErrors([]);
    setSelectedUid(null);
    setConflictRemote(null);
    setMessage(nextMessage);
  };

  const fetchRemoteConflict = async () => {
    try {
      const latest = await api<AdminFormDetail>(`/api/admin/forms/${encodeURIComponent(formKey)}`);
      setConflictRemote(latest);
    } catch {
      // Keep conflict state visible with reload option even if secondary read fails.
    }
  };

  const saveMutation = useMutation({
    mutationFn: (vars: { fields: DraftField[]; meta: FormMetaDraft; draftRevision: number }) =>
      api<AdminFormDetail>(`/api/admin/forms/${encodeURIComponent(formKey)}/draft`, {
        method: "PUT",
        body: JSON.stringify(toPayload(vars.fields, vars.draftRevision, vars.meta)),
      }),
    onSuccess: async (data) => {
      applyServerState(data, sq.admin.form.saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setMessage(error.message);
        await fetchRemoteConflict();
        return;
      }
      setMessage(error instanceof ApiError ? error.message : sq.admin.form.saveError);
    },
  });

  const publishMutation = useMutation({
    mutationFn: (vars: { draftRevision: number; expectedLatestVersion: number | null }) =>
      api<FormPublishOut>(`/api/admin/forms/${encodeURIComponent(formKey)}/publish`, {
        method: "POST",
        body: JSON.stringify({
          draft_revision: vars.draftRevision,
          expected_latest_version: vars.expectedLatestVersion,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminForm(formKey) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
      await queryClient.invalidateQueries({ queryKey: queryKeys.portalFormsRoot });
      await queryClient.invalidateQueries({ queryKey: queryKeys.publishedForm(formKey) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.schema });
      setConflictRemote(null);
      setMessage(sq.admin.form.published);
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setMessage(error.message);
        await fetchRemoteConflict();
        return;
      }
      setMessage(error instanceof ApiError ? error.message : sq.admin.form.publishError);
    },
  });

  const retireMutation = useMutation({
    mutationFn: (vars: { draftRevision: number }) =>
      api<AdminFormDetail>(`/api/admin/forms/${encodeURIComponent(formKey)}/retire`, {
        method: "POST",
        body: JSON.stringify({ draft_revision: vars.draftRevision }),
      }),
    onSuccess: async (data) => {
      setRetireConfirmOpen(false);
      applyServerState(data, sq.admin.form.retired);
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
      await queryClient.invalidateQueries({ queryKey: queryKeys.portalFormsRoot });
      await queryClient.invalidateQueries({ queryKey: queryKeys.publishedForm(formKey) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.schema });
    },
    onError: async (error) => {
      setRetireConfirmOpen(false);
      if (error instanceof ApiError && error.status === 409) {
        setMessage(error.message);
        await fetchRemoteConflict();
        return;
      }
      setMessage(error instanceof ApiError ? error.message : sq.errors.generic);
    },
  });

  const busy = saveMutation.isPending
    ? "saving"
    : publishMutation.isPending
      ? "publishing"
      : retireMutation.isPending
        ? "retiring"
        : "idle";

  const canUndo = fieldState.past.length > 0 && !isRetired && busy === "idle";
  const canRedo = fieldState.future.length > 0 && !isRetired && busy === "idle";

  const undo = () => {
    if (!canUndo || !local) return;
    const prev = fieldState.past[fieldState.past.length - 1];
    setFieldState((state) => {
      if (!state.present || state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        present: previous,
        past: state.past.slice(0, -1),
        future: [state.present, ...state.future.slice(0, 24)],
      };
    });
    if (mode === "json") {
      setJsonText(toDraftJson(prev));
      setJsonErrors([]);
    }
  };

  const redo = () => {
    if (!canRedo || !local) return;
    const next = fieldState.future[0];
    setFieldState((state) => {
      if (!state.present || state.future.length === 0) return state;
      const [head, ...rest] = state.future;
      return {
        present: head,
        past: [...state.past.slice(-24), state.present],
        future: rest,
      };
    });
    if (mode === "json") {
      setJsonText(toDraftJson(next));
      setJsonErrors([]);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (event.key.toLowerCase() === "z" && !event.shiftKey && canUndo) {
        event.preventDefault();
        undo();
      } else if ((event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey)) && canRedo) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (draftQuery.isPending || (draftQuery.isSuccess && (local === null || loadedKey !== formKey))) {
    return <p className="text-sm text-text-secondary">{sq.admin.form.loading}</p>;
  }
  if (draftQuery.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/admin/forms"
          className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
          {sq.admin.form.backToCatalog}
        </Link>
        <Alert>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{draftQuery.error instanceof ApiError ? draftQuery.error.message : sq.admin.form.error}</span>
            <Button size="sm" variant="secondary" onClick={() => draftQuery.refetch()}>
              {sq.admin.form.retry}
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const serverData = draftQuery.data;

  const commitLocal = (updater: (prev: DraftField[] | null) => DraftField[] | null) => {
    setFieldState((state) => {
      const next = updater(state.present);
      if (!next || next === state.present) return state;
      return {
        present: next,
        past: state.present ? [...state.past.slice(-24), state.present] : state.past,
        future: [],
      };
    });
  };

  const updateField = (uid: string, patch: Partial<DraftField>) =>
    commitLocal((prev) => (prev ?? []).map((f) => (f.uid === uid ? { ...f, ...patch } : f)));

  const focusInspectorLabel = () => {
    setNarrowPane("inspector");
    requestAnimationFrame(() => {
      const el = document.getElementById("inspector-label");
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "instant" });
        el.focus({ preventScroll: true });
      }
    });
  };

  const add = (type: FieldType) => {
    if (isRetired) return;
    const field = newField(type, "");
    commitLocal((prev) => [...(prev ?? []), field]);
    setSelectedUid(field.uid);
    setMessage(sq.admin.form.added);
    focusInspectorLabel();
  };

  const addPreset = (preset: FieldPresetId) => {
    if (isRetired) return;
    const field = newPresetField(preset, fields);
    commitLocal((prev) => [...(prev ?? []), field]);
    setSelectedUid(field.uid);
    setMessage(sq.admin.form.added);
    focusInspectorLabel();
  };

  const insertAt = (index: number, type: FieldType) => {
    if (isRetired) return;
    const field = newField(type, "");
    commitLocal((prev) => {
      const next = [...(prev ?? [])];
      next.splice(index, 0, field);
      return next;
    });
    setSelectedUid(field.uid);
    setMessage(sq.admin.form.added);
    focusInspectorLabel();
  };

  const duplicate = (uid: string) => {
    if (isRetired) return;
    const list = fields;
    const idx = list.findIndex((f) => f.uid === uid);
    if (idx < 0) return;
    const copy = duplicateField(list[idx], list);
    commitLocal((prev) => {
      const current = prev ?? [];
      const curIdx = current.findIndex((f) => f.uid === uid);
      if (curIdx < 0) return current;
      const next = [...current];
      next.splice(curIdx + 1, 0, copy);
      return next;
    });
    setSelectedUid(copy.uid);
    setMessage(sq.admin.form.duplicated);
  };

  const remove = (uid: string) => {
    if (isRetired) return;
    commitLocal((prev) => (prev ?? []).filter((f) => f.uid !== uid));
    setSelectedUid((curr) => (curr === uid ? null : curr));
    setMessage(sq.admin.form.removed);
    setNarrowPane("canvas");
    requestAnimationFrame(() => document.getElementById("canvas-title")?.focus());
  };

  const move = (uid: string, direction: -1 | 1) => {
    if (isRetired) return;
    const idx = fields.findIndex((f) => f.uid === uid);
    if (idx < 0) return;
    const key = fields[idx].row_key;
    // Row fields move as one block so a row never splits.
    let start = idx;
    let end = idx;
    if (key) {
      while (start > 0 && fields[start - 1].row_key === key) start -= 1;
      while (end < fields.length - 1 && fields[end + 1].row_key === key) end += 1;
    }
    let swapStart: number;
    let swapEnd: number;
    if (direction < 0) {
      if (start === 0) return;
      swapEnd = start - 1;
      swapStart = swapEnd;
      const neighbourKey = fields[swapEnd].row_key;
      if (neighbourKey) {
        while (swapStart > 0 && fields[swapStart - 1].row_key === neighbourKey) swapStart -= 1;
      }
    } else {
      if (end === fields.length - 1) return;
      swapStart = end + 1;
      swapEnd = swapStart;
      const neighbourKey = fields[swapStart].row_key;
      if (neighbourKey) {
        while (swapEnd < fields.length - 1 && fields[swapEnd + 1].row_key === neighbourKey) {
          swapEnd += 1;
        }
      }
    }
    commitLocal((prev) => {
      const list = [...(prev ?? [])];
      const blockSelf = list.slice(start, end + 1);
      const blockNeighbour = list.slice(swapStart, swapEnd + 1);
      const before = list.slice(0, Math.min(start, swapStart));
      const after = list.slice(Math.max(end, swapEnd) + 1);
      return direction < 0
        ? [...before, ...blockSelf, ...blockNeighbour, ...after]
        : [...before, ...blockNeighbour, ...blockSelf, ...after];
    });
    const targetPos = direction < 0 ? swapStart : start + 1;
    setMessage(
      sq.admin.form.dragMoved(
        fields[idx].label.trim() || sq.admin.form.label,
        targetPos + 1,
        fields.length,
      ),
    );
  };

  const reorder = (fromIndex: number, toIndex: number) => {
    if (isRetired || fromIndex === toIndex) return;
    const moved = fields[fromIndex];
    commitLocal((prev) => {
      const list = [...(prev ?? [])];
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
        return list;
      }
      const [item] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, item);
      return list;
    });
    if (moved) {
      setMessage(
        sq.admin.form.dragMoved(
          moved.label.trim() || sq.admin.form.label,
          toIndex + 1,
          fields.length,
        ),
      );
    }
  };

  const changeType = (uid: string, type: FieldType) => {
    if (isRetired) return;
    commitLocal((prev) =>
      (prev ?? []).map((f) => {
        if (f.uid !== uid) return f;
        const needsOptions = OPTION_TYPES.includes(type) && f.options.length === 0;
        const options: DraftOption[] = needsOptions ? newField(type, "").options : f.options;
        return { ...f, field_type: type, options };
      }),
    );
  };

  const joinWithNext = (uid: string) => {
    if (isRetired) return;
    const idx = fields.findIndex((f) => f.uid === uid);
    if (idx < 0 || idx >= fields.length - 1) return;
    const current = fields[idx];
    const next = fields[idx + 1];
    if (current.row_key && next.row_key === current.row_key) return;
    // Join the field after into the current row when one exists, otherwise start a new row.
    const rowKey = current.row_key || newRowKey();
    const currentSpan = current.row_key ? current.col_span : 6;
    const usedByOthers = fields
      .filter((f) => f.row_key === rowKey && f.uid !== next.uid)
      .reduce((sum, f) => sum + f.col_span, 0);
    const nextSpan = Math.min(6, Math.max(1, 12 - usedByOthers));
    const nextUid = next.uid;
    commitLocal((prev) =>
      (prev ?? []).map((f) => {
        if (f.uid === uid) return { ...f, row_key: rowKey, col_span: currentSpan };
        if (f.uid === nextUid) return { ...f, row_key: rowKey, col_span: nextSpan };
        return f;
      }),
    );
    setMessage(sq.admin.form.rowJoined);
  };

  const splitRow = (uid: string) => {
    if (isRetired) return;
    updateField(uid, { row_key: "", col_span: 12 });
    setMessage(sq.admin.form.rowSplit);
  };

  const setSpan = (uid: string, span: number) => {
    if (isRetired) return;
    commitLocal((prev) => {
      const list = [...(prev ?? [])];
      const idx = list.findIndex((f) => f.uid === uid);
      if (idx < 0) return list;
      const field = list[idx];
      if (span >= 12) {
        return list.map((f) => (f.uid === uid ? { ...f, row_key: "", col_span: 12 } : f));
      }
      const rowKey = field.row_key || newRowKey();
      return list.map((f) => (f.uid === uid ? { ...f, row_key: rowKey, col_span: span } : f));
    });
  };

  const patchOption = (uid: string, index: number, patch: Partial<DraftOption>) =>
    commitLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid
          ? { ...f, options: f.options.map((o, i) => (i === index ? { ...o, ...patch } : o)) }
          : f,
      ),
    );

  const addOption = (uid: string) =>
    commitLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid
          ? {
              ...f,
              options: [
                ...f.options,
                { value: newUid().slice(0, 12), label: "", price_delta: null, price_multiplier: null },
              ],
            }
          : f,
      ),
    );

  const removeOption = (uid: string, index: number) =>
    commitLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid ? { ...f, options: f.options.filter((_, i) => i !== index) } : f,
      ),
    );

  const handleModeChange = (nextMode: string): boolean => {
    const typed = nextMode as EditorMode;
    if (typed === mode) return true;
    if (mode === "json" && jsonErrors.length > 0) {
      requestAnimationFrame(() => document.getElementById("draft-json-editor")?.focus());
      return false;
    }
    if (typed === "json") {
      setJsonText(toDraftJson(fields));
      setJsonErrors([]);
    }
    setMode(typed);
    return true;
  };

  const handleJsonChange = (nextText: string) => {
    setJsonText(nextText);
    const parsed = parseDraftJson(nextText, saved, fields);
    if (parsed.ok) {
      commitLocal(() => parsed.fields);
      setJsonErrors([]);
      if (selectedUid && !parsed.fields.some((f) => f.uid === selectedUid)) {
        setSelectedUid(null);
      }
    } else {
      setJsonErrors(parsed.errors);
    }
  };

  const handleJsonFormat = () => {
    const parsed = parseDraftJson(jsonText, saved, fields);
    if (!parsed.ok) {
      setJsonErrors(parsed.errors);
      return;
    }
    setJsonText(toDraftJson(parsed.fields));
    setJsonErrors([]);
    setMessage(sq.admin.form.json.formatted);
  };

  const handleJsonReset = () => {
    commitLocal(() => saved);
    setMeta(savedMeta);
    setJsonText(toDraftJson(saved));
    setJsonErrors([]);
    setSelectedUid(null);
    setMessage(sq.admin.form.json.resetDone);
  };

  const f = sq.admin.form;

  return (
    <div className="flex flex-col gap-6 pb-56 scroll-pb-56 sm:pb-36 sm:scroll-pb-36">
      <div className="flex flex-col gap-3">
        <Link
          to="/admin/forms"
          className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
          {f.backToCatalog}
        </Link>

        <PageHeader
          title={f.title}
          description={f.subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {statusChip(serverData.status)}
              <span className="rounded-sm border border-border bg-surface-subtle px-2 py-1 font-mono text-xs text-text-secondary">
                {serverData.key}
              </span>
              {!isRetired ? (
                <Dialog.Root open={retireConfirmOpen} onOpenChange={setRetireConfirmOpen}>
                  <Dialog.Trigger asChild>
                    <Button variant="destructive" size="sm" disabled={busy !== "idle"}>
                      <Archive aria-hidden="true" className="size-4" />
                      {f.retire}
                    </Button>
                  </Dialog.Trigger>
                  <Dialog.Content>
                    <Dialog.Title>{f.retireConfirmTitle}</Dialog.Title>
                    <Dialog.Description>{f.retireConfirmBody}</Dialog.Description>
                    <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm font-medium text-text-primary">
                      {meta.title || serverData.title} ·{" "}
                      <span className="font-mono text-xs text-text-secondary">{serverData.key}</span>
                    </p>
                    <div className="flex flex-wrap justify-end gap-3 pt-2">
                      <Dialog.Close asChild>
                        <Button variant="secondary" disabled={retireMutation.isPending}>
                          {f.confirmCancel}
                        </Button>
                      </Dialog.Close>
                      <Button
                        variant="destructive"
                        loading={retireMutation.isPending}
                        onClick={() => retireMutation.mutate({ draftRevision: serverData.draft_revision })}
                      >
                        {retireMutation.isPending ? f.retiring : f.retireConfirmAction}
                      </Button>
                    </div>
                  </Dialog.Content>
                </Dialog.Root>
              ) : null}
            </div>
          }
        />
      </div>

      {isRetired ? <Alert>{f.retiredBanner}</Alert> : null}

      {conflictRemote ? (
        <Alert>
          <div className="flex flex-col gap-3">
            <div>
              <p className="font-semibold">{f.conflictTitle}</p>
              <p>{f.conflictBody}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy !== "idle"}
                onClick={() => applyServerState(conflictRemote, f.json.resetDone)}
              >
                {f.conflictReload}
              </Button>
              {!conflictRemote.is_retired && jsonErrors.length === 0 && !blocked ? (
                <Button
                  size="sm"
                  disabled={busy !== "idle"}
                  onClick={() => {
                    const remoteById = new Map(conflictRemote.fields.map((rf) => [rf.id, rf]));
                    const remoteByKey = new Map(conflictRemote.fields.map((rf) => [rf.field_key, rf]));
                    const reconciled = fields.map((lf) => {
                      if (lf.id !== null && remoteById.has(lf.id)) return lf;
                      const byKey = lf.field_key ? remoteByKey.get(lf.field_key) : undefined;
                      if (byKey) return { ...lf, id: byKey.id, field_key: byKey.field_key };
                      return { ...lf, id: null };
                    });
                    saveMutation.mutate({
                      fields: reconciled,
                      meta,
                      draftRevision: conflictRemote.draft_revision,
                    });
                  }}
                >
                  {f.conflictOverwrite}
                </Button>
              ) : null}
            </div>
          </div>
        </Alert>
      ) : null}

      <Card padding={5}>
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-6">
            <TextField
              label={f.metaTitle}
              value={meta.title}
              disabled={isRetired || busy !== "idle"}
              maxLength={150}
              onChange={(event) => setMeta((prev) => ({ ...prev, title: event.target.value }))}
              error={metaTitleInvalid ? f.metaTitleRequired : undefined}
            />
          </div>
          <div className="md:col-span-6">
            <TextareaField
              label={f.metaDescription}
              value={meta.description}
              disabled={isRetired || busy !== "idle"}
              maxLength={500}
              rows={2}
              className="min-h-control"
              onChange={(event) => setMeta((prev) => ({ ...prev, description: event.target.value }))}
            />
          </div>
        </div>
      </Card>

      <FormDesignManager
        selected={meta.design}
        onSelect={(design) => setMeta((prev) => ({ ...prev, design }))}
        onTokensChange={(design_tokens) => setMeta((prev) => ({ ...prev, design_tokens }))}
        disabled={isRetired || busy !== "idle"}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={f.modes.label}
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-md bg-surface-subtle p-1"
            onKeyDown={(event) => {
              const currentIdx = PRIMARY_MODES.indexOf(mode);
              const idx = currentIdx >= 0 ? currentIdx : 0;
              let nextIdx: number | null = null;
              if (event.key === "ArrowRight") nextIdx = (idx + 1) % PRIMARY_MODES.length;
              else if (event.key === "ArrowLeft")
                nextIdx = (idx - 1 + PRIMARY_MODES.length) % PRIMARY_MODES.length;
              else if (event.key === "Home") nextIdx = 0;
              else if (event.key === "End") nextIdx = PRIMARY_MODES.length - 1;
              if (nextIdx !== null) {
                event.preventDefault();
                const nextMode = PRIMARY_MODES[nextIdx];
                if (handleModeChange(nextMode)) {
                  requestAnimationFrame(() =>
                    document.getElementById(`mode-tab-${nextMode}`)?.focus(),
                  );
                }
              }
            }}
          >
            {PRIMARY_MODES.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  id={`mode-tab-${m}`}
                  type="button"
                  role="tab"
                  tabIndex={active || (mode === "json" && m === "visual") ? 0 : -1}
                  aria-selected={active}
                  aria-controls="editor-mode-panel"
                  data-state={active ? "active" : "inactive"}
                  onClick={() => {
                    setAdvancedOpen(false);
                    handleModeChange(m);
                  }}
                  className={tabsTriggerClass}
                >
                  {f.modes[m]}
                </button>
              );
            })}
          </div>

          <div
            ref={advancedMenuRef}
            className="relative"
            onBlur={(event) => {
              if (advancedOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setAdvancedOpen(false);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && advancedOpen) {
                event.stopPropagation();
                setAdvancedOpen(false);
                requestAnimationFrame(() =>
                  document.getElementById("advanced-menu-button")?.focus(),
                );
              }
            }}
          >
            <Button
              id="advanced-menu-button"
              type="button"
              variant={mode === "json" ? "secondary" : "ghost"}
              size="sm"
              aria-expanded={advancedOpen}
              aria-haspopup="menu"
              onClick={() => {
                const next = !advancedOpen;
                setAdvancedOpen(next);
                if (next) {
                  requestAnimationFrame(() =>
                    document.getElementById("mode-tab-json")?.focus(),
                  );
                }
              }}
              className="gap-1.5"
            >
              <Code2 aria-hidden={true} className="size-4" />
              <span>{mode === "json" ? `${f.modes.advanced}: ${f.modes.json}` : f.modes.advanced}</span>
              <ChevronDown aria-hidden={true} className="size-3.5" />
            </Button>
            {advancedOpen ? (
              <div
                role="menu"
                aria-labelledby="advanced-menu-button"
                className="absolute start-0 top-full z-20 mt-1 min-w-44 rounded-md border border-border bg-surface p-1 shadow-(--elev-pop)"
              >
                <button
                  id="mode-tab-json"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdvancedOpen(false);
                    if (handleModeChange("json")) {
                      requestAnimationFrame(() =>
                        document.getElementById("draft-json-editor")?.focus(),
                      );
                    }
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-start text-sm font-medium text-text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                  <Code2 aria-hidden={true} className="size-4 text-text-secondary" />
                  {f.modes.advancedJson}
                </button>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-1 border-s border-border ps-2">
            <IconButton
              type="button"
              label={f.undo}
              icon={<Undo2 aria-hidden={true} className="size-4" />}
              disabled={!canUndo}
              onClick={undo}
            />
            <IconButton
              type="button"
              label={f.redo}
              icon={<Redo2 aria-hidden={true} className="size-4" />}
              disabled={!canRedo}
              onClick={redo}
            />
          </div>
        </div>

        {mode === "visual" ? (
          <div className="xl:hidden">
            <div
              role="tablist"
              aria-label={f.panes.label}
              className="flex max-w-full items-center gap-1 overflow-x-auto rounded-md bg-surface-subtle p-1"
              onKeyDown={(event) => {
                const idx = NARROW_PANES.indexOf(narrowPane);
                let nextIdx: number | null = null;
                if (event.key === "ArrowRight") nextIdx = (idx + 1) % NARROW_PANES.length;
                else if (event.key === "ArrowLeft")
                  nextIdx = (idx - 1 + NARROW_PANES.length) % NARROW_PANES.length;
                else if (event.key === "Home") nextIdx = 0;
                else if (event.key === "End") nextIdx = NARROW_PANES.length - 1;
                if (nextIdx !== null) {
                  event.preventDefault();
                  const nextPane = NARROW_PANES[nextIdx];
                  setNarrowPane(nextPane);
                  requestAnimationFrame(() =>
                    document.getElementById(`pane-tab-${nextPane}`)?.focus(),
                  );
                }
              }}
            >
              {NARROW_PANES.map((pane) => {
                const active = narrowPane === pane;
                const label =
                  pane === "canvas" ? `${f.panes.canvas} (${fields.length})` : f.panes[pane];
                return (
                  <button
                    key={pane}
                    id={`pane-tab-${pane}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls={`pane-${pane}`}
                    data-state={active ? "active" : "inactive"}
                    onClick={() => setNarrowPane(pane)}
                    className={tabsTriggerClass}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div
        id="editor-mode-panel"
        role="tabpanel"
        aria-labelledby={mode === "json" ? "advanced-menu-button" : `mode-tab-${mode}`}
      >
        {mode === "visual" ? (
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
            <div
              id="pane-palette"
              role="tabpanel"
              aria-labelledby="pane-tab-palette"
              className={narrowPane === "palette" ? "block xl:w-56 xl:shrink-0 2xl:w-64" : "hidden xl:block xl:w-56 xl:shrink-0 2xl:w-64"}
            >
              <FieldPalette
                onAdd={add}
                onAddPreset={addPreset}
                readOnly={isRetired || busy !== "idle"}
              />
            </div>
            <div
              id="pane-canvas"
              role="tabpanel"
              aria-labelledby="pane-tab-canvas"
              className={narrowPane === "canvas" ? "block min-w-0 flex-1" : "hidden min-w-0 flex-1 xl:block"}
            >
              <FieldCanvas
                formTitle={meta.title}
                fields={fields}
                selectedUid={selectedUid}
                errors={errors}
                readOnly={isRetired || busy !== "idle"}
                onSelect={setSelectedUid}
                onConfigure={(uid) => {
                  setSelectedUid(uid);
                  focusInspectorLabel();
                }}
                onMove={move}
                onReorder={reorder}
                onDuplicate={duplicate}
                onRemove={remove}
                onInsertAt={insertAt}
                onJoinWithNext={joinWithNext}
                onSplitRow={splitRow}
                onAddFirst={() => add("text")}
              />
            </div>
            <div
              id="pane-inspector"
              role="tabpanel"
              aria-labelledby="pane-tab-inspector"
              className={narrowPane === "inspector" ? "block min-w-0 xl:w-72 xl:shrink-0 2xl:w-80" : "hidden min-w-0 xl:block xl:w-72 xl:shrink-0 2xl:w-80"}
            >
              <FieldInspector
                field={selected}
                error={selected ? errors[selected.uid] : undefined}
                readOnly={isRetired || busy !== "idle"}
                onPatch={(patch) => selected && updateField(selected.uid, patch)}
                onTypeChange={(type) => selected && changeType(selected.uid, type)}
                onOptionPatch={(index, patch) => selected && patchOption(selected.uid, index, patch)}
                onOptionAdd={() => selected && addOption(selected.uid)}
                onOptionRemove={(index) => selected && removeOption(selected.uid, index)}
                onSpanChange={(span) => selected && setSpan(selected.uid, span)}
              />
            </div>
          </div>
        ) : null}

        {mode === "json" ? (
          <JsonSchemaEditor
            text={jsonText}
            errors={jsonErrors}
            readOnly={isRetired || busy !== "idle"}
            onChange={handleJsonChange}
            onFormat={handleJsonFormat}
            onReset={handleJsonReset}
          />
        ) : null}

        {mode === "preview" ? (
          <FormPreviewPane
            formKey={serverData.key}
            title={meta.title.trim() || serverData.title}
            description={meta.description.trim()}
            version={serverData.latest_version}
            fields={fields}
            design={meta.design}
            designTokens={meta.design_tokens}
          />
        ) : null}
      </div>

      <PublishBar
        formTitle={meta.title.trim() || serverData.title}
        formKey={serverData.key}
        isRetired={isRetired}
        activeFieldCount={activeFieldCount}
        jsonInvalid={mode === "json" && jsonErrors.length > 0}
        hasConflict={conflictRemote !== null}
        version={serverData.latest_version}
        changes={changes}
        unsaved={unsaved}
        blocked={blocked}
        busy={busy}
        message={message}
        empty={fields.length === 0}
        onSave={() =>
          saveMutation.mutate({
            fields,
            meta,
            draftRevision: serverData.draft_revision,
          })
        }
        onPublish={() =>
          publishMutation.mutate({
            draftRevision: serverData.draft_revision,
            expectedLatestVersion: serverData.latest_version,
          })
        }
      />

      <Dialog.Root
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <Dialog.Content>
          <Dialog.Title>{f.unsavedLeaveTitle}</Dialog.Title>
          <Dialog.Description>{f.unsavedLeaveBody}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              {f.unsavedLeaveStay}
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              {f.unsavedLeaveConfirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}
