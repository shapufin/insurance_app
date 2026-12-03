import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { IconButton } from "../../../components/ui/IconButton";
import { cn } from "../../../lib/cn";
import { sq } from "../../../lib/messages";
import { OPTION_TYPES, type DraftField } from "./draft";

type Props = {
  fields: DraftField[];
  selectedUid: string | null;
  errors: Record<string, "label" | "money" | "options">;
  onSelect: (uid: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onRemove: (uid: string) => void;
  onAddFirst: () => void;
};

// Centre pane. Shows the field list in the order the customer will see it, with a disabled preview
// of each control. The preview is not interactive: editing happens in the inspector.
export function FieldCanvas({ fields, selectedUid, errors, onSelect, onMove, onRemove, onAddFirst }: Props) {
  if (fields.length === 0) {
    return (
      <section
        aria-labelledby="canvas-title"
        className="flex min-h-64 flex-1 flex-col items-center justify-center gap-3 rounded-lg bg-surface p-8 text-center"
      >
        <h2 id="canvas-title" className="sr-only">
          {sq.admin.form.canvasTitle}
        </h2>
        <p className="text-base font-medium text-text-primary">{sq.admin.form.canvasEmpty}</p>
        <p className="text-sm text-text-secondary">{sq.admin.form.canvasEmptyHint}</p>
        <Button onClick={onAddFirst} className="mt-2">
          {sq.admin.form.paletteTitle}
        </Button>
      </section>
    );
  }

  return (
    <section aria-labelledby="canvas-title" className="flex min-w-0 flex-1 flex-col gap-4 rounded-lg bg-surface p-4">
      <h2 id="canvas-title" tabIndex={-1} className="text-base font-semibold text-text-primary focus:outline-none">
        {sq.admin.form.canvasTitle}
      </h2>
      <ol className="flex flex-col gap-2">
        {fields.map((field, index) => {
          const selected = field.uid === selectedUid;
          const error = errors[field.uid];
          return (
            <li
              key={field.uid}
              className={cn(
                "rounded-lg border bg-surface p-5 transition-colors duration-fast ease-standard motion-reduce:transition-none",
                selected
                  ? "border-action-primary bg-action-primary-tint"
                  : "border-border hover:border-action-primary",
                field.is_active ? "" : "opacity-60",
              )}
            >
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(field.uid)}
                className="flex min-w-0 flex-1 flex-col gap-2 rounded-sm text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-xs tabular-nums text-text-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-xs font-medium text-text-secondary">
                    {sq.admin.form.typeNames[field.field_type]}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-medium text-text-primary break-words">
                    {field.label.trim() === "" ? sq.admin.form.label : field.label}
                  </span>
                  {field.required ? (
                    <span className="text-sm text-text-secondary">{sq.common.required}</span>
                  ) : null}
                  {field.is_active ? null : (
                    <span className="text-sm text-text-secondary">{sq.admin.form.inactive}</span>
                  )}
                  {error ? <span className="text-sm text-feedback-error">{errorText(error)}</span> : null}
                </span>
                <Preview field={field} />
              </button>
              <div className="flex items-center gap-1 self-end">
                <IconButton
                  label={sq.admin.form.moveUp}
                  disabled={index === 0}
                  onClick={() => onMove(field.uid, -1)}
                  icon={<ArrowUp aria-hidden={true} className="size-4" />}
                />
                <IconButton
                  label={sq.admin.form.moveDown}
                  disabled={index === fields.length - 1}
                  onClick={() => onMove(field.uid, 1)}
                  icon={<ArrowDown aria-hidden={true} className="size-4" />}
                />
                <IconButton
                  label={sq.admin.form.remove}
                  onClick={() => onRemove(field.uid)}
                  icon={<Trash2 aria-hidden={true} className="size-4" />}
                  destructive
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Each validation kind names its own problem. A money error never says "label required".
function errorText(kind: "label" | "money" | "options"): string {
  if (kind === "label") return sq.admin.form.labelRequired;
  if (kind === "money") return sq.admin.form.priceInvalid;
  return sq.admin.form.optionsEmpty;
}

function Preview({ field }: { field: DraftField }) {
  if (OPTION_TYPES.includes(field.field_type)) {
    if (field.field_type === "select") {
      return (
        <span className="flex h-11 w-full max-w-sm items-center justify-between rounded-md border border-border-strong px-3 text-base text-text-secondary">
          {sq.admin.form.typeNames.select}
          <ChevronDown aria-hidden={true} className="size-4" />
        </span>
      );
    }
    return (
      <span className="flex flex-col gap-1 text-sm text-text-secondary">
        {field.options.map((option) => (
          <span key={option.value} className="flex items-center gap-2">
            <span
              aria-hidden={true}
              className={`inline-block size-4 border border-border-strong ${
                field.field_type === "radio" ? "rounded-full" : "rounded-sm"
              }`}
            />
            {option.label.trim() === "" ? sq.admin.form.optionLabel : option.label}
          </span>
        ))}
      </span>
    );
  }
  if (field.field_type === "boolean" || field.field_type === "checkbox") {
    return (
      <span className="flex items-center gap-2 text-sm text-text-secondary">
        <span aria-hidden={true} className="inline-block size-4 rounded-sm border border-border-strong" />
        {sq.admin.form.typeNames[field.field_type]}
      </span>
    );
  }
  return (
    <span className="block h-11 w-full max-w-sm rounded-md border border-border-strong px-3 py-3 text-sm text-text-secondary">
      {sq.admin.form.typeNames[field.field_type]}
    </span>
  );
}
