import { useEffect, useMemo, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { z, type ZodType } from "zod";
import type { components } from "../../types/api";
import { SelectField } from "../../components/ui/SelectField";
import { TextField } from "../../components/ui/TextField";
import { sq } from "../../lib/messages";

export type PublishedSchema = components["schemas"]["PublishedOut"];
export type SchemaField = components["schemas"]["FieldOut"];

export type FormValues = Record<string, string | boolean>;

// Builds the resolver from the published fields only. Values are read by the resolver at validation
// time, so there is no stale closure over a previous value snapshot (HANDOVER 14.12).
export function buildResolver(fields: SchemaField[]) {
  const shape: Record<string, ZodType> = {};
  for (const field of fields) {
    const required = `${field.label} ${sq.form.val_required}`;
    if (field.field_type === "boolean" || field.field_type === "checkbox") {
      shape[field.field_key] = field.required
        ? z.boolean().refine((v) => v === true, { message: `${field.label} ${sq.form.val_checkbox}` })
        : z.boolean();
      continue;
    }
    if (field.field_type === "select" || field.field_type === "radio" || field.field_type === "price_tier") {
      const allowed = (field.options ?? []).map((o) => o.value);
      const base = z.string().refine((v) => v === "" || allowed.includes(v), { message: sq.form.val_option });
      shape[field.field_key] = field.required ? base.refine((v) => v !== "", { message: required }) : base;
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

export function defaultValues(fields: SchemaField[]): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    values[field.field_key] = field.field_type === "boolean" || field.field_type === "checkbox" ? false : "";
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
};

export function DynamicFormGenerator({
  schema,
  onValuesChange,
  onSubmit,
  submitting,
  submitLabel,
  footer,
}: Props) {
  const fields = useMemo(
    () => [...schema.fields].sort((a, b) => a.position - b.position),
    [schema],
  );
  // zod infers a looser shape than FormValues; the runtime shape is the same object built above.
  const resolver = useMemo(
    () => zodResolver(buildResolver(fields)) as unknown as Resolver<FormValues>,
    [fields],
  );
  const initial = useMemo(() => defaultValues(fields), [fields]);

  const form = useForm<FormValues>({
    resolver,
    defaultValues: initial,
    mode: "onTouched",
  });

  const { errors } = form.formState;
  // One subscription per mount, torn down on unmount. The quote hook debounces the values it receives.
  useEffect(() => {
    const subscription = form.watch((values) => onValuesChange(values as FormValues));
    return () => subscription.unsubscribe();
  }, [form, onValuesChange]);

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={form.handleSubmit((values) => onSubmit(values as FormValues))}
    >
      {fields.map((field) => {
        const name = field.field_key;
        const error = errors[name]?.message as string | undefined;

        if (field.field_type === "boolean" || field.field_type === "checkbox") {
          return (
            <div key={name} className="flex flex-col gap-1">
              <label className="flex min-h-11 items-center gap-3 text-base text-text-primary">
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
        }

        if (field.field_type === "select" || field.field_type === "radio" || field.field_type === "price_tier") {
          return (
            <Controller
              key={name}
              control={form.control}
              name={name}
              render={({ field: controlled }) => (
                <SelectField
                  label={field.label}
                  value={typeof controlled.value === "string" ? controlled.value : ""}
                  onChange={controlled.onChange}
                  placeholder={sq.form.selectPlaceholder}
                  options={(field.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
                  error={error}
                />
              )}
            />
          );
        }

        const inputType =
          field.field_type === "number" ? "text" : field.field_type === "date" ? "date" : "text";
        return (
          <TextField
            key={name}
            label={field.label}
            type={inputType}
            inputMode={field.field_type === "number" ? "decimal" : undefined}
            error={error}
            {...form.register(name)}
          />
        );
      })}
      {footer}
      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting || undefined}
        className="inline-flex min-h-11 items-center justify-center rounded-md bg-action-primary px-4 text-sm font-medium text-action-primary-text hover:bg-action-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring active:translate-y-px"
      >
        {submitting ? sq.form.submitting : submitLabel}
      </button>
    </form>
  );
}
