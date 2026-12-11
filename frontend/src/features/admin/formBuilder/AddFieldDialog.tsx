import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent } from "react";
import {
  Globe,
  Mail,
  Phone,
  Plus,
  SearchX,
  Target,
  User,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { IconButton } from "../../../components/ui/IconButton";
import { TextField } from "../../../components/ui/TextField";
import { useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import {
  PALETTE_TYPES,
  foldText,
  rowOrdinal,
  rowUsedSpan,
  type DraftField,
  type FieldPresetId,
  type FieldType,
} from "./draft";
import { FIELD_ICONS } from "./fieldIcons";
import { typeHint, typeLabel } from "./fieldCopy";

// Where the chosen field will land. Every add path resolves to one of these three targets.
export type AddTarget =
  | { kind: "append" }
  | { kind: "insert"; index: number }
  | { kind: "row"; rowKey: string };

const presetIcons: Record<FieldPresetId, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  emri: User,
  mbiemri: User,
  email: Mail,
  phone: Phone,
  country: Globe,
};

// Presets listed before the generic types, matching the old palette order.
const PRESETS: FieldPresetId[] = ["emri", "mbiemri", "phone", "country", "email"];

export function targetLabel(m: AdminMessages, fields: DraftField[], target: AddTarget): string {
  if (target.kind === "append") return m.admin.form.addTargetAppend;
  if (target.kind === "insert") {
    return target.index === 0 ? m.admin.form.addTargetStart : m.admin.form.addTargetAfter(target.index);
  }
  return m.admin.form.addTargetRow(rowOrdinal(fields, target.rowKey), rowUsedSpan(fields, target.rowKey));
}

type Props = {
  open: boolean;
  target: AddTarget;
  fields: DraftField[];
  presetsInUse: FieldPresetId[];
  readOnly?: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (type: FieldType) => void;
  onAddPreset: (preset: FieldPresetId) => void;
  onAddStandardGroup: () => void;
};

type OptionProps = {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  hint: string;
  disabled: boolean;
  onClick: () => void;
};

function OptionButton({ icon: Icon, label, hint, disabled, onClick }: OptionProps) {
  return (
    <button
      type="button"
      data-add-option=""
      disabled={disabled}
      onClick={onClick}
      className="group flex w-full items-start gap-3 rounded-md border border-border bg-surface p-3 text-start transition-colors duration-fast ease-standard hover:border-border-hover hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:bg-border disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-surface motion-reduce:transition-none"
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-text-secondary group-hover:bg-surface group-hover:text-action-primary">
        <Icon aria-hidden={true} className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-text-primary">{label}</span>
        <span className="text-xs text-text-secondary">{hint}</span>
      </span>
      <Plus
        aria-hidden={true}
        className="mt-1.5 size-4 shrink-0 text-text-muted opacity-0 transition-opacity duration-fast ease-standard group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      />
    </button>
  );
}

// One searchable surface for every add path: toolbar, empty canvas, insert divider, row half.
// The target is chosen by the caller, so the same list can fill the end of the form, a boundary, or a row.
export function AddFieldDialog({
  open,
  target,
  fields,
  presetsInUse,
  readOnly = false,
  onOpenChange,
  onAdd,
  onAddPreset,
  onAddStandardGroup,
}: Props) {
  const m = useMessages();
  const [search, setSearch] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setSearch("");
  }, [open]);

  const query = foldText(search.trim());
  const matches = (text: string) => foldText(text).includes(query);

  const presets = PRESETS.filter((preset) => {
    if (!query) return true;
    return matches(m.admin.form.presets[preset].label) || matches(m.admin.form.presets[preset].hint);
  });
  const types = PALETTE_TYPES.filter((type) => {
    if (!query) return true;
    return matches(typeLabel(m, type)) || matches(typeHint(m, type));
  });
  const noResults = presets.length === 0 && types.length === 0;
  const showStandardGroup = target.kind === "append" && query === "";
  const standardGroupDisabled = readOnly || presetsInUse.length > 0;

  const enabledOptions = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-add-option]:not(:disabled)") ?? []);

  const focusEdge = (edge: "first" | "last") => {
    const options = enabledOptions();
    if (options.length === 0) return;
    options[edge === "first" ? 0 : options.length - 1]?.focus();
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const options = enabledOptions();
    if (options.length === 0) return;
    event.preventDefault();
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (event.key === "End") next = options.length - 1;
    else if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % options.length;
    else if (event.key === "ArrowUp") next = current <= 0 ? options.length - 1 : current - 1;
    options[next]?.focus();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content
        size="panel"
        className="max-sm:inset-0 max-sm:max-h-none max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <Dialog.Title>{m.admin.form.paletteTitle}</Dialog.Title>
            <Dialog.Description className="flex items-center gap-1.5 text-xs text-text-secondary">
              <Target aria-hidden={true} className="size-3.5 shrink-0" />
              <span className="min-w-0">{targetLabel(m, fields, target)}</span>
            </Dialog.Description>
          </div>
          <Dialog.Close asChild>
            <IconButton label={m.common.close} icon={<X aria-hidden={true} className="size-4" />} />
          </Dialog.Close>
        </div>

        <div className="shrink-0 border-b border-border px-5 py-3">
          <TextField
            label={m.admin.form.addSearchLabel}
            placeholder={m.admin.form.addSearchPlaceholder}
            value={search}
            autoFocus
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                focusEdge("first");
              } else if (event.key === "Enter") {
                const first = enabledOptions()[0];
                if (first) {
                  event.preventDefault();
                  first.click();
                }
              }
            }}
          />
        </div>

        <div ref={listRef} onKeyDown={handleListKeyDown} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {noResults ? (
            <EmptyState
              bare
              icon={SearchX}
              title={m.admin.form.addNoResults}
              body={m.admin.form.addNoResultsHint}
            />
          ) : (
            <div className="flex flex-col gap-5">
              {presets.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-text-secondary">
                    {m.admin.form.palettePresetsTitle}
                  </h3>
                  {showStandardGroup ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={standardGroupDisabled}
                      onClick={onAddStandardGroup}
                      className="h-auto! w-full justify-center! py-2 text-xs"
                    >
                      {m.admin.form.addStandardGroup}
                    </Button>
                  ) : null}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {presets.map((preset) => {
                      const inUse = presetsInUse.includes(preset);
                      return (
                        <OptionButton
                          key={preset}
                          icon={presetIcons[preset]}
                          label={m.admin.form.presets[preset].label}
                          hint={inUse ? m.admin.form.presetInUse : m.admin.form.presets[preset].hint}
                          disabled={readOnly || inUse}
                          onClick={() => onAddPreset(preset)}
                        />
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {types.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-text-secondary">
                    {m.admin.form.paletteCommonTitle}
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {types.map((type) => (
                      <OptionButton
                        key={type}
                        icon={FIELD_ICONS[type]}
                        label={typeLabel(m, type)}
                        hint={typeHint(m, type)}
                        disabled={readOnly}
                        onClick={() => onAdd(type)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 justify-end border-t border-border px-5 py-3">
          <Dialog.Close asChild>
            <Button variant="secondary">{m.admin.form.addCancel}</Button>
          </Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
