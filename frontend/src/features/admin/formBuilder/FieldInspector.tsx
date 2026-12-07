import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useMoney } from "../../../lib/useMoney";
import { sq } from "../../../lib/messages";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { SelectField } from "../../../components/ui/SelectField";
import { Switch } from "../../../components/ui/Switch";
import { TextField } from "../../../components/ui/TextField";
import {
  FIELD_PRICE_TYPES,
  FIELD_TYPES,
  OPTION_TYPES,
  deriveClientFieldKey,
  isMoneyValid,
  isMultiplierValid,
  normalizeMoney,
  type DraftField,
  type DraftOption,
  type FieldErrorKind,
  type FieldType,
} from "./draft";

type Props = {
  field: DraftField | null;
  error: FieldErrorKind | undefined;
  readOnly?: boolean;
  onPatch: (
    patch: Partial<Pick<DraftField, "label" | "required" | "is_active" | "price_delta">>,
  ) => void;
  onSpanChange?: (span: number) => void;
  onTypeChange: (type: FieldType) => void;
  onOptionPatch: (index: number, patch: Partial<DraftOption>) => void;
  onOptionAdd: () => void;
  onOptionRemove: (index: number) => void;
};

// Right pane. Progressive disclosure: beginner essentials first, technical/pricing settings
// under "Më shumë cilësime".
export function FieldInspector({
  field,
  error,
  readOnly = false,
  onPatch,
  onSpanChange,
  onTypeChange,
  onOptionPatch,
  onOptionAdd,
  onOptionRemove,
}: Props) {
  const [showMore, setShowMore] = useState(false);
  const prevUidRef = useRef<string | null>(field?.uid ?? null);
  const prevAdvErrRef = useRef(false);

  const hasOptions = field ? OPTION_TYPES.includes(field.field_type) : false;
  const hasFieldPrice = field ? FIELD_PRICE_TYPES.includes(field.field_type) : false;
  const previewKey = field ? (field.field_key ?? deriveClientFieldKey(field.label)) : "";
  const valueCounts = new Map<string, number>();
  if (field) {
    for (const opt of field.options) {
      const trimmed = opt.value.trim();
      if (trimmed) valueCounts.set(trimmed, (valueCounts.get(trimmed) ?? 0) + 1);
    }
  }

  const hasOptionAdvancedError =
    field !== null &&
    hasOptions &&
    field.options.some((opt) => {
      const trimmedVal = opt.value.trim();
      const valueInvalid = !trimmedVal || trimmedVal.length > 80 || (valueCounts.get(trimmedVal) ?? 0) > 1;
      return valueInvalid || !isMoneyValid(opt.price_delta) || !isMultiplierValid(opt.price_multiplier);
    });
  const hasAdvancedError =
    error === "money" || error === "multiplier" || error === "duplicate_key" || hasOptionAdvancedError;

  useEffect(() => {
    const uid = field?.uid ?? null;
    if (uid !== prevUidRef.current) {
      prevUidRef.current = uid;
      prevAdvErrRef.current = hasAdvancedError;
      setShowMore(hasAdvancedError);
      return;
    }
    if (hasAdvancedError && !prevAdvErrRef.current) {
      setShowMore(true);
    }
    prevAdvErrRef.current = hasAdvancedError;
  }, [field?.uid, hasAdvancedError]);

  if (!field) {
    return (
      <aside aria-labelledby="inspector-title" className="min-w-0 xl:w-72 xl:shrink-0 2xl:w-80">
        <Card padding={5} className="shadow-(--elev-card)">
          <h2 id="inspector-title" tabIndex={-1} className="text-base font-semibold text-text-primary focus:outline-none">
            {sq.admin.form.inspectorTitle}
          </h2>
          <p className="text-sm text-text-secondary">{sq.admin.form.inspectorEmpty}</p>
        </Card>
      </aside>
    );
  }

  const moreOpen = showMore;

  return (
    <aside aria-labelledby="inspector-title" className="min-w-0 xl:w-72 xl:shrink-0 2xl:w-80">
      <Card padding={5} className="gap-5 shadow-(--elev-card)">
        <h2
          id="inspector-title"
          tabIndex={-1}
          className="font-display text-xl font-semibold text-text-primary break-words focus:outline-none"
        >
          {field.label.trim() === "" ? sq.admin.form.label : field.label}
        </h2>

        <div className="flex flex-col gap-4">
          <TextField
            id="inspector-label"
            label={sq.admin.form.label}
            value={field.label}
            disabled={readOnly}
            onChange={(event) => onPatch({ label: event.target.value })}
            error={
              error === "label"
                ? sq.admin.form.labelRequired
                : error === "duplicate_key"
                  ? sq.admin.form.duplicateKeyError
                  : undefined
            }
          />
          <SelectField
            label={sq.admin.form.fieldType}
            value={field.field_type}
            placeholder={sq.admin.form.fieldType}
            disabled={readOnly}
            options={FIELD_TYPES.map((type) => ({ value: type, label: sq.admin.form.typeNames[type] }))}
            onChange={(value) => onTypeChange(value as FieldType)}
          />
          <div className="flex items-center justify-between gap-4">
            <span id="required-label" className="text-sm font-medium text-text-primary">
              {sq.admin.form.requiredToggle}
            </span>
            <Switch
              checked={field.required}
              disabled={readOnly}
              onCheckedChange={(checked) => onPatch({ required: checked })}
              aria-labelledby="required-label"
            />
          </div>

          {onSpanChange ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-text-primary">{sq.admin.form.colSpan}</legend>
              <p className="text-xs text-text-secondary">{sq.admin.form.layoutHint}</p>
              <div className="grid grid-cols-4 gap-1 rounded-md bg-surface-subtle p-1">
                {[
                  { span: 12, label: sq.admin.form.spanFull },
                  { span: 6, label: sq.admin.form.spanHalf },
                  { span: 4, label: sq.admin.form.spanThird },
                  { span: 3, label: sq.admin.form.spanQuarter },
                ].map((option) => {
                  const selected = field.col_span === option.span;
                  return (
                    <button
                      key={option.span}
                      type="button"
                      aria-pressed={selected}
                      disabled={readOnly}
                      onClick={() => onSpanChange(option.span)}
                      className={
                        selected
                          ? "rounded-sm bg-surface px-1.5 py-1.5 text-xs font-medium text-text-primary shadow-(--elev-card) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-50"
                          : "rounded-sm px-1.5 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-50"
                      }
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="font-mono text-xs tabular-nums text-text-muted">
                {sq.admin.form.spanLabel(field.col_span)}
              </p>
              {error === "layout" ? (
                <p role="alert" className="text-xs font-medium text-feedback-error">
                  {sq.admin.form.layoutInvalid}
                </p>
              ) : null}
            </fieldset>
          ) : null}
        </div>

        {hasOptions ? (
          <section aria-labelledby="options-title" className="flex flex-col gap-3 border-t border-border pt-4">
            <h3 id="options-title" className="text-sm font-semibold text-text-primary">
              {sq.admin.form.options}
            </h3>
            {error === "options" && field.options.length === 0 ? (
              <p role="alert" className="text-sm text-feedback-error">
                {sq.admin.form.optionsEmpty}
              </p>
            ) : null}
            <ul className="flex flex-col gap-2.5">
              {field.options.map((option, index) => (
                <li key={`${field.uid}-opt-${index}`} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <TextField
                      label={sq.admin.form.optionLabel}
                      value={option.label}
                      disabled={readOnly}
                      onChange={(event) => onOptionPatch(index, { label: event.target.value })}
                      error={error === "options" && option.label.trim() === "" ? sq.admin.form.labelRequired : undefined}
                    />
                  </div>
                  <IconButton
                    label={`${sq.admin.form.removeOption}: ${option.label || sq.admin.form.optionLabel}`}
                    onClick={() => onOptionRemove(index)}
                    disabled={readOnly || field.options.length <= 1}
                    icon={<Trash2 aria-hidden={true} className="size-4" />}
                    destructive
                  />
                </li>
              ))}
            </ul>
            <Button variant="secondary" disabled={readOnly} onClick={onOptionAdd} className="w-full">
              <Plus aria-hidden={true} className="me-2 size-4" />
              {sq.admin.form.addOption}
            </Button>
          </section>
        ) : null}

        <div className="border-t border-border pt-3">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={moreOpen}
            onClick={() => setShowMore((prev) => !prev)}
            className="h-auto! w-full justify-between! px-2 py-1.5 text-xs font-medium text-text-secondary"
          >
            <span>{sq.admin.form.moreSettings}</span>
            {moreOpen ? (
              <ChevronUp aria-hidden={true} className="size-4 shrink-0" />
            ) : (
              <ChevronDown aria-hidden={true} className="size-4 shrink-0" />
            )}
          </Button>

          {moreOpen ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-text-secondary">{sq.admin.form.fieldKey}</span>
                <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 font-mono text-xs text-text-primary break-all">
                  {previewKey || sq.admin.form.fieldKeyPending}
                </p>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span id="active-label" className="text-sm font-medium text-text-primary">
                  {sq.admin.form.activeToggle}
                </span>
                <Switch
                  checked={field.is_active}
                  disabled={readOnly}
                  onCheckedChange={(checked) => onPatch({ is_active: checked })}
                  aria-labelledby="active-label"
                />
              </div>

              {hasFieldPrice ? (
                <section aria-labelledby="price-title" className="flex flex-col gap-3">
                  <h3 id="price-title" className="text-sm font-semibold text-text-primary">
                    {sq.admin.form.priceEffect}
                  </h3>
                  <TextField
                    label={sq.admin.form.priceDelta}
                    inputMode="decimal"
                    disabled={readOnly}
                    value={field.price_delta ?? ""}
                    onChange={(event) => onPatch({ price_delta: event.target.value })}
                    error={error === "money" ? sq.admin.form.priceInvalid : undefined}
                    hint={sq.admin.form.priceHint}
                  />
                  <MoneyEffect raw={field.price_delta} />
                </section>
              ) : null}

              {hasOptions ? (
                <ul className="flex flex-col gap-3">
                  {field.options.map((option, index) => {
                    const trimmedVal = option.value.trim();
                    const valueInvalid = !trimmedVal || trimmedVal.length > 80 || (valueCounts.get(trimmedVal) ?? 0) > 1;
                    const multInvalid = !isMultiplierValid(option.price_multiplier);
                    return (
                      <li
                        key={`${field.uid}-opt-adv-${index}`}
                        className="flex flex-col gap-3 rounded-md border border-border bg-surface-subtle p-3"
                      >
                        <p className="text-xs font-medium text-text-secondary">
                          {option.label.trim() || `${sq.admin.form.optionLabel} ${index + 1}`}
                        </p>
                        <TextField
                          label={sq.admin.form.optionValue}
                          value={option.value}
                          disabled={readOnly}
                          className="font-mono"
                          onChange={(event) => onOptionPatch(index, { value: event.target.value })}
                          error={valueInvalid ? sq.admin.form.optionValueInvalid : undefined}
                        />
                        <TextField
                          label={sq.admin.form.optionPrice}
                          inputMode="decimal"
                          disabled={readOnly}
                          value={option.price_delta ?? ""}
                          onChange={(event) => onOptionPatch(index, { price_delta: event.target.value })}
                          error={isMoneyValid(option.price_delta) ? undefined : sq.admin.form.priceInvalid}
                        />
                        <TextField
                          label={sq.admin.form.optionMultiplier}
                          inputMode="decimal"
                          disabled={readOnly}
                          placeholder="1.00"
                          value={option.price_multiplier ?? ""}
                          onChange={(event) => onOptionPatch(index, { price_multiplier: event.target.value })}
                          error={multInvalid ? sq.admin.form.optionMultiplierInvalid : undefined}
                        />
                        <div className="flex items-center gap-2">
                          <MoneyEffect raw={option.price_delta} />
                          {!multInvalid && option.price_multiplier?.trim() ? (
                            <span className="font-mono text-xs tabular-nums text-text-secondary">
                              {`${option.price_multiplier.trim()}x`}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </Card>
    </aside>
  );
}

// Shows a valid amount as money ("25,00 EUR" in the sq-AL format), or the plain reason it is not.
function MoneyEffect({ raw }: { raw: string | null }) {
  const money = useMoney();
  const normalized = normalizeMoney(raw);
  if (!isMoneyValid(raw)) return null;
  return (
    <p className="font-mono text-sm tabular-nums text-text-primary">
      {normalized === null ? sq.admin.form.priceHint : money(normalized)}
    </p>
  );
}
