import type { components } from "../../types/api";
import { useMessages } from "../../lib/locale";

type FieldValueOut = components["schemas"]["FieldValueOut"];

export type SubmissionFieldRow = {
  key: string;
  label: string;
  field_type: string;
  value?: unknown;
  display_value: string;
  config?: Record<string, unknown>;
  translations?: Record<string, unknown>;
  options?: Array<Record<string, unknown>>;
  submission_id?: number;
  attachments?: Array<{ id: number; name: string }>;
};

type SubmissionLike = {
  values: Record<string, unknown>;
  field_values?: FieldValueOut[];
  id?: number;
  attachments?: Array<{ id: number; field_key: string; name: string }>;
};

// field_values carries the label the applicant saw; raw values only have keys.
export function submissionFieldRows(row: SubmissionLike, locale: "sq" | "en" = "sq"): SubmissionFieldRow[] {
  if (row.field_values && row.field_values.length > 0) {
    return row.field_values.map((field) => {
      const translated = field.translations?.[locale] as Record<string, unknown> | undefined;
      let display = field.display_value;
      if (field.field_type === "date_range" && field.value && typeof field.value === "object") {
        const range = field.value as { start?: string; end?: string };
        display = [range.start, range.end].filter(Boolean).join(" – ");
      }
      if (["select", "radio", "price_tier"].includes(field.field_type) && typeof field.value === "string") {
        const option = field.options?.find((item) => item.value === field.value);
        const localizedOptions = translated?.options as Record<string, string> | undefined;
        display = localizedOptions?.[field.value] ?? (typeof option?.label === "string" ? option.label : display);
      }
      return {
        ...field,
        label: typeof translated?.label === "string" ? translated.label : field.label,
        display_value: display,
        submission_id: row.id,
        attachments: row.attachments?.filter((attachment) => attachment.field_key === field.key) ?? [],
      };
    });
  }
  return Object.entries(row.values).map(([key, value]) => ({
    key,
    label: key,
    field_type: "text",
    value,
    display_value: String(value),
  }));
}

// Signature answers may be a drawn image stored as a data URL, or a typed name.
export function signatureImageSource(field: {
  field_type?: string;
  value?: unknown;
  display_value?: string;
}): string | null {
  if (field.field_type !== "signature") return null;
  for (const candidate of [field.value, field.display_value]) {
    if (typeof candidate === "string" && candidate.startsWith("data:image/")) {
      return candidate;
    }
  }
  return null;
}

export function isSignatureImage(field: {
  field_type?: string;
  value?: unknown;
  display_value?: string;
}): boolean {
  return signatureImageSource(field) !== null;
}

export function SubmissionFieldValue({
  field,
  empty,
  signatureAlt,
  downloadAttachment,
}: {
  field: SubmissionFieldRow;
  empty: string;
  signatureAlt: string;
  downloadAttachment?: (name: string) => string;
}) {
  const { form } = useMessages();
  const src = signatureImageSource(field);
  if (src) {
    return (
      <img
        src={src}
        alt={signatureAlt}
        className="max-h-28 w-auto max-w-full rounded-md border border-border bg-surface object-contain"
      />
    );
  }
  if (field.field_type === "file_upload" && field.attachments?.length && field.submission_id) {
    return (
      <ul className="flex flex-col gap-1">
        {field.attachments.map((attachment) => (
          <li key={attachment.id}>
            <a
              className="font-medium text-action-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-focus-ring"
              href={`/api/submissions/${field.submission_id}/attachments/${attachment.id}`}
              aria-label={downloadAttachment?.(attachment.name) ?? attachment.name}
            >
              {attachment.name}
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (field.field_type === "repeatable_group" && Array.isArray(field.value)) {
    const children = (field.config?.children as Array<{ field_key?: string; label?: string }> | undefined) ?? [];
    return (
      <ul className="flex flex-col gap-3">
        {field.value.map((item, index) => {
          const values = item && typeof item === "object" ? item as Record<string, unknown> : {};
          return (
            <li key={index} className="rounded-md border border-border bg-surface-subtle p-3">
              <p className="mb-2 text-xs font-semibold text-text-secondary">{form.addPerson} {index + 1}</p>
              <dl className="flex flex-col gap-1">
                {children.map((child) => (
                  <div key={child.field_key} className="flex flex-wrap gap-x-2 text-sm">
                    <dt className="text-text-secondary">{child.label ?? child.field_key}:</dt>
                    <dd className="text-text-primary">{String(values[child.field_key ?? ""] ?? "")}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
    );
  }
  if ((field.field_type === "boolean" || field.field_type === "checkbox" || field.field_type === "consent") && typeof field.value === "boolean") {
    return <>{field.value ? form.choice.yes : form.choice.no}</>;
  }
  return <>{field.display_value || String(field.value ?? "") || empty}</>;
}
