import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { Link } from "react-router";
import { z, type ZodType } from "zod";
import type { components } from "../../types/api";
import type { UserOut } from "../../lib/api";
import { COUNTRIES, COUNTRY_CODES } from "../../lib/countries";
import { sq } from "../../lib/messages";
import type { AdminMessages } from "../../lib/messages.en";
import { useLocale, useMessages } from "../../lib/locale";
import { Button } from "../../components/ui/Button";
import { SelectField } from "../../components/ui/SelectField";
import { SignaturePad } from "../../components/ui/SignaturePad";
import { TextField } from "../../components/ui/TextField";
import { useAuth } from "../auth/AuthProvider";
import { autoEndDate, durationForSelection } from "./autoEndDate";

export type PublishedSchema = components["schemas"]["PublishedOut"];
export type SchemaField = components["schemas"]["FieldOut"];

export type FormValues = Record<string, unknown>;
export type StagedUpload = { token: string; name: string; size_bytes: number; content_type: string };

const PHONE_RE = /^[+\d][\d\s().-]{5,24}$/;

export function isPublishedFieldVisible(field: SchemaField, answers: Record<string, unknown>): boolean {
  const rule = field.visibility_rule;
  if (!rule || rule.enabled === false) return true;
  const sourceKey = String(rule.source_field_key ?? rule.sourceFieldKey ?? "");
  if (!sourceKey) return true;
  const value = answers[sourceKey];
  const target = String(rule.value ?? "").trim().toLowerCase();
  const actual = typeof value === "boolean" ? String(value) : String(value ?? "").trim().toLowerCase();
  switch (rule.operator) {
    case "is_filled":
      if (Array.isArray(value)) return value.length > 0;
      if (value && typeof value === "object" && "start" in value) {
        const range = value as { start?: string; end?: string };
        return Boolean(range.start && range.end);
      }
      return value !== null && value !== undefined && actual !== "";
    case "equals": return actual === target;
    case "not_equals": return actual !== target;
    case "contains": return actual.includes(target);
    case "greater_than": {
      const numeric = Array.isArray(value) ? value.length : Number(value);
      return Number.isFinite(numeric) && numeric > Number(rule.value);
    }
    default: return true;
  }
}

function prefillForField(field: SchemaField, user: UserOut | null): string {
  if (!user) return "";
  const key = field.field_key;
  if (field.field_type === "email" && key === "email") return user.email ?? "";
  if (field.field_type === "phone" && (key === "telefon" || key === "phone")) return user.phone ?? "";
  if (field.field_type === "country" && (key === "shteti" || key === "country")) {
    const code = (user.country ?? "").trim().toUpperCase();
    return /^[A-Z]{2}$/.test(code) ? code : "";
  }
  if (key === "emri") return user.first_name ?? "";
  if (key === "mbiemri") return user.last_name ?? "";
  return "";
}

