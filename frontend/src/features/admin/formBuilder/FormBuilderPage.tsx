import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../../lib/api";
import { queryKeys } from "../../../lib/queryKeys";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { FieldCanvas } from "./FieldCanvas";
import { FieldInspector } from "./FieldInspector";
import { FieldPalette } from "./FieldPalette";
import { PublishBar } from "./PublishBar";
import {
  diffAgainstPublished,
  fromServer,
  newField,
  newUid,
  signature,
  toPayload,
  validate,
  type DraftField,
  type DraftOption,
  type FieldType,
  type PublishedSchema,
  type ServerDraft,
  OPTION_TYPES,
} from "./draft";

// One state machine for the draft (local edits over the saved draft), one mutation for publish.
// Publish saves first if there are unsaved edits, so the published version is always what is on screen.
async function fetchPublished(): Promise<PublishedSchema | null> {
  try {
    return await api<PublishedSchema>("/api/schema");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function FormBuilderPage() {
  const queryClient = useQueryClient();
  const draftQuery = useQuery({
    queryKey: queryKeys.adminDraft,
    queryFn: () => api<ServerDraft>("/api/schema/manage"),
    retry: false,
    // A refetch would replace the saved baseline under unsaved local edits. Refetch only on explicit actions.
    refetchOnWindowFocus: false,
  });
  const publishedQuery = useQuery({
    queryKey: queryKeys.adminPublished,
    queryFn: fetchPublished,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const [local, setLocal] = useState<DraftField[] | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (local === null && draftQuery.data) setLocal(fromServer(draftQuery.data));
  }, [local, draftQuery.data]);

  const keyById = useMemo(
    () => new Map((draftQuery.data?.fields ?? []).map((f) => [f.id, f.field_key])),
    [draftQuery.data],
  );
  const saved = useMemo(() => (draftQuery.data ? fromServer(draftQuery.data) : []), [draftQuery.data]);

  const fields = local ?? [];
  const unsaved = local !== null && signature(local) !== signature(saved);
  const errors = useMemo(() => validate(fields), [fields]);
  const blocked = Object.keys(errors).length > 0;
  const changes = useMemo(
    () => diffAgainstPublished(fields, keyById, publishedQuery.data?.fields ?? []),
    [fields, keyById, publishedQuery.data],
  );
  const selected = fields.find((f) => f.uid === selectedUid) ?? null;

  const saveMutation = useMutation({
    mutationFn: (current: DraftField[]) =>
      api<ServerDraft>("/api/schema/manage", { method: "PUT", body: JSON.stringify(toPayload(current)) }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.adminDraft, data);
      setLocal(fromServer(data));
      setSelectedUid(null);
      setMessage(sq.admin.form.saved);
    },
    onError: (error) => setMessage(error instanceof ApiError ? error.message : sq.admin.form.saveError),
  });

  const publishMutation = useMutation({
    mutationFn: async (current: DraftField[]) => {
      let savedDraft: ServerDraft | null = null;
      if (signature(current) !== signature(saved)) {
        savedDraft = await api<ServerDraft>("/api/schema/manage", {
          method: "PUT",
          body: JSON.stringify(toPayload(current)),
        });
      }
      await api<{ version: number }>("/api/schema/manage/publish", { method: "POST", body: "{}" });
      return savedDraft;
    },
    onSuccess: async (savedDraft) => {
      // New fields get server ids on save. Take them, or the next diff would call them unsaved.
      if (savedDraft) {
        queryClient.setQueryData(queryKeys.adminDraft, savedDraft);
        setLocal(fromServer(savedDraft));
        setSelectedUid(null);
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminDraft });
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminPublished });
      // The portal reads the published schema by its own key; keep it in step with the admin view.
      await queryClient.invalidateQueries({ queryKey: queryKeys.schema });
      setMessage(sq.admin.form.published);
    },
    onError: (error) => setMessage(error instanceof ApiError ? error.message : sq.admin.form.publishError),
  });

  const busy = saveMutation.isPending ? "saving" : publishMutation.isPending ? "publishing" : "idle";

  if (draftQuery.isPending || publishedQuery.isPending || local === null) {
    return <p className="text-sm text-text-secondary">{sq.admin.form.loading}</p>;
  }
  if (draftQuery.isError) {
    return <Alert>{sq.admin.form.error}</Alert>;
  }

  const update = (uid: string, patch: Partial<DraftField>) =>
    setLocal((prev) => (prev ?? []).map((f) => (f.uid === uid ? { ...f, ...patch } : f)));

  const add = (type: FieldType) => {
    const field = newField(type, "");
    setLocal((prev) => [...(prev ?? []), field]);
    setSelectedUid(field.uid);
    setMessage(sq.admin.form.added);
    // Keyboard users land in the new field's label, not on the palette button they just pressed.
    requestAnimationFrame(() => document.getElementById("inspector-label")?.focus());
  };

  const remove = (uid: string) => {
    setLocal((prev) => (prev ?? []).filter((f) => f.uid !== uid));
    setSelectedUid(null);
    setMessage(sq.admin.form.removed);
    // The removed button unmounts. Move focus to the canvas heading instead of the page body.
    requestAnimationFrame(() => document.getElementById("canvas-title")?.focus());
  };

  const move = (uid: string, direction: -1 | 1) => {
    setLocal((prev) => {
      const list = [...(prev ?? [])];
      const index = list.findIndex((f) => f.uid === uid);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= list.length) return list;
      [list[index], list[target]] = [list[target], list[index]];
      return list;
    });
    setMessage(sq.admin.form.moved);
  };

  const changeType = (uid: string, type: FieldType) => {
    setLocal((prev) =>
      (prev ?? []).map((f) => {
        if (f.uid !== uid) return f;
        const needsOptions = OPTION_TYPES.includes(type) && f.options.length === 0;
        const options: DraftOption[] = needsOptions ? newField(type, "").options : f.options;
        return { ...f, field_type: type, options };
      }),
    );
  };

  const patchOption = (uid: string, index: number, patch: Partial<DraftOption>) =>
    setLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid ? { ...f, options: f.options.map((o, i) => (i === index ? { ...o, ...patch } : o)) } : f,
      ),
    );

  const addOption = (uid: string) =>
    setLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid
          ? {
              ...f,
              options: [...f.options, { value: newUid(), label: "", price_delta: null, price_multiplier: null }],
            }
          : f,
      ),
    );

  const removeOption = (uid: string, index: number) =>
    setLocal((prev) =>
      (prev ?? []).map((f) =>
        f.uid === uid ? { ...f, options: f.options.filter((_, i) => i !== index) } : f,
      ),
    );

  return (
    <div className="flex flex-col gap-6 pb-32">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-5xl font-semibold leading-tight text-text-primary">{sq.admin.form.title}</h1>
        <p className="text-sm text-text-secondary">{sq.admin.form.subtitle}</p>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="lg:w-64 lg:shrink-0">
          <FieldPalette onAdd={add} />
        </div>
        <FieldCanvas
          fields={fields}
          selectedUid={selectedUid}
          errors={errors}
          onSelect={setSelectedUid}
          onMove={move}
          onRemove={remove}
          onAddFirst={() => add("text")}
        />
        <FieldInspector
          field={selected}
          error={selected ? errors[selected.uid] : undefined}
          onPatch={(patch) => selected && update(selected.uid, patch)}
          onTypeChange={(type) => selected && changeType(selected.uid, type)}
          onOptionPatch={(index, patch) => selected && patchOption(selected.uid, index, patch)}
          onOptionAdd={() => selected && addOption(selected.uid)}
          onOptionRemove={(index) => selected && removeOption(selected.uid, index)}
        />
      </div>

      <PublishBar
        version={publishedQuery.data?.version ?? null}
        changes={changes}
        unsaved={unsaved}
        blocked={blocked}
        busy={busy}
        message={message}
        empty={fields.length === 0}
        onSave={() => saveMutation.mutate(fields)}
        onPublish={() => publishMutation.mutate(fields)}
      />
    </div>
  );
}
