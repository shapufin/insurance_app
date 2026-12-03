import { Plus, Trash2 } from "lucide-react";
import { formatMoney } from "../../../lib/format";
import { sq } from "../../../lib/messages";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { SelectField } from "../../../components/ui/SelectField";
import { Switch } from "../../../components/ui/Switch";
import { TextField } from "../../../components/ui/TextField";
import {
  FIELD_PRICE_TYPES,
  FIELD_TYPES,
  OPTION_TYPES,
  isMoneyValid,
  normalizeMoney,
  type DraftField,
  type DraftOption,
  type FieldType,
} from "./draft";

type Props = {
  field: DraftField | null;
  error: "label" | "money" | "options" | undefined;
  onPatch: (patch: Partial<Pick<DraftField, "label" | "required" | "price_delta">>) => void;
  onTypeChange: (type: FieldType) => void;
  onOptionPatch: (index: number, patch: Partial<DraftOption>) => void;
  onOptionAdd: () => void;
  onOptionRemove: (index: number) => void;
};

// Right pane. Edits the selected field. Price effect is shown as money next to the raw input.
export function FieldInspector({
  field,
  error,
  onPatch,
  onTypeChange,
  onOptionPatch,
  onOptionAdd,
  onOptionRemove,
}: Props) {
  if (!field) {
    return (
      <aside aria-labelledby="inspector-title" className="lg:w-80">
        <Card padding={5}>
          <h2 id="inspector-title" className="text-base font-semibold text-text-primary">
            {sq.admin.form.inspectorTitle}
          </h2>
          <p className="text-sm text-text-secondary">{sq.admin.form.inspectorEmpty}</p>
        </Card>
      </aside>
    );
  }

  const hasOptions = OPTION_TYPES.includes(field.field_type);
  const hasFieldPrice = FIELD_PRICE_TYPES.includes(field.field_type);

  return (
    <aside aria-labelledby="inspector-title" className="min-w-0 lg:w-80">
      <Card padding={5} className="gap-6">
      <h2 id="inspector-title" className="font-display text-xl font-semibold text-text-primary break-words">
        {field.label.trim() === "" ? sq.admin.form.label : field.label}
      </h2>

      <div className="flex flex-col gap-4">
        <TextField
          id="inspector-label"
          label={sq.admin.form.label}
          value={field.label}
          onChange={(event) => onPatch({ label: event.target.value })}
          error={error === "label" ? sq.admin.form.labelRequired : undefined}
        />
        <SelectField
          label={sq.admin.form.fieldType}
          value={field.field_type}
          placeholder={sq.admin.form.fieldType}
          options={FIELD_TYPES.map((type) => ({ value: type, label: sq.admin.form.typeNames[type] }))}
          onChange={(value) => onTypeChange(value as FieldType)}
        />
        <div className="flex items-center justify-between gap-4">
          <span id="required-label" className="text-sm font-medium text-text-primary">
            {sq.admin.form.requiredToggle}
          </span>
          <Switch
            checked={field.required}
            onCheckedChange={(checked) => onPatch({ required: checked })}
            aria-labelledby="required-label"
          />
        </div>
      </div>

      {hasFieldPrice ? (
        <section aria-labelledby="price-title" className="flex flex-col gap-3">
          <h3 id="price-title" className="text-sm font-semibold text-text-primary">
            {sq.admin.form.priceEffect}
          </h3>
          <TextField
            label={sq.admin.form.priceDelta}
            inputMode="decimal"
            value={field.price_delta ?? ""}
            onChange={(event) => onPatch({ price_delta: event.target.value })}
            error={error === "money" ? sq.admin.form.priceInvalid : undefined}
            hint={sq.admin.form.priceHint}
          />
          <MoneyEffect raw={field.price_delta} />
        </section>
      ) : null}

      {hasOptions ? (
        <section aria-labelledby="options-title" className="flex flex-col gap-3">
          <h3 id="options-title" className="text-sm font-semibold text-text-primary">
            {sq.admin.form.options}
          </h3>
          {error === "options" ? (
            <p role="alert" className="text-sm text-feedback-error">
              {sq.admin.form.optionsEmpty}
            </p>
          ) : null}
          <ul className="flex flex-col gap-4">
            {field.options.map((option, index) => (
              <li key={option.value} className="flex flex-col gap-3 rounded-md border border-border p-3">
                <TextField
                  label={sq.admin.form.optionLabel}
                  value={option.label}
                  onChange={(event) => onOptionPatch(index, { label: event.target.value })}
                />
                <TextField
                  label={sq.admin.form.optionPrice}
                  inputMode="decimal"
                  value={option.price_delta ?? ""}
                  onChange={(event) => onOptionPatch(index, { price_delta: event.target.value })}
                  error={isMoneyValid(option.price_delta) ? undefined : sq.admin.form.priceInvalid}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <MoneyEffect raw={option.price_delta} />
                  <button
                    type="button"
                    aria-label={`${sq.admin.form.removeOption}: ${option.label || sq.admin.form.optionLabel}`}
                    onClick={() => onOptionRemove(index)}
                    disabled={field.options.length <= 1}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-feedback-error hover:bg-feedback-error-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 aria-hidden={true} className="size-4" />
                    {sq.admin.form.removeOption}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="secondary" onClick={onOptionAdd} className="w-full">
            <Plus aria-hidden={true} className="me-2 size-4" />
            {sq.admin.form.addOption}
          </Button>
        </section>
      ) : null}
      </Card>
    </aside>
  );
}

// Shows a valid amount as money ("25,00 EUR" in the sq-AL format), or the plain reason it is not.
function MoneyEffect({ raw }: { raw: string | null }) {
  const normalized = normalizeMoney(raw);
  if (!isMoneyValid(raw)) return null;
  return (
    <p className="font-mono text-sm tabular-nums text-text-primary">
      {normalized === null ? sq.admin.form.priceHint : formatMoney(normalized)}
    </p>
  );
}