// Builds the resolver from the published fields only. Values are read by the resolver at validation
// time, so there is no stale closure over a previous value snapshot (HANDOVER 14.12).
export function buildResolver(fields: SchemaField[], m: AdminMessages = sq) {
  const shape: Record<string, ZodType> = {};
  for (const field of fields) {
    const required = m.auth.required(field.label);
    if (field.field_type === "section_divider" || field.field_type === "formula_display") continue;
    if (field.field_type === "date_range") {
      const range = z.object({ start: z.string(), end: z.string() });
      shape[field.field_key] = field.required && !field.visibility_rule
        ? range.refine((v) => Boolean(v.start && v.end && v.end >= v.start), { message: required })
        : range;
      continue;
    }
    if (field.field_type === "number_stepper") {
      const config = field.config ?? {};
      const min = Number(config.min ?? 0);
      const max = Number(config.max ?? 999999);
      const numeric = z.string().refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max), { message: m.form.numberInvalid });
      shape[field.field_key] = field.required && !field.visibility_rule
        ? numeric.refine((v) => v !== "", { message: required })
        : numeric;
      continue;
    }
    if (field.field_type === "repeatable_group") {
      const rows = z.array(z.record(z.string(), z.unknown()));
      shape[field.field_key] = field.required && !field.visibility_rule
        ? rows.min(1, { message: required })
        : rows;
      continue;
    }
    if (field.field_type === "consent") {
      shape[field.field_key] = field.required && !field.visibility_rule
        ? z.boolean().refine((v) => v, { message: required })
        : z.boolean();
      continue;
    }
    if (field.field_type === "file_upload") {
      shape[field.field_key] = z.unknown();
      continue;
    }
    if (field.field_type === "boolean" || field.field_type === "checkbox") {
      shape[field.field_key] = field.required && !field.visibility_rule
        ? z.boolean().refine((v) => v === true, { message: required })
        : z.boolean();
      continue;
    }
    if (field.field_type === "select" || field.field_type === "radio" || field.field_type === "price_tier") {
      const allowed = (field.options ?? []).map((o) => o.value);
      const base = z.string().refine((v) => v === "" || allowed.includes(v), { message: required });
      shape[field.field_key] = field.required && !field.visibility_rule ? base.refine((v) => v !== "", { message: required }) : base;
      continue;
    }
    if (field.field_type === "country") {
      const base = z.string().refine((v) => v === "" || /^[A-Z]{2}$/.test(v), { message: required });
      shape[field.field_key] = field.required && !field.visibility_rule ? base.refine((v) => v !== "", { message: required }) : base;
      continue;
    }
    if (field.field_type === "email") {
      const emailCheck = z
        .string()
        .refine((v) => v.trim() === "" || z.string().email().safeParse(v.trim()).success, {
          message: m.form.emailInvalid,
        });
      shape[field.field_key] = field.required && !field.visibility_rule
        ? emailCheck.refine((v) => v.trim() !== "", { message: required })
        : emailCheck;
      continue;
    }
    if (field.field_type === "phone") {
      const phoneCheck = z
        .string()
        .refine((v) => v.trim() === "" || PHONE_RE.test(v.trim()), {
          message: m.form.phoneInvalid,
        });
      shape[field.field_key] = field.required && !field.visibility_rule
        ? phoneCheck.refine((v) => v.trim() !== "", { message: required })
        : phoneCheck;
      continue;
    }
    if (field.field_type === "number") {
      const numeric = z
        .string()
        .refine((v) => v === "" || /^-?\d+(\.\d+)?$/.test(v), { message: m.form.numberInvalid });
      shape[field.field_key] = field.required && !field.visibility_rule
        ? numeric.refine((v) => v !== "", { message: required })
        : numeric;
      continue;
    }
    const text = z.string();
    shape[field.field_key] = field.required && !field.visibility_rule
      ? text.refine((v) => v.trim() !== "", { message: required })
      : text;
  }
  return z.object(shape);
}

export function defaultValues(fields: SchemaField[], user: UserOut | null = null): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    if (field.field_type === "boolean" || field.field_type === "checkbox" || field.field_type === "consent") {
      values[field.field_key] = false;
    } else if (field.field_type === "date_range") {
      values[field.field_key] = { start: "", end: "" };
    } else if (field.field_type === "repeatable_group") {
      values[field.field_key] = [];
    } else if (field.field_type === "number_stepper") {
      values[field.field_key] = String(field.config?.default ?? "1");
    } else {
      values[field.field_key] = prefillForField(field, user);
    }
  }
  return values;
}

type Props = {
  schema: PublishedSchema;
  onValuesChange: (values: FormValues) => void;
  onSubmit: (values: FormValues) => void;
  submitting: boolean;
  calculatedTotal?: string | null;
  submitLabel: string;
  footer?: ReactNode;
  enablePrefill?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  uploadsEnabled?: boolean;
  stageUpload?: (fieldKey: string, file: File, values: FormValues) => Promise<StagedUpload>;
};

