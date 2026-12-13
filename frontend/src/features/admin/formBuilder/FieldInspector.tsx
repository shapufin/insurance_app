import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Columns2, Plus, Rows3, Trash2 } from "lucide-react";
import { useMoney } from "../../../lib/useMoney";
import { useMessages } from "../../../lib/locale";
import { Button } from "../../../components/ui/Button";
import { IconButton } from "../../../components/ui/IconButton";
import { SelectField } from "../../../components/ui/SelectField";
import { SegmentedControl } from "../../../components/ui/Tabs";
import { Switch } from "../../../components/ui/Switch";
import { TextField } from "../../../components/ui/TextField";
import {
  FIELD_PRICE_TYPES,
  PALETTE_TYPES,
  profileLinkFor,
  OPTION_TYPES,
  deriveClientFieldKey,
  isDurationValid,
  isMoneyValid,
  isMultiplierValid,
  normalizeMoney,
  type DraftField,
  type DraftOption,
  type FieldErrorKind,
  type FieldType,
} from "./draft";
import { typeLabel } from "./fieldCopy";

// Palette types, plus the field's own type when it is a type the palette no longer offers (legacy schema).
function typeOptionsFor(current: FieldType): FieldType[] {
  return PALETTE_TYPES.includes(current) ? PALETTE_TYPES : [...PALETTE_TYPES, current];
}

type Props = {
  field: DraftField | null;
  error: FieldErrorKind | undefined;
  readOnly?: boolean;
  onPatch: (
    patch: Partial<DraftField>,
  ) => void;
  availableFields: DraftField[];
  onSpanChange?: (span: number) => void;
  // Present only when the action applies to this field.
  onJoinNext?: () => void;
  onSplit?: () => void;
  onTypeChange: (type: FieldType) => void;
  onOptionPatch: (index: number, patch: Partial<DraftOption>) => void;
  onOptionAdd: () => void;
  onOptionRemove: (index: number) => void;
  formMeta?: {
    title: string;
    description: string;
    formKey: string;
  };
  onMetaChange?: (patch: { title?: string; description?: string }) => void;
  onOpenSettings?: () => void;
};

