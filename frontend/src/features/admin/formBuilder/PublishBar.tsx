import { Dialog } from "radix-ui";
import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { sq } from "../../../lib/messages";
import type { Change } from "./draft";

type Props = {
  version: number | null;
  changes: Change[];
  unsaved: boolean;
  blocked: boolean;
  empty: boolean;
  busy: "idle" | "saving" | "publishing";
  message: string | null;
  onSave: () => void;
  onPublish: () => void;
};

const changeText: Record<Change["kind"], (label: string) => string> = {
  added: sq.admin.form.changeAdded,
  removed: sq.admin.form.changeRemoved,
  changed: sq.admin.form.changeChanged,
};

// Fixed bottom bar: state, version, the honest diff count, and the two deliberate actions.
// Publish always opens a confirmation that names each change before anything reaches the portal.
export function PublishBar({ version, changes, unsaved, blocked, empty, busy, message, onSave, onPublish }: Props) {
  const [confirming, setConfirming] = useState(false);
  const isDraft = version === null || changes.length > 0 || unsaved;
  const count = changes.length;
  // An empty form cannot be published: the confirmation would list nothing.
  const publishDisabled =
    blocked || empty || busy !== "idle" || (count === 0 && !unsaved && version !== null);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-subtle">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary">
            <span className="rounded-sm border border-border-strong px-2 py-0.5">
              {isDraft ? sq.admin.form.state.draft : sq.admin.form.state.published}
            </span>
            <span className="text-text-secondary">
              {version === null ? sq.admin.form.noVersion : sq.admin.form.version(version)}
            </span>
          </p>
          <p className="text-sm text-text-secondary" aria-live="polite">
            {count > 0 ? sq.admin.form.unpublished(count) : sq.admin.form.noChanges}
            {unsaved ? ` · ${sq.admin.form.unsaved}` : ""}
          </p>
          {message ? <p role="status" className="text-sm text-text-primary">{message}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={onSave} loading={busy === "saving"} disabled={blocked || busy !== "idle" || !unsaved}>
            {busy === "saving" ? sq.admin.form.saving : sq.admin.form.save}
          </Button>
          <Dialog.Root open={confirming} onOpenChange={setConfirming}>
            <Dialog.Trigger asChild>
              <Button disabled={publishDisabled} loading={busy === "publishing"}>
                {busy === "publishing" ? sq.admin.form.publishing : sq.admin.form.publish}
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-surface-page/80" />
              <Dialog.Content className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[80dvh] max-w-md -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-lg border border-border-strong bg-surface p-6">
                <Dialog.Title className="font-display text-xl font-semibold text-text-primary">
                  {sq.admin.form.confirmTitle}
                </Dialog.Title>
                <Dialog.Description className="text-sm text-text-secondary">
                  {sq.admin.form.confirmBody}
                </Dialog.Description>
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
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </div>
  );
}
