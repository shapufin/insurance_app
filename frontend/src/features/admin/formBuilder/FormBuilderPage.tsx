import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, CheckCircle2, ChevronDown, Code2, FilePenLine, Redo2, Undo2 } from "lucide-react";
import { Link, useBlocker, useParams } from "react-router";
import { api, ApiError } from "../../../lib/api";
import { useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import { queryKeys } from "../../../lib/queryKeys";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { IconButton } from "../../../components/ui/IconButton";
import { Sheet } from "../../../components/ui/Sheet";
import { Skeleton } from "../../../components/ui/Skeleton";
import { StatusChip } from "../../../components/ui/StatusChip";
import { tabsTriggerClass } from "../../../components/ui/Tabs";
import { FieldCanvas } from "./FieldCanvas";
import { FieldPalette } from "./FieldPalette";
import type { DesignVariant } from "./FormDesignManager";
import { FormSettingsDialog } from "./FormSettingsDialog";
import { FormSwitcher } from "./FormSwitcher";
import { FieldInspector } from "./FieldInspector";
import { AddFieldDialog, type AddTarget } from "./AddFieldDialog";
import { FormPreviewPane } from "./FormPreviewPane";
import { JsonSchemaEditor } from "./JsonSchemaEditor";
import { PublishBar, PublishStatus } from "./PublishBar";
import {
  OPTION_TYPES,
  PRESET_IDS,
  addToRow,
  appendField,
  detachFromRow,
  dissolveRow,
  duplicateInPlace,
  joinFieldToRow,
  joinWithNext,
  moveFieldTo,
  moveRowTo,
  rowSpanFor,
  presetInUse,
  standardGroup,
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
  metaFromDetail,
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
const PRIMARY_MODES: EditorMode[] = ["visual", "preview", "json"];

// From this width the field settings sit beside the canvas; below it they open in a sheet.
const WIDE_QUERY = "(min-width: 64rem)";

function useIsWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
  );
}

// Keeps focused and scrolled-to controls clear of the sticky bar (WCAG 2.4.11).
function useStickyScrollPadding() {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!node) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.scrollPaddingTop = `${parseFloat(getComputedStyle(node).top) + node.offsetHeight}px`;
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingTop = "";
    };
  }, [node]);
  return setNode;
}

