import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { Link } from "react-router";
import { z, type ZodType } from "zod";
import type { components } from "../../types/api";
import type { UserOut } from "../../lib/api";
import { COUNTRIES, COUNTRY_CODES } from "../../lib/countries";
import { sq } from "../../lib/messages";
import { Button } from "../../components/ui/Button";
import { SelectField } from "../../components/ui/SelectField";
import { TextField } from "../../components/ui/TextField";
import { useAuth } from "../auth/AuthProvider";

export type PublishedSchema = components["schemas"]["PublishedOut"];
export type SchemaField = components["schemas"]["FieldOut"];

export type FormValues = Record<string, string | boolean>;

const PHONE_RE = /^[+\d][\d\s().-]{5,24}$/;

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
export function buildResolver(fields: SchemaField[]) {
  const shape: Record<string, ZodType> = {};
  for (const field of fields) {
    const required = sq.auth.required(field.label);
    if (field.field_type === "boolean" || field.field_type === "checkbox") {
      shape[field.field_key] = field.required
        ? z.boolean().refine((v) => v === true, { message: required })
        : z.boolean();
      continue;
    }
    if (field.field_type === "select" || field.field_type === "radio" || field.field_type === "price_tier") {
      const allowed = (field.options ?? []).map((o) => o.value);
      const base = z.string().refine((v) => v === "" || allowed.includes(v), { message: required });
      shape[field.field_key] = field.required ? base.refine((v) => v !== "", { message: required }) : base;
      continue;
    }
    if (field.field_type === "country") {
      const base = z.string().refine((v) => v === "" || /^[A-Z]{2}$/.test(v), { message: required });
      shape[field.field_key] = field.required ? base.refine((v) => v !== "", { message: required }) : base;
      continue;
    }
    if (field.field_type === "email") {
      const emailCheck = z
        .string()
        .refine((v) => v.trim() === "" || z.string().email().safeParse(v.trim()).success, {
          message: sq.form.emailInvalid,
        });
      shape[field.field_key] = field.required
        ? emailCheck.refine((v) => v.trim() !== "", { message: required })
        : emailCheck;
      continue;
    }
    if (field.field_type === "phone") {
      const phoneCheck = z
        .string()
        .refine((v) => v.trim() === "" || PHONE_RE.test(v.trim()), {
          message: sq.form.phoneInvalid,
        });
      shape[field.field_key] = field.required
        ? phoneCheck.refine((v) => v.trim() !== "", { message: required })
        : phoneCheck;
      continue;
    }
    if (field.field_type === "number") {
      const numeric = z
        .string()
        .refine((v) => v === "" || /^-?\d+(\.\d+)?$/.test(v), { message: sq.form.numberInvalid });
      shape[field.field_key] = field.required
        ? numeric.refine((v) => v !== "", { message: required })
        : numeric;
      continue;
    }
    const text = z.string();
    shape[field.field_key] = field.required
      ? text.refine((v) => v.trim() !== "", { message: required })
      : text;
  }
  return z.object(shape);
}

export function defaultValues(fields: SchemaField[], user: UserOut | null = null): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    if (field.field_type === "boolean" || field.field_type === "checkbox") {
      values[field.field_key] = false;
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
  submitLabel: string;
  footer?: ReactNode;
  enablePrefill?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
};

export function DynamicFormGenerator({
  schema,
  onValuesChange,
  onSubmit,
  submitting,
  submitLabel,
  footer,
  enablePrefill = true,
  onDirtyChange,
}: Props) {
  const { user } = useAuth();
  const baseId = useId();
  const effectiveUser = enablePrefill ? user : null;
  const fields = useMemo(
    () => [...schema.fields].sort((a, b) => a.position - b.position),
    [schema],
  );
  // zod infers a looser shape than FormValues; the runtime shape is the same object built above.
  const resolver = useMemo(
    () => zodResolver(buildResolver(fields)) as unknown as Resolver<FormValues>,
    [fields],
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

  const { errors, dirtyFields, isDirty } = form.formState;
  const lastQuotedSchemaRef = useRef<string | null>(null);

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

  const hintIdFor = (name: string) => `${baseId}-hint-${name}`;

  const renderPrefillHint = (name: string) => {
    if (!prefilledKeys.has(name) || dirtyFields[name]) return null;
    return (
      <p id={hintIdFor(name)} className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
        <span>{sq.form.prefillHint}</span>
        <Link
          to="/profile"
          className="font-medium text-action-primary underline underline-offset-2 hover:text-action-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          {sq.form.editProfileLink}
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
        {fields.map((field) => {
          const name = field.field_key;
          const error = errors[name]?.message as string | undefined;
          const showHint = prefilledKeys.has(name) && !dirtyFields[name];
          const cell = gridSpanClass[field.col_span] ?? gridSpanClass[12];

          let content: ReactNode;
          if (field.field_type === "boolean" || field.field_type === "checkbox") {
            content = (
              <div className="flex flex-col gap-1">
                <label className="flex min-h-control items-center gap-3 text-base text-text-primary">
                  <input
                    type="checkbox"
                    className="size-5 accent-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    {...form.register(name)}
                  />
                  <span>{field.label}</span>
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
                      label={field.label}
                      value={typeof controlled.value === "string" ? controlled.value : ""}
                      onChange={controlled.onChange}
                      placeholder={sq.form.countryPlaceholder}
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
                    label={field.label}
                    value={typeof controlled.value === "string" ? controlled.value : ""}
                    onChange={controlled.onChange}
                    placeholder={sq.form.selectPlaceholder}
                    options={(field.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
                    required={field.required}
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
                  label={field.label}
                  type={inputType}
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
            </div>
          );
        })}
      </div>
      {footer}
      <Button type="submit" loading={submitting}>
        {submitting ? sq.form.submitting : submitLabel}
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
