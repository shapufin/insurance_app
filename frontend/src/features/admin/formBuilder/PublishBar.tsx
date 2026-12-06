import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { sq } from "../../../lib/messages";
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
  message: string | null;
  onSave: () => void;
  onPublish: () => void;
};

const changeText: Record<Change["kind"], (label: string) => string> = {
  added: sq.admin.form.changeAdded,
  removed: sq.admin.form.changeRemoved,
  changed: sq.admin.form.changeChanged,
};

// Fixed bottom bar: state, version, the honest diff count, and explicit Save before Publish.
// Publish always opens a confirmation that names target form + next version + each change.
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
  message,
  onSave,
  onPublish,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  const count = changes.length;
  const nextVersion = (version ?? 0) + 1;
  const stateLabel = isRetired
    ? sq.admin.form.state.retired
    : version === null || count > 0 || unsaved
      ? sq.admin.form.state.draft
      : sq.admin.form.state.published;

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
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-surface shadow-(--elev-pop) lg:left-(--shell-sidebar-width)">
      <div className="mx-auto flex w-full max-w-(--shell-content-max) flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary">
            <span className="rounded-sm border border-border-strong px-2 py-0.5">{stateLabel}</span>
            <span className="font-mono text-sm tabular-nums text-text-secondary">
              {version === null ? sq.admin.form.noVersion : sq.admin.form.version(version)}
            </span>
          </p>
          <p className="font-mono text-xs tabular-nums text-text-secondary sm:text-sm" aria-live="polite">
            {count > 0 ? sq.admin.form.unpublished(count) : sq.admin.form.noChanges}
            {unsaved ? ` · ${sq.admin.form.unsaved}` : ""}
          </p>
          {unsaved && !isRetired ? (
            <p className="text-xs text-text-muted">{sq.admin.form.saveFirstHint}</p>
          ) : null}
          <p role="status" className={message ? "text-sm text-text-primary" : "sr-only"}>
            {message ?? ""}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3">
          <Button
            variant="secondary"
            onClick={onSave}
            loading={busy === "saving"}
            disabled={saveDisabled}
            className="px-2 text-xs sm:px-4 sm:text-sm"
          >
            {busy === "saving" ? sq.admin.form.saving : sq.admin.form.save}
          </Button>
          <Dialog.Root open={confirming} onOpenChange={setConfirming}>
            <Dialog.Trigger asChild>
              <Button
                disabled={publishDisabled}
                loading={busy === "publishing"}
                className="px-2 text-xs sm:px-4 sm:text-sm"
              >
                {busy === "publishing" ? sq.admin.form.publishing : sq.admin.form.publish}
              </Button>
            </Dialog.Trigger>
            <Dialog.Content>
              <Dialog.Title>{sq.admin.form.confirmTitle}</Dialog.Title>
              <Dialog.Description>
                {sq.admin.form.confirmBody}
              </Dialog.Description>
              <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm font-medium text-text-primary">
                {sq.admin.form.confirmTarget(formTitle, nextVersion)}
                {" · "}
                <span className="font-mono text-xs text-text-secondary">{formKey}</span>
              </p>
              <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
                {changes.map((change, index) => (
                  <li key={`${change.kind}-${index}`} className="px-3 py-2 text-sm text-text-primary">
                    {changeText[change.kind](change.label)}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap justify-end gap-3">
                <Dialog.Close asChild>
                  <Button variant="secondary">{sq.admin.form.confirmCancel}</Button>
                </Dialog.Close>
                <Button
                  onClick={() => {
                    setConfirming(false);
                    onPublish();
                  }}
                >
                  {sq.admin.form.confirmAction}
                </Button>
              </div>
            </Dialog.Content>
          </Dialog.Root>
        </div>
      </div>
    </div>
  );
}