function statusChip(m: AdminMessages, status: "draft" | "published" | "retired") {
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

export function FormBuilderPage() {
  const m = useMessages();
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
  const [pendingSplitUid, setPendingSplitUid] = useState<string | null>(null);
  const [fieldState, setFieldState] = useState<HistoryState>(EMPTY_HISTORY);
  const local = fieldState.present;
  const resetFields = (next: DraftField[] | null) =>
    setFieldState({ present: next, past: [], future: [] });
  const [meta, setMeta] = useState<FormMetaDraft>({ title: "", description: "", design: "classic", design_tokens: DEFAULT_DESIGN_TOKENS, base_fee: "0.00", pricing_version: 2, translations: {} });
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [mode, setMode] = useState<EditorMode>("visual");
  const isWide = useIsWide();
  const stickyRef = useStickyScrollPadding();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetWantsLabel = useRef(false);
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  const addTriggerRef = useRef<HTMLElement | null>(null);
  const [jsonText, setJsonText] = useState("");
  const [jsonErrors, setJsonErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [conflictRemote, setConflictRemote] = useState<AdminFormDetail | null>(null);
  const [retireConfirmOpen, setRetireConfirmOpen] = useState(false);

  // A message already on screen was written in the previous language.
  useEffect(() => {
    setMessage(null);
  }, [m]);

  useEffect(() => {
    setLoadedKey(null);
    resetFields(null);
    setSelectedUid(null);
    setMode("visual");
    setSheetOpen(false);
    setAddTarget(null);
    setJsonText("");
    setJsonErrors([]);
    setMessage(null);
    setConflictRemote(null);
    setRetireConfirmOpen(false);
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
        base_fee: draftQuery.data.base_fee,
        pricing_version: draftQuery.data.pricing_version,
        translations: draftQuery.data.translations as Record<string, Record<string, string>>,
      });
      setJsonText(toDraftJson(serverFields));
      setJsonErrors([]);
    }
  }, [draftQuery.data, formKey, loadedKey, local]);

  const designs = useQuery({
    queryKey: ["admin", "form-designs"],
    queryFn: () => api<DesignVariant[]>("/api/admin/form-designs"),
  });
  const variant = designs.data?.find((item) => item.key === meta.design);

  useEffect(() => {
    if (loadedKey !== formKey || !variant) return;
    setMeta((prev) => ({ ...prev, design_tokens: variant.tokens }));
  }, [loadedKey, formKey, variant?.key, variant?.tokens]);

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
      base_fee: draftQuery.data?.base_fee ?? "0.00",
      pricing_version: draftQuery.data?.pricing_version ?? 1,
      translations: (draftQuery.data?.translations as Record<string, Record<string, string>> | undefined) ?? {},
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
      ? [...fieldChanges, { kind: "changed" as const, label: m.admin.form.designChanged }]
      : fieldChanges;
  }, [fields, draftQuery.data, meta.design_tokens, m]);
  const selected = fields.find((f) => f.uid === selectedUid) ?? null;
  const isRetired = draftQuery.data?.is_retired ?? false;

  const applyServerState = (detail: AdminFormDetail, nextMessage: string | null) => {
    queryClient.setQueryData(queryKeys.adminForm(formKey), detail);
    const nextFields = fromServer(detail);
    resetFields(nextFields);
    setMeta(metaFromDetail(detail));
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
      applyServerState(data, m.admin.form.saved);
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminFormsRoot });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setMessage(error.message);
        await fetchRemoteConflict();
        return;
      }
      setMessage(error instanceof ApiError ? error.message : m.admin.form.saveError);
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
      setMessage(m.admin.form.published);
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setMessage(error.message);
        await fetchRemoteConflict();
        return;
      }
      setMessage(error instanceof ApiError ? error.message : m.admin.form.publishError);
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
      applyServerState(data, m.admin.form.retired);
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
      setMessage(error instanceof ApiError ? error.message : m.errors.generic);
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
      // Undo must not change the form behind an open dialog.
      if (target?.closest('[role="dialog"]')) return;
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
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="sr-only">{m.admin.form.loading}</p>
        <Skeleton className="h-control w-full max-w-md" />
        <Skeleton className="h-control w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (draftQuery.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/admin/forms"
          className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
          {m.admin.form.backToCatalog}
        </Link>
        <Alert>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{draftQuery.error instanceof ApiError ? draftQuery.error.message : m.admin.form.error}</span>
            <Button size="sm" variant="secondary" onClick={() => draftQuery.refetch()}>
              {m.admin.form.retry}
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

  const focusLabelNow = () => {
    const el = document.getElementById("inspector-label");
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      el.focus({ preventScroll: true });
    }
  };

  const focusInspectorLabel = () => {
    if (isWide) {
      requestAnimationFrame(focusLabelNow);
      return;
    }
    sheetWantsLabel.current = true;
    setSheetOpen(true);
  };

  const selectField = (uid: string) => {
    setSelectedUid(uid);
    if (!isWide) setSheetOpen(true);
  };

  // Places a new field at the modal's target in one commit. A row target refuses when the row is full.
  const placeField = (field: DraftField, target: AddTarget): boolean => {
    if (target.kind === "append") {
      commitLocal((prev) => appendField(prev ?? [], field));
      return true;
    }
    if (target.kind === "insert") {
      commitLocal((prev) => {
        const next = [...(prev ?? [])];
        next.splice(target.index, 0, field);
        return next;
      });
      return true;
    }
    if (!addToRow(fields, target.rowKey, field)) return false;
    commitLocal((prev) => addToRow(prev ?? [], target.rowKey, field) ?? prev ?? []);
    return true;
  };

  const addFieldAt = (target: AddTarget, type: FieldType) => {
    if (isRetired || busy !== "idle") return;
    const field = newField(type, "");
    if (!placeField(field, target)) return;
    setAddTarget(null);
    setSelectedUid(field.uid);
    setMessage(m.admin.form.added);
    focusInspectorLabel();
  };

  // A profile field appears once: a preset whose key is already in the form is refused (q11, q16).
  const addPresetAt = (target: AddTarget, preset: FieldPresetId) => {
    if (isRetired || busy !== "idle" || presetInUse(fields, preset)) return;
    const field = newPresetField(preset, fields);
    if (!placeField(field, target)) return;
    setAddTarget(null);
    setSelectedUid(field.uid);
    setMessage(m.admin.form.added);
    focusInspectorLabel();
  };

  const openAdd = (target: AddTarget) => {
    if (isRetired || busy !== "idle") return;
    addTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAddTarget(target);
  };

  // Radix has no Trigger element here, so focus returns to the opener explicitly on dismiss.
  const dismissAdd = () => {
    setAddTarget(null);
    const trigger = addTriggerRef.current;
    requestAnimationFrame(() => trigger?.focus());
  };

  const addStandardGroup = () => {
    if (isRetired || busy !== "idle") return;
    const group = standardGroup(fields);
    if (!group) return;
    commitLocal((prev) => [...(prev ?? []), ...group]);
    setAddTarget(null);
    setSelectedUid(group[0].uid);
    setMessage(m.admin.form.added);
    focusInspectorLabel();
  };

  const locked = isRetired || busy !== "idle";

  const duplicate = (uid: string) => {
    if (locked) return;
    const list = fields;
    const idx = list.findIndex((f) => f.uid === uid);
    if (idx < 0) return;
    const copy = duplicateField(list[idx], list);
    commitLocal((prev) => duplicateInPlace(prev ?? [], uid, copy));
    setSelectedUid(copy.uid);
    setMessage(m.admin.form.duplicated);
  };

  const remove = (uid: string) => {
    if (locked) return;
    commitLocal((prev) => (prev ?? []).filter((f) => f.uid !== uid));
    setSelectedUid((curr) => (curr === uid ? null : curr));
    setMessage(m.admin.form.removed);
    requestAnimationFrame(() => document.getElementById("canvas-title")?.focus());
  };

  const move = (uid: string, direction: -1 | 1) => {
    if (locked) return;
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
      m.admin.form.dragMoved(
        fields[idx].label.trim() || m.admin.form.label,
        targetPos + 1,
        fields.length,
      ),
    );
  };

  const movedMessage = (next: DraftField[], uid: string) => {
    const position = next.findIndex((f) => f.uid === uid);
    return m.admin.form.dragMoved(next[position].label.trim() || m.admin.form.label, position + 1, next.length);
  };

  const moveField = (uid: string, beforeUid: string | null) => {
    if (locked) return;
    const next = moveFieldTo(fields, uid, beforeUid);
    if (next === fields) return;
    commitLocal((prev) => moveFieldTo(prev ?? [], uid, beforeUid));
    setMessage(movedMessage(next, uid));
  };

  const moveRow = (rowKey: string, beforeUid: string | null) => {
    if (locked) return;
    const next = moveRowTo(fields, rowKey, beforeUid);
    if (next === fields) return;
    commitLocal((prev) => moveRowTo(prev ?? [], rowKey, beforeUid));
    const first = next.find((f) => f.row_key === rowKey);
    if (first) setMessage(movedMessage(next, first.uid));
  };

  const joinRow = (uid: string, rowKey: string) => {
    if (locked || fields.find((f) => f.uid === uid)?.row_key === rowKey) return;
    if (!joinFieldToRow(fields, uid, rowKey)) {
      setMessage(m.admin.form.rowFull);
      return;
    }
    commitLocal((prev) => joinFieldToRow(prev ?? [], uid, rowKey) ?? prev);
    setMessage(m.admin.form.rowJoined);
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

  const joinNext = (uid: string) => {
    if (locked) return;
    const rowKey = newRowKey();
    if (!joinWithNext(fields, uid, rowKey)) return;
    commitLocal((prev) => joinWithNext(prev ?? [], uid, rowKey) ?? prev);
    setMessage(m.admin.form.rowJoined);
  };

  const splitRow = (uid: string) => {
    if (locked) return;
    commitLocal((prev) => detachFromRow(prev ?? [], uid));
    setMessage(m.admin.form.rowSplit);
  };

  const splitWholeRow = (rowKey: string) => {
    if (locked) return;
    commitLocal((prev) => dissolveRow(prev ?? [], rowKey));
    setMessage(m.admin.form.rowDissolved);
  };

  // Full width on a row member splits it out; that changes the row, so it asks first (q12).
  // A narrower width is limited to the room the rest of the row leaves.
  const setSpan = (uid: string, span: number) => {
    if (locked) return;
    const field = fields.find((f) => f.uid === uid);
    if (!field) return;
    const inRowWithOthers = field.row_key !== "" && fields.some((f) => f.row_key === field.row_key && f.uid !== uid);
    if (span >= 12) {
      if (inRowWithOthers) setPendingSplitUid(uid);
      else commitLocal((prev) => detachFromRow(prev ?? [], uid));
      return;
    }
    const allowed = rowSpanFor(fields, uid, span);
    if (allowed < span) setMessage(m.admin.form.spanClamped(allowed));
    if (allowed === field.col_span) return;
    const rowKey = field.row_key || newRowKey();
    commitLocal((prev) => (prev ?? []).map((f) => (f.uid === uid ? { ...f, row_key: rowKey, col_span: allowed } : f)));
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
    const parsed = parseDraftJson(nextText, saved, fields, m.admin.form.json);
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
    const parsed = parseDraftJson(jsonText, saved, fields, m.admin.form.json);
    if (!parsed.ok) {
      setJsonErrors(parsed.errors);
      return;
    }
    setJsonText(toDraftJson(parsed.fields));
    setJsonErrors([]);
    setMessage(m.admin.form.json.formatted);
  };

  const handleJsonReset = () => {
    commitLocal(() => saved);
    setMeta(savedMeta);
    setJsonText(toDraftJson(saved));
    setJsonErrors([]);
    setSelectedUid(null);
    setMessage(m.admin.form.json.resetDone);
  };

  const f = m.admin.form;
  const titleError = metaTitleInvalid ? f.metaTitleRequired : undefined;
  const changeMeta = (patch: Partial<FormMetaDraft>) => setMeta((prev) => ({ ...prev, ...patch }));
  const selectedIndex = selected ? fields.indexOf(selected) : -1;
  const nextField = selectedIndex >= 0 ? fields[selectedIndex + 1] : undefined;

  const inspector = (
    <FieldInspector
      field={selected}
      availableFields={fields}
      error={selected ? errors[selected.uid] : undefined}
      readOnly={locked}
      onPatch={(patch) => selected && updateField(selected.uid, patch)}
      onTypeChange={(type) => selected && changeType(selected.uid, type)}
      onOptionPatch={(index, patch) => selected && patchOption(selected.uid, index, patch)}
      onOptionAdd={() => selected && addOption(selected.uid)}
      onOptionRemove={(index) => selected && removeOption(selected.uid, index)}
      onSpanChange={(span) => selected && setSpan(selected.uid, span)}
      onJoinNext={
        selected && !selected.row_key && nextField && !nextField.row_key ? () => joinNext(selected.uid) : undefined
      }
      onSplit={selected?.row_key ? () => splitRow(selected.uid) : undefined}
      formMeta={{
        title: meta.title,
        description: meta.description,
        formKey: serverData.key,
      }}
      onMetaChange={changeMeta}
    />
  );
  const formSettings = <FormSettingsDialog meta={meta} disabled={locked} titleError={titleError} onChange={changeMeta} />;

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={stickyRef}
        data-builder-bar=""
        className="sticky top-10 z-20 flex flex-col bg-surface-page"
      >
        <div className="flex min-h-6 items-center">
          <Link
            to="/admin/forms"
            className="inline-flex min-h-6 min-w-6 max-sm:min-h-7 max-sm:min-w-7 w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only sm:not-sr-only">{f.backToCatalog}</span>
          </Link>
        </div>
        <div className="mt-1 flex min-h-8 flex-wrap items-center gap-2">
          <FormSwitcher
            currentKey={formKey}
            currentTitle={meta.title.trim() || serverData.title}
            disabled={busy !== "idle"}
          />
          <input
            aria-label={f.metaTitle}
            aria-invalid={metaTitleInvalid || undefined}
            aria-describedby={metaTitleInvalid ? "builder-title-error" : undefined}
            value={meta.title}
            maxLength={150}
            disabled={locked}
            onChange={(event) => changeMeta({ title: event.target.value })}
            className="min-w-0 flex-1 basis-64 rounded-md border border-transparent bg-transparent px-2 py-0.5 font-display text-2xl font-semibold tracking-tight text-text-primary hover:border-border focus-visible:border-border-strong focus-visible:outline-2 focus-visible:outline-focus-ring disabled:opacity-50 aria-invalid:border-feedback-error"
          />
          {statusChip(m, serverData.status)}
          <span className="max-w-full break-all rounded-sm border border-border bg-surface-subtle px-2 py-1 font-mono text-xs text-text-secondary">
            {serverData.key}
          </span>
          {formSettings}
          {!isRetired ? (
            <Dialog.Root open={retireConfirmOpen} onOpenChange={setRetireConfirmOpen}>
              <Dialog.Trigger asChild>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label={f.retire}
                  title={f.retire}
                  className="text-feedback-error!"
                  disabled={busy !== "idle"}
                >
                  <Archive aria-hidden="true" className="size-4" />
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
        <h1 className="sr-only">{f.title}</h1>
        {metaTitleInvalid ? (
          <p id="builder-title-error" className="text-sm text-feedback-error">
            {f.metaTitleRequired}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-2">
        <div
          role="tablist"
          aria-label={f.modes.label}
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-md bg-surface-subtle p-1"
          onKeyDown={(event) => {
            const currentIdx = PRIMARY_MODES.indexOf(mode);
            const idx = currentIdx >= 0 ? currentIdx : 0;
            let nextIdx: number | null = null;
            if (event.key === "ArrowRight") nextIdx = (idx + 1) % PRIMARY_MODES.length;
            else if (event.key === "ArrowLeft") nextIdx = (idx - 1 + PRIMARY_MODES.length) % PRIMARY_MODES.length;
            else if (event.key === "Home") nextIdx = 0;
            else if (event.key === "End") nextIdx = PRIMARY_MODES.length - 1;
            if (nextIdx !== null) {
              event.preventDefault();
              const nextMode = PRIMARY_MODES[nextIdx];
              if (handleModeChange(nextMode)) {
                requestAnimationFrame(() => document.getElementById(`mode-tab-${nextMode}`)?.focus());
              }
            }
          }}
        >
          {PRIMARY_MODES.map((item) => {
            const active = mode === item;
            return (
              <button
                key={item}
                id={`mode-tab-${item}`}
                type="button"
                role="tab"
                tabIndex={active ? 0 : -1}
                aria-selected={active}
                aria-controls="editor-mode-panel"
                data-state={active ? "active" : "inactive"}
                onClick={() => handleModeChange(item)}
                className={item === "json" ? `${tabsTriggerClass} gap-1.5` : tabsTriggerClass}
              >
                {item === "json" ? <Code2 aria-hidden={true} className="size-4" /> : null}
                {item === "json" ? <>{f.modes.advanced}<ChevronDown aria-hidden={true} className="size-3.5" /></> : f.modes[item]}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1">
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
        <div className="ms-auto">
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
          empty={fields.length === 0}
          onSave={() => saveMutation.mutate({ fields, meta, draftRevision: serverData.draft_revision })}
          onPublish={() =>
            publishMutation.mutate({
              draftRevision: serverData.draft_revision,
              expectedLatestVersion: serverData.latest_version,
            })
          }
        />
        </div>
      </div>
        <div className="mt-2 border-b border-border pb-2.5">
          <PublishStatus isRetired={isRetired} version={serverData.latest_version} changes={changes} unsaved={unsaved} message={message} />
        </div>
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

      <div
        id="editor-mode-panel"
        role="tabpanel"
        aria-labelledby={`mode-tab-${mode}`}
      >
        {mode === "visual" ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[16rem_minmax(0,1fr)_20rem] xl:gap-4">
            <div className="hidden min-w-0 xl:sticky xl:top-14 xl:block">
              <FieldPalette
                presetsInUse={PRESET_IDS.filter((p) => presetInUse(fields, p))}
                readOnly={locked}
                onAppendType={(type) => addFieldAt({ kind: "append" }, type)}
                onAppendPreset={(preset) => addPresetAt({ kind: "append" }, preset)}
                onAppendStandardGroup={addStandardGroup}
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <FieldCanvas
                formTitle={meta.title.trim() || serverData.title}
                baseFee={meta.base_fee ?? "0.00"}
                fields={fields}
                selectedUid={selectedUid}
                errors={errors}
                readOnly={locked}
                onSelect={selectField}
                onMove={move}
                onMoveField={moveField}
                onMoveRow={moveRow}
                onJoinRow={joinRow}
                onSplitWholeRow={splitWholeRow}
                onDuplicate={duplicate}
                onRemove={remove}
                onRequestAdd={openAdd}
                onJoinWithNext={joinNext}
                onSplitRow={splitRow}
              />
            </div>
            {isWide ? <div className="min-w-0">{inspector}</div> : null}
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

      <Sheet
        open={!isWide && sheetOpen && selected !== null && mode === "visual"}
        onOpenChange={setSheetOpen}
        title={f.inspectorTitle}
        closeLabel={m.common.close}
        onOpenAutoFocus={(event) => {
          if (!sheetWantsLabel.current) return;
          sheetWantsLabel.current = false;
          event.preventDefault();
          focusLabelNow();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const card = document.querySelector<HTMLElement>(`[data-canvas-card="${selectedUid}"] button[aria-pressed]`);
          (card ?? document.getElementById("canvas-title"))?.focus();
        }}
      >
        {inspector}
      </Sheet>

      <AddFieldDialog
        open={addTarget !== null}
        target={addTarget ?? { kind: "append" }}
        fields={fields}
        presetsInUse={PRESET_IDS.filter((p) => presetInUse(fields, p))}
        readOnly={isRetired || busy !== "idle"}
        onOpenChange={(open) => {
          if (!open) dismissAdd();
        }}
        onAdd={(type) => {
          if (addTarget) addFieldAt(addTarget, type);
        }}
        onAddPreset={(preset) => {
          if (addTarget) addPresetAt(addTarget, preset);
        }}
        onAddStandardGroup={addStandardGroup}
      />

      <Dialog.Root
        open={pendingSplitUid !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSplitUid(null);
        }}
      >
        <Dialog.Content>
          <Dialog.Title>{f.splitConfirmTitle}</Dialog.Title>
          <Dialog.Description>{f.splitConfirmBody}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setPendingSplitUid(null)}>
              {f.splitCancel}
            </Button>
            <Button
              onClick={() => {
                if (pendingSplitUid && !locked) commitLocal((prev) => detachFromRow(prev ?? [], pendingSplitUid));
                setPendingSplitUid(null);
              }}
            >
              {f.splitConfirmAction}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>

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