// Field settings. Essentials and the whole option (label, value, price, multiplier) first; the field
// key, active switch and checkbox price under "More settings".
export function FieldInspector({
  field,
  availableFields,
  error,
  readOnly = false,
  onPatch,
  onSpanChange,
  onJoinNext,
  onSplit,
  onTypeChange,
  onOptionPatch,
  onOptionAdd,
  onOptionRemove,
  formMeta,
  onMetaChange,
  onOpenSettings,
}: Props) {
  const m = useMessages();
  const [showMore, setShowMore] = useState(false);
  const [tab, setTab] = useState<"properties" | "logic">("properties");
  const prevUidRef = useRef<string | null>(field?.uid ?? null);
  const prevAdvErrRef = useRef(false);

  const hasOptions = field ? OPTION_TYPES.includes(field.field_type) : false;
  const hasFieldPrice = field ? FIELD_PRICE_TYPES.includes(field.field_type) : false;
  const pricingModes = field
    ? [
        { value: "none", label: m.admin.form.noPricing },
        ...(OPTION_TYPES.includes(field.field_type)
          ? [
              { value: "fixed_option", label: m.admin.form.fixedOption },
              { value: "per_day_option", label: m.admin.form.perDayOption },
            ]
          : field.field_type === "date_range"
            ? [{ value: "per_day_flat", label: m.admin.form.perDayFlat }]
            : field.field_type === "number_stepper"
              ? [{ value: "per_unit", label: m.admin.form.perUnit }]
              : field.field_type === "repeatable_group"
                ? [{ value: "per_item", label: m.admin.form.perItem }]
                : []),
      ]
    : [];
  const previewKey = field ? (field.field_key ?? deriveClientFieldKey(field.label)) : "";
  const valueCounts = new Map<string, number>();
  if (field) {
    for (const opt of field.options) {
      const trimmed = opt.value.trim();
      if (trimmed) valueCounts.set(trimmed, (valueCounts.get(trimmed) ?? 0) + 1);
    }
  }

  const hasAdvancedError = (error === "money" && hasFieldPrice) || error === "duplicate_key";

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
      setTab("properties");
    }
    prevAdvErrRef.current = hasAdvancedError;
  }, [field?.uid, hasAdvancedError]);

  if (!field) {
    return (
      <aside aria-labelledby="inspector-title" className="min-w-0 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-5">
          <div className="border-b border-border pb-3">
            <h2 id="inspector-title" tabIndex={-1} className="text-sm font-semibold text-text-primary focus:outline-none">
              {formMeta ? m.admin.form.formConfigTitle : m.admin.form.inspectorTitle}
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              {formMeta ? m.admin.form.formConfigHint : m.admin.form.inspectorEmpty}
            </p>
          </div>
          {formMeta && onMetaChange ? (
            <div className="flex flex-col gap-3">
              <TextField
                label={m.admin.form.metaTitle}
                value={formMeta.title}
                maxLength={150}
                disabled={readOnly}
                onChange={(event) => onMetaChange({ title: event.target.value })}
              />
              <TextField
                label={m.admin.form.metaDescription}
                value={formMeta.description}
                maxLength={500}
                disabled={readOnly}
                onChange={(event) => onMetaChange({ description: event.target.value })}
              />
              <TextField
                label={m.admin.form.formKeyLabel}
                value={formMeta.formKey}
                readOnly
                className="font-mono text-xs text-text-secondary"
              />
              {onOpenSettings ? (
                <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                  {m.admin.form.formSettings}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </aside>
    );
  }

  const moreOpen = showMore;

  const patchTranslation = (locale: "en", key: string, value: string) => {
    const current = field.translations ?? {};
    const localeMap = { ...(current[locale] ?? {}) };
    if (value.trim() === "") delete localeMap[key];
    else localeMap[key] = value;
    const next: Record<string, Record<string, string>> = { ...current, [locale]: localeMap };
    if (Object.keys(localeMap).length === 0) {
      const { [locale]: _empty, ...rest } = next;
      onPatch({ translations: rest });
      return;
    }
    onPatch({ translations: next });
  };

  const patchHelper = (value: string, locale: "sq" | "en") => {
    if (locale === "en") {
      patchTranslation("en", "helper_text", value);
      return;
    }
    const config = { ...(field.config ?? {}) };
    if (value.trim() === "") delete config.helper_text;
    else config.helper_text = value;
    onPatch({ config });
  };

  return (
    <aside aria-labelledby="inspector-title" className="min-w-0 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-col gap-5">
        <h2
          id="inspector-title"
          tabIndex={-1}
          className="font-display text-xl font-semibold text-text-primary break-words focus:outline-none"
        >
          {field.label.trim() === "" ? m.admin.form.label : field.label}
        </h2>

        <SegmentedControl
          label={m.admin.form.inspectorTabs}
          value={tab}
          options={[
            { value: "properties", label: m.admin.form.tabProperties },
            { value: "logic", label: m.admin.form.tabLogic },
          ]}
          onValueChange={(value) => setTab(value === "logic" ? "logic" : "properties")}
        />

        {tab === "properties" ? (
        <div className="flex flex-col gap-4">
          <TextField
            id="inspector-label"
            label={m.admin.form.label}
            value={field.label}
            disabled={readOnly}
            onChange={(event) => onPatch({ label: event.target.value })}
            error={
              error === "label"
                ? m.admin.form.labelRequired
                : error === "duplicate_key"
                  ? m.admin.form.duplicateKeyError
                  : undefined
            }
          />
          <TextField
            label={m.admin.form.labelEn}
            value={String(field.translations?.en?.label ?? "")}
            disabled={readOnly}
            onChange={(event) => patchTranslation("en", "label", event.target.value)}
            hint={m.admin.form.labelEnHint}
          />
          <TextField
            label={m.admin.form.helperText}
            value={String(field.config?.helper_text ?? "")}
            maxLength={300}
            disabled={readOnly}
            onChange={(event) => patchHelper(event.target.value, "sq")}
          />
          <TextField
            label={m.admin.form.helperTextEn}
            value={String(field.translations?.en?.helper_text ?? "")}
            maxLength={300}
            disabled={readOnly}
            onChange={(event) => patchHelper(event.target.value, "en")}
          />
          <SelectField
            label={m.admin.form.fieldType}
            value={field.field_type}
            placeholder={m.admin.form.fieldType}
            disabled={readOnly}
            options={typeOptionsFor(field.field_type).map((type) => ({ value: type, label: typeLabel(m, type) }))}
            onChange={(value) => onTypeChange(value as FieldType)}
          />
          {profileLinkFor(field) ? (
            <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs text-text-secondary">
              {m.admin.form.profileLinked}: <span className="font-mono text-text-primary">{field.field_key}</span>
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-4">
            <span id="required-label" className="text-sm font-medium text-text-primary">
              {m.admin.form.requiredToggle}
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
              <legend className="text-sm font-medium text-text-primary">{m.admin.form.colSpan}</legend>
              <p className="text-xs text-text-secondary">{m.admin.form.layoutHint}</p>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-surface-subtle p-1">
                {[
                  { span: 12, label: m.admin.form.spanFull },
                  { span: 9, label: m.admin.form.spanThreeQuarters },
                  { span: 8, label: m.admin.form.spanTwoThirds },
                  { span: 6, label: m.admin.form.spanHalf },
                  { span: 4, label: m.admin.form.spanThird },
                  { span: 3, label: m.admin.form.spanQuarter },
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
                {m.admin.form.spanLabel(field.col_span)}
              </p>
              {onJoinNext || onSplit ? (
                <div className="flex flex-wrap gap-2">
                  {onJoinNext ? (
                    <Button variant="secondary" size="sm" disabled={readOnly} onClick={onJoinNext}>
                      <Columns2 aria-hidden={true} className="size-4" />
                      {m.admin.form.joinRow}
                    </Button>
                  ) : null}
                  {onSplit ? (
                    <Button variant="secondary" size="sm" disabled={readOnly} onClick={onSplit}>
                      <Rows3 aria-hidden={true} className="size-4" />
                      {m.admin.form.splitRow}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {error === "layout" ? (
                <p role="alert" className="text-xs font-medium text-feedback-error">
                  {m.admin.form.layoutInvalid}
                </p>
              ) : null}
            </fieldset>
          ) : null}
        </div>
        ) : null}

        {tab === "properties" && hasOptions ? (
          <section aria-labelledby="options-title" className="flex flex-col gap-3 border-t border-border pt-4">
            <h3 id="options-title" className="text-sm font-semibold text-text-primary">
              {m.admin.form.options}
            </h3>
            {error === "options" && field.options.length === 0 ? (
              <p role="alert" className="text-sm text-feedback-error">
                {m.admin.form.optionsEmpty}
              </p>
            ) : null}
            {error === "duration" ? (
              <p role="alert" className="text-sm text-feedback-error">
                {m.admin.form.optionDurationInvalid}
              </p>
            ) : null}
            <ul className="flex flex-col gap-3">
              {field.options.map((option, index) => {
                const trimmedVal = option.value.trim();
                const valueInvalid = !trimmedVal || trimmedVal.length > 80 || (valueCounts.get(trimmedVal) ?? 0) > 1;
                const multInvalid = !isMultiplierValid(option.price_multiplier);
                return (
                  <li
                    key={`${field.uid}-opt-${index}`}
                    className="flex flex-col gap-3 rounded-md border border-border bg-surface-subtle p-3"
                  >
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <TextField
                          label={m.admin.form.optionLabel}
                          value={option.label}
                          disabled={readOnly}
                          onChange={(event) => onOptionPatch(index, { label: event.target.value })}
                          error={error === "options" && option.label.trim() === "" ? m.admin.form.labelRequired : undefined}
                        />
                      </div>
                      <IconButton
                        label={`${m.admin.form.removeOption}: ${option.label || m.admin.form.optionLabel}`}
                        onClick={() => onOptionRemove(index)}
                        disabled={readOnly || field.options.length <= 1}
                        icon={<Trash2 aria-hidden={true} className="size-4" />}
                        destructive
                      />
                    </div>
                    <TextField
                      label={m.admin.form.optionValue}
                      value={option.value}
                      disabled={readOnly}
                      className="font-mono"
                      onChange={(event) => onOptionPatch(index, { value: event.target.value })}
                      error={valueInvalid ? m.admin.form.optionValueInvalid : undefined}
                    />
                    <div className="grid grid-cols-2 items-start gap-2">
                      <TextField
                        label={m.admin.form.optionPrice}
                        inputMode="decimal"
                        disabled={readOnly}
                        value={option.price_delta ?? ""}
                        onChange={(event) => onOptionPatch(index, { price_delta: event.target.value })}
                        error={isMoneyValid(option.price_delta) ? undefined : m.admin.form.priceInvalid}
                      />
                      <TextField
                        label={m.admin.form.optionMultiplier}
                        inputMode="decimal"
                        disabled={readOnly}
                        placeholder="1.00"
                        value={option.price_multiplier ?? ""}
                        onChange={(event) => onOptionPatch(index, { price_multiplier: event.target.value })}
                        error={multInvalid ? m.admin.form.optionMultiplierInvalid : undefined}
                      />
                    </div>
                    <div className="grid grid-cols-2 items-start gap-2">
                      <TextField
                        label={m.admin.form.optionDailyRate}
                        inputMode="decimal"
                        disabled={readOnly}
                        value={option.rate_per_day ?? ""}
                        onChange={(event) => onOptionPatch(index, { rate_per_day: event.target.value })}
                        error={isMoneyValid(option.rate_per_day ?? null) ? undefined : m.admin.form.priceInvalid}
                      />
                      <TextField
                        label={m.admin.form.optionDuration}
                        inputMode="numeric"
                        disabled={readOnly}
                        placeholder="5"
                        value={option.duration_days ?? ""}
                        onChange={(event) => onOptionPatch(index, { duration_days: event.target.value })}
                        error={
                          isDurationValid(option.duration_days)
                            ? undefined
                            : m.admin.form.optionDurationInvalid
                        }
                      />
                    </div>
                    {option.price_delta?.trim() || option.price_multiplier?.trim() ? (
                      <div className="flex items-center gap-2">
                        {option.price_delta?.trim() ? <MoneyEffect raw={option.price_delta} /> : null}
                        {!multInvalid && option.price_multiplier?.trim() ? (
                          <span className="font-mono text-xs tabular-nums text-text-secondary">
                            {`${option.price_multiplier.trim()}x`}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <Button variant="secondary" disabled={readOnly} onClick={onOptionAdd} className="w-full">
              <Plus aria-hidden={true} className="me-2 size-4" />
              {m.admin.form.addOption}
            </Button>
          </section>
        ) : null}

        {tab === "logic" ? (
        <section aria-labelledby="logic-title" className="flex flex-col gap-3">
          <h3 id="logic-title" className="text-sm font-semibold text-text-primary">{m.admin.form.pricingRule}</h3>
          {pricingModes.length > 1 ? (
            <SelectField
              label={m.admin.form.pricingMode}
              placeholder={m.admin.form.pricingMode}
              value={String(field.pricing_rule?.mode ?? "none")}
              disabled={readOnly}
              options={pricingModes}
              onChange={(mode) => onPatch({ pricing_rule: { ...(field.pricing_rule ?? {}), mode, amount: field.pricing_rule?.amount ?? "0.00" } })}
            />
          ) : null}
          {["per_day_flat", "per_unit", "per_item"].includes(String(field.pricing_rule?.mode)) ? (
            <TextField
              label={m.admin.form.pricingRate}
              inputMode="decimal"
              disabled={readOnly}
              value={String(field.pricing_rule?.amount ?? "0.00")}
              onChange={(event) => onPatch({ pricing_rule: { ...(field.pricing_rule ?? {}), amount: event.target.value } })}
            />
          ) : null}
          {["per_item"].includes(String(field.pricing_rule?.mode)) && availableFields.some((item) => item.field_type === "date_range") ? (
            <SelectField
              label={m.admin.form.conditionSource}
              placeholder={m.admin.form.conditionSource}
              value={String(field.pricing_rule?.dateRangeFieldKey ?? "")}
              disabled={readOnly}
              options={[{ value: "", label: m.admin.form.noPricing }, ...availableFields.filter((item) => item.field_type === "date_range").map((item) => ({ value: item.field_key ?? deriveClientFieldKey(item.label), label: item.label }))]}
              onChange={(dateRangeFieldKey) => onPatch({ pricing_rule: { ...(field.pricing_rule ?? {}), dateRangeFieldKey } })}
            />
          ) : null}
          {field.field_type === "date_range" ? (
            <div className="flex flex-col gap-3 border-t border-border pt-3">
              <h3 className="text-sm font-semibold text-text-primary">{m.admin.form.autoEndTitle}</h3>
              <SelectField
                label={m.admin.form.autoEndFrom}
                placeholder={m.admin.form.autoEndNone}
                value={String(field.config?.auto_end_field_key ?? "")}
                disabled={readOnly}
                options={[
                  { value: "", label: m.admin.form.autoEndNone },
                  ...availableFields
                    .filter((item) => item.uid !== field.uid && OPTION_TYPES.includes(item.field_type))
                    .map((item) => ({
                      value: item.field_key ?? deriveClientFieldKey(item.label),
                      label: item.label,
                    })),
                ]}
                onChange={(autoEndFieldKey) => {
                  const config = { ...(field.config ?? {}) };
                  if (autoEndFieldKey) config.auto_end_field_key = autoEndFieldKey;
                  else delete config.auto_end_field_key;
                  onPatch({ config });
                }}
              />
              <p className="text-xs text-text-secondary">{m.admin.form.autoEndHint}</p>
            </div>
          ) : null}
          <h3 className="border-t border-border pt-3 text-sm font-semibold text-text-primary">{m.admin.form.conditionalVisibility}</h3>
          <Switch
            checked={Boolean(field.visibility_rule)}
            disabled={readOnly || availableFields.filter((item) => item.uid !== field.uid).length === 0}
            aria-label={m.admin.form.conditionalVisibility}
            onCheckedChange={(enabled) => onPatch({ visibility_rule: enabled ? { enabled: true, source_field_key: availableFields.find((item) => item.uid !== field.uid)?.field_key ?? "", operator: "is_filled", value: "" } : null })}
          />
          {field.visibility_rule ? (
            <>
              <SelectField
                label={m.admin.form.conditionSource}
                placeholder={m.admin.form.conditionSource}
                value={String(field.visibility_rule.source_field_key ?? "")}
                disabled={readOnly}
                options={availableFields.filter((item) => item.uid !== field.uid).map((item) => ({ value: item.field_key ?? deriveClientFieldKey(item.label), label: item.label }))}
                onChange={(source_field_key) => onPatch({ visibility_rule: { ...field.visibility_rule, source_field_key } })}
              />
              <SelectField
                label={m.admin.form.conditionOperator}
                placeholder={m.admin.form.conditionOperator}
                value={String(field.visibility_rule.operator ?? "is_filled")}
                disabled={readOnly}
                options={[
                  { value: "is_filled", label: m.admin.form.isFilled },
                  { value: "equals", label: m.admin.form.equals },
                  { value: "not_equals", label: m.admin.form.notEquals },
                  { value: "contains", label: m.admin.form.contains },
                  { value: "greater_than", label: m.admin.form.greaterThan },
                ]}
                onChange={(operator) => onPatch({ visibility_rule: { ...field.visibility_rule, operator } })}
              />
              {field.visibility_rule.operator !== "is_filled" ? (
                <TextField
                  label={m.admin.form.conditionValue}
                  value={String(field.visibility_rule.value ?? "")}
                  disabled={readOnly}
                  onChange={(event) => onPatch({ visibility_rule: { ...field.visibility_rule, value: event.target.value } })}
                />
              ) : null}
            </>
          ) : null}
        </section>
        ) : null}

        {tab === "properties" ? (
        <div className="border-t border-border pt-3">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={moreOpen}
            onClick={() => setShowMore((prev) => !prev)}
            className="h-auto! w-full justify-between! px-2 py-1.5 text-xs font-medium text-text-secondary"
          >
            <span>{m.admin.form.moreSettings}</span>
            {moreOpen ? (
              <ChevronUp aria-hidden={true} className="size-4 shrink-0" />
            ) : (
              <ChevronDown aria-hidden={true} className="size-4 shrink-0" />
            )}
          </Button>

          {moreOpen ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-text-secondary">{m.admin.form.fieldKey}</span>
                <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 font-mono text-xs text-text-primary break-all">
                  {previewKey || m.admin.form.fieldKeyPending}
                </p>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span id="active-label" className="text-sm font-medium text-text-primary">
                  {m.admin.form.activeToggle}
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
                    {m.admin.form.priceEffect}
                  </h3>
                  <TextField
                    label={m.admin.form.priceDelta}
                    inputMode="decimal"
                    disabled={readOnly}
                    value={field.price_delta ?? ""}
                    onChange={(event) => onPatch({ price_delta: event.target.value })}
                    error={error === "money" ? m.admin.form.priceInvalid : undefined}
                    hint={m.admin.form.priceHint}
                  />
                  <MoneyEffect raw={field.price_delta} />
                </section>
              ) : null}

            </div>
          ) : null}
        </div>
        ) : null}
      </div>
    </aside>
  );
}

// Shows a valid amount as money ("25,00 EUR" in the sq-AL format), or the plain reason it is not.
function MoneyEffect({ raw }: { raw: string | null }) {
  const m = useMessages();
  const money = useMoney();
  const normalized = normalizeMoney(raw);
  if (!isMoneyValid(raw)) return null;
  return (
    <p className="font-mono text-sm tabular-nums text-text-primary">
      {normalized === null ? m.admin.form.priceHint : money(normalized)}
    </p>
  );
}