export function DynamicFormGenerator({
  schema,
  onValuesChange,
  onSubmit,
  submitting,
  calculatedTotal = null,
  submitLabel,
  footer,
  enablePrefill = true,
  onDirtyChange,
  uploadsEnabled = false,
  stageUpload,
}: Props) {
  const { user } = useAuth();
  const m = useMessages();
  const [locale] = useLocale();
  const [uploadStates, setUploadStates] = useState<Record<string, { name?: string; error?: string; loading?: boolean }>>({});
  const baseId = useId();
  const effectiveUser = enablePrefill ? user : null;
  const fields = useMemo(
    () => [...schema.fields].sort((a, b) => a.position - b.position),
    [schema],
  );
  // zod infers a looser shape than FormValues; the runtime shape is the same object built above.
  const resolver = useMemo(
    () => zodResolver(buildResolver(fields, m)) as unknown as Resolver<FormValues>,
    [fields, m],
  );
  const initial = useMemo(() => defaultValues(fields, effectiveUser), [fields, effectiveUser]);
  const prefilledKeys = useMemo(() => {
    const set = new Set<string>();
    for (const field of fields) {
      if (prefillForField(field, effectiveUser) !== "") {
        set.add(field.field_key);
      }
    }
    return set;
  }, [fields, effectiveUser]);
  const countryOptions = useMemo(() => {
    const code = (effectiveUser?.country ?? "").trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && !COUNTRY_CODES.has(code)) {
      return [...COUNTRIES, { value: code, label: code }];
    }
    return COUNTRIES;
  }, [effectiveUser]);

  const form = useForm<FormValues>({
    resolver,
    defaultValues: initial,
    mode: "onTouched",
  });
  const watchedValues = form.watch();
  const visibleFields = fields.filter((field) => isPublishedFieldVisible(field, watchedValues));

  const { errors, dirtyFields, isDirty } = form.formState;
  const lastQuotedSchemaRef = useRef<string | null>(null);
  const autoEndInputsRef = useRef<Record<string, { start: string; source: string; days: number }>>({});

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const sig = `${schema.form_key}:${schema.schema_version_id}`;
    if (lastQuotedSchemaRef.current !== sig) {
      lastQuotedSchemaRef.current = sig;
      onValuesChange(initial);
    }
  }, [schema.form_key, schema.schema_version_id, initial, onValuesChange]);

  // One subscription per mount, torn down on unmount. The quote hook debounces the values it receives.
  useEffect(() => {
    const subscription = form.watch((values) => onValuesChange(values as FormValues));
    return () => subscription.unsubscribe();
  }, [form, onValuesChange]);

  useEffect(() => {
    if (!enablePrefill || !isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [enablePrefill, isDirty]);

  // A linked package prefills the end date whenever the start date or package
  // changes. A manual end-date edit is kept because it changes neither input.
  useEffect(() => {
    for (const field of fields) {
      if (field.field_type !== "date_range") continue;
      const sourceKey = String(field.config?.auto_end_field_key ?? "");
      if (!sourceKey) continue;
      const range = watchedValues[field.field_key] as { start?: string; end?: string } | undefined;
      const start = range?.start ?? "";
      const source = String(watchedValues[sourceKey] ?? "");
      const days = durationForSelection(fields, sourceKey, watchedValues[sourceKey]);
      if (!start || days === 0) continue;
      const previous = autoEndInputsRef.current[field.field_key];
      if (previous && previous.start === start && previous.source === source && previous.days === days) {
        continue;
      }
      autoEndInputsRef.current[field.field_key] = { start, source, days };
      const end = autoEndDate(start, days);
      if (end && end !== range?.end) {
        form.setValue(
          field.field_key,
          { start, end },
          { shouldDirty: false, shouldTouch: false, shouldValidate: false },
        );
      }
    }
  }, [fields, form, watchedValues]);

  const hintIdFor = (name: string) => `${baseId}-hint-${name}`;

  const renderPrefillHint = (name: string) => {
    if (!prefilledKeys.has(name) || dirtyFields[name]) return null;
    return (
      <p id={hintIdFor(name)} className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
        <span>{m.form.prefillHint}</span>
        <Link
          to="/profile"
          className="font-medium text-action-primary underline underline-offset-2 hover:text-action-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          {m.form.editProfileLink}
        </Link>
      </p>
    );
  };

  const design = schema.design ?? "classic";
  const designTokens = schema.design_tokens ?? {};
  const surface = designTokens.surface ?? "paper";
  const accent = designTokens.accent ?? "blue";
  const density = designTokens.density ?? (design === "compact" ? "compact" : "comfortable");
  const corners = designTokens.corners ?? "soft";
  const gridClass =
    density === "compact"
      ? "grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-x-3"
      : design === "editorial"
        ? "grid grid-cols-1 gap-6 sm:grid-cols-12 sm:gap-x-6"
        : "grid grid-cols-1 gap-5 sm:grid-cols-12";

  return (
    <form
      className="form-design-render flex flex-col gap-5"
      data-form-surface={surface}
      data-form-accent={accent}
      data-form-corners={corners}
      noValidate
      onSubmit={form.handleSubmit((values) => onSubmit(values as FormValues))}
    >
      <div className={gridClass} data-form-design={design}>
        {visibleFields.map((field) => {
          const name = field.field_key;
          const fieldTranslations = field.translations?.[locale] as Record<string, string> | undefined;
          const label = String(fieldTranslations?.label ?? field.label);
          const helperText = String(fieldTranslations?.helper_text ?? field.config?.helper_text ?? "").trim();
          const error = errors[name]?.message as string | undefined;
          const showHint = prefilledKeys.has(name) && !dirtyFields[name];
          const cell = gridSpanClass[field.col_span] ?? gridSpanClass[12];
          const autoEndSourceKey =
            field.field_type === "date_range" ? String(field.config?.auto_end_field_key ?? "") : "";
          const autoEndDays = autoEndSourceKey
            ? durationForSelection(fields, autoEndSourceKey, watchedValues[autoEndSourceKey])
            : 0;

          let content: ReactNode;
          if (field.field_type === "section_divider") {
            content = <h2 className="col-span-full border-b border-border pb-2 text-lg font-semibold text-text-primary">{String(field.config?.heading_sq ?? field.config?.heading ?? label)}</h2>;
          } else if (field.field_type === "formula_display") {
            content = <div className="rounded-md border border-border bg-surface-subtle p-4"><p className="text-sm font-medium text-text-primary">{label}</p><p className="mt-1 text-xs text-text-secondary">{String(field.config?.description_sq ?? field.config?.description ?? m.form.calculatedByServer)}</p>{calculatedTotal ? <p className="mt-3 font-mono text-xl font-semibold tabular-nums text-text-primary">{calculatedTotal}</p> : null}</div>;
          } else if (field.field_type === "date_range") {
            content = (
              <div className="flex flex-col gap-1">
                <Controller
                  control={form.control}
                  name={name}
                  render={({ field: controlled }) => {
                    const value = controlled.value && typeof controlled.value === "object" ? controlled.value as { start?: string; end?: string } : {};
                    return <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2"><legend className="mb-2 text-xs font-medium text-text-primary">{label}{field.required ? " *" : ""}</legend><TextField label={m.form.dateFrom} labelClassName="text-xs" type="date" required={field.required} value={value.start ?? ""} onChange={(event) => controlled.onChange({ ...value, start: event.target.value })} error={error} /><TextField label={m.form.dateTo} labelClassName="text-xs" type="date" required={field.required} min={value.start} value={value.end ?? ""} onChange={(event) => controlled.onChange({ ...value, end: event.target.value })} /></fieldset>;
                  }}
                />
                {autoEndDays > 0 ? (
                  <p className="text-xs text-text-secondary">{m.form.autoEndHint(autoEndDays)}</p>
                ) : null}
              </div>
            );
          } else if (field.field_type === "repeatable_group") {
            const children = Array.isArray(field.config?.children) ? field.config.children as Array<{ field_key: string; label: string; required?: boolean }> : [];
            content = (
              <Controller control={form.control} name={name} render={({ field: controlled }) => {
                const rows = Array.isArray(controlled.value) ? controlled.value as Array<Record<string, string>> : [];
                const updateRow = (index: number, childKey: string, value: string) => controlled.onChange(rows.map((row, i) => i === index ? { ...row, [childKey]: value } : row));
                return <fieldset className="flex flex-col gap-3"><legend className="text-xs font-medium text-text-primary">{label}</legend>{rows.map((row, index) => <div key={index} className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-2">{children.map((child) => <TextField key={child.field_key} label={String(child.label)} labelClassName="text-xs" required={child.required} value={row[child.field_key] ?? ""} onChange={(event) => updateRow(index, child.field_key, event.target.value)} />)}<Button type="button" variant="secondary" size="sm" className="sm:col-span-2" onClick={() => controlled.onChange(rows.filter((_, i) => i !== index))}>{m.form.removePerson}</Button></div>)}<Button type="button" variant="secondary" size="sm" onClick={() => controlled.onChange([...rows, Object.fromEntries(children.map((child) => [child.field_key, ""]))])}>{m.form.addPerson}</Button>{error ? <p className="text-sm text-feedback-error">{error}</p> : null}</fieldset>;
              }} />
            );
          } else if (field.field_type === "consent") {
            const consentText = String(fieldTranslations?.consent_text ?? field.config?.["consent_text"] ?? label);
            content = <div className="flex flex-col gap-1"><label className="flex min-h-control items-center gap-3 text-xs text-text-primary"><input type="checkbox" className="size-4 accent-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring" {...form.register(name)} /><span>{consentText}{field.required ? " *" : ""}</span></label>{error ? <p className="text-sm text-feedback-error">{error}</p> : null}</div>;
          } else if (field.field_type === "file_upload") {
            const state = uploadStates[name];
            content = (
              <Controller
                control={form.control}
                name={name}
                render={({ field: controlled }) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor={`${baseId}-${name}`} className="text-xs font-medium text-text-primary">
                      {label}{field.required ? " *" : ""}
                    </label>
                    <input
                      id={`${baseId}-${name}`}
                      type="file"
                      disabled={!uploadsEnabled || !stageUpload || Boolean(state?.loading)}
                      accept={String(field.config?.accepted_files ?? ".pdf,.jpg,.png")}
                      aria-invalid={Boolean(error || state?.error)}
                      aria-describedby={`${baseId}-${name}-status`}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (!file || !stageUpload) return;
                        const values = { ...form.getValues() };
                        delete values[name];
                        setUploadStates((previous) => ({ ...previous, [name]: { loading: true } }));
                        void stageUpload(name, file, values).then(
                          (result) => {
                            controlled.onChange(result.token);
                            setUploadStates((previous) => ({ ...previous, [name]: { name: result.name } }));
                          },
                          (uploadError: unknown) => {
                            setUploadStates((previous) => ({
                              ...previous,
                              [name]: { error: uploadError instanceof Error ? uploadError.message : m.errors.generic },
                            }));
                          },
                        );
                      }}
                      className="min-h-control rounded-md border border-border bg-surface px-3 py-2 text-xs text-text-primary file:mr-3 file:rounded-sm file:border-0 file:bg-surface-subtle file:px-2 file:py-1 file:text-xs file:font-medium"
                    />
                    <p id={`${baseId}-${name}-status`} aria-live="polite" className="text-xs text-text-secondary">
                      {!uploadsEnabled ? m.form.uploadUnavailable : state?.loading ? m.form.uploadScanning : state?.name ?? m.form.uploadRetry}
                    </p>
                    {state?.error || error ? <p className="text-sm text-feedback-error">{state?.error ?? error}</p> : null}
                  </div>
                )}
              />
            );
          } else if (field.field_type === "boolean" || field.field_type === "checkbox") {
            content = (
              <div className="flex flex-col gap-1">
                <label className="flex min-h-control items-center gap-3 text-xs text-text-primary">
                  <input
                    type="checkbox"
                    className="size-4 accent-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    {...form.register(name)}
                  />
                  <span>{label}</span>
                </label>
                {error ? <p className="text-sm text-feedback-error">{error}</p> : null}
              </div>
            );
          } else if (field.field_type === "country") {
            content = (
              <div className="flex flex-col gap-1">
                <Controller
                  control={form.control}
                  name={name}
                  render={({ field: controlled }) => (
                    <SelectField
                      label={label}
                      labelClassName="text-xs"
                      triggerClassName="!text-sm"
                      value={typeof controlled.value === "string" ? controlled.value : ""}
                      onChange={controlled.onChange}
                      placeholder={m.form.countryPlaceholder}
                      options={countryOptions}
                      required={field.required}
                      searchable
                      clearable={!field.required}
                      ariaDescribedBy={showHint ? hintIdFor(name) : undefined}
                      error={error}
                    />
                  )}
                />
                {renderPrefillHint(name)}
              </div>
            );
          } else if (
            field.field_type === "select" ||
            field.field_type === "radio" ||
            field.field_type === "price_tier"
          ) {
            content = (
              <Controller
                control={form.control}
                name={name}
                render={({ field: controlled }) => (
                  <SelectField
                    label={label}
                    labelClassName="text-xs"
                    triggerClassName="!text-sm"
                    value={typeof controlled.value === "string" ? controlled.value : ""}
                    onChange={controlled.onChange}
                    placeholder={m.form.selectPlaceholder}
                    options={(field.options ?? []).map((o) => ({
                      value: o.value,
                      label:
                        Number(o.duration_days ?? 0) > 0
                          ? `${o.label} (${m.form.durationDays(Number(o.duration_days))})`
                          : o.label,
                    }))}
                    required={field.required}
                    error={error}
                  />
                )}
              />
            );
          } else if (field.field_type === "signature") {
            content = (
              <Controller
                control={form.control}
                name={name}
                render={({ field: controlled }) => (
                  <SignaturePad
                    label={label}
                    value={typeof controlled.value === "string" ? controlled.value : ""}
                    onChange={controlled.onChange}
                    error={error}
                  />
                )}
              />
            );
          } else {
            const inputType =
              field.field_type === "number"
                ? "text"
                : field.field_type === "date"
                  ? "date"
                  : field.field_type === "email"
                    ? "email"
                    : field.field_type === "phone"
                      ? "tel"
                      : "text";
            content = (
              <div className="flex flex-col gap-1">
                <TextField
                  label={label}
                  labelClassName="text-xs"
                  min={field.field_type === "number_stepper" ? Number(field.config?.min ?? 1) : undefined}
                  max={field.field_type === "number_stepper" ? Number(field.config?.max ?? 8) : undefined}
                  step={field.field_type === "number_stepper" ? Number(field.config?.step ?? 1) : undefined}
                  type={field.field_type === "number_stepper" ? "number" : inputType}
                  required={field.required}
                  aria-describedby={showHint ? hintIdFor(name) : undefined}
                  inputMode={
                    field.field_type === "number"
                      ? "decimal"
                      : field.field_type === "phone"
                        ? "tel"
                        : field.field_type === "email"
                          ? "email"
                          : undefined
                  }
                  error={error}
                  {...form.register(name)}
                />
                {renderPrefillHint(name)}
              </div>
            );
          }

          return (
            <div key={name} className={cell}>
              {content}
              {helperText ? <p className="mt-1 text-xs text-text-secondary">{helperText}</p> : null}
            </div>
          );
        })}
      </div>
      {footer}
      <Button type="submit" loading={submitting}>
        {submitting ? m.form.submitting : submitLabel}
      </Button>
    </form>
  );
}

// Static classes so Tailwind keeps every span in the build.
const gridSpanClass: Record<number, string> = {
  1: "sm:col-span-1",
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
  7: "sm:col-span-7",
  8: "sm:col-span-8",
  9: "sm:col-span-9",
  10: "sm:col-span-10",
  11: "sm:col-span-11",
  12: "sm:col-span-12",
};
