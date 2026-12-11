import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import type { Change } from "./draft";

type Props = {
  formTitle: string;
  formKey: string;
  isRetired: boolean;
  activeFieldCount: number;
  jsonInvalid: boolean;
  hasConflict: boolean;
  version: number | null;
  changes: Change[];
  unsaved: boolean;
  blocked: boolean;
  empty: boolean;
  busy: "idle" | "saving" | "publishing" | "retiring";
  onSave: () => void;
  onPublish: () => void;
};

type StatusProps = {
  isRetired: boolean;
  version: number | null;
  changes: Change[];
  unsaved: boolean;
  message: string | null;
};

function changeTextFor(m: AdminMessages): Record<Change["kind"], (label: string) => string> {
  return {
    added: m.admin.form.changeAdded,
    removed: m.admin.form.changeRemoved,
    changed: m.admin.form.changeChanged,
  };
}

export function PublishStatus({ isRetired, version, changes, unsaved, message }: StatusProps) {
  const m = useMessages();
  const count = changes.length;
  const stateLabel = isRetired
    ? m.admin.form.state.retired
    : version === null || count > 0 || unsaved
      ? m.admin.form.state.draft
      : m.admin.form.state.published;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
      <span className="rounded-sm border border-border-strong px-2 py-0.5 font-medium text-text-primary">{stateLabel}</span>
      <span className="font-mono tabular-nums">{version === null ? m.admin.form.noVersion : m.admin.form.version(version)}</span>
      <span className="font-mono tabular-nums" aria-live="polite">
        {count > 0 ? m.admin.form.unpublished(count) : m.admin.form.noChanges}
        {unsaved ? ` · ${m.admin.form.unsaved}` : ""}
      </span>
      {unsaved ? <span className="text-text-secondary">{m.admin.form.saveFirstHint}</span> : null}
      <p role="status" data-testid="builder-status" className={message ? "font-medium text-text-primary" : "sr-only"}>
        {message ?? ""}
      </p>
    </div>
  );
}

// Save and Publish actions. Publish opens a confirmation with the target form, next version, and diff.
export function PublishBar({
  formTitle,
  formKey,
  isRetired,
  activeFieldCount,
  jsonInvalid,
  hasConflict,
  version,
  changes,
  unsaved,
  blocked,
  empty,
  busy,
  onSave,
  onPublish,
}: Props) {
  const m = useMessages();
  const [confirming, setConfirming] = useState(false);
  const count = changes.length;
  const nextVersion = (version ?? 0) + 1;
  const saveDisabled = isRetired || blocked || jsonInvalid || busy !== "idle" || !unsaved;
  const publishDisabled =
    isRetired ||
    blocked ||
    jsonInvalid ||
    empty ||
    activeFieldCount === 0 ||
    unsaved ||
    hasConflict ||
    busy !== "idle" ||
    (count === 0 && version !== null);

  return (
    <>
      <div className="ms-auto flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onSave}
            loading={busy === "saving"}
            disabled={saveDisabled}
          >
            {busy === "saving" ? m.admin.form.saving : m.admin.form.save}
          </Button>
          <Dialog.Root open={confirming} onOpenChange={setConfirming}>
            <Dialog.Trigger asChild>
              <Button size="sm" disabled={publishDisabled} loading={busy === "publishing"}>
                {busy === "publishing" ? m.admin.form.publishing : m.admin.form.publish}
              </Button>
            </Dialog.Trigger>
            <Dialog.Content>
              <Dialog.Title>{m.admin.form.confirmTitle}</Dialog.Title>
              <Dialog.Description>
                {m.admin.form.confirmBody}
              </Dialog.Description>
              <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm font-medium text-text-primary">
                {m.admin.form.confirmTarget(formTitle, nextVersion)}
                {" · "}
                <span className="font-mono text-xs text-text-secondary">{formKey}</span>
              </p>
              <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
                {changes.map((change, index) => (
                  <li key={`${change.kind}-${index}`} className="px-3 py-2 text-sm text-text-primary">
                    {changeTextFor(m)[change.kind](change.label)}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap justify-end gap-3">
                <Dialog.Close asChild>
                  <Button variant="secondary">{m.admin.form.confirmCancel}</Button>
                </Dialog.Close>
                <Button
                  onClick={() => {
                    setConfirming(false);
                    onPublish();
                  }}
                >
                  {m.admin.form.confirmAction}
                </Button>
              </div>
            </Dialog.Content>
          </Dialog.Root>
      </div>
    </>
  );
}
