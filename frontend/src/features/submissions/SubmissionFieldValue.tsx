import type { components } from "../../types/api";
import { useMessages } from "../../lib/locale";
import { AttachmentList } from "./answers/AttachmentList";
import { DateRangeValue } from "./answers/DateRangeValue";
import { RepeatableGroupTable } from "./answers/RepeatableGroupTable";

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
  attachments?: Array<{ id: number; name: string; size_bytes?: number }>;
};

type SubmissionLike = {
  values: Record<string, unknown>;
  field_values?: FieldValueOut[];
  id?: number;
  attachments?: Array<{
    id: number;
    field_key: string;
    name: string;
    size_bytes?: number;
  }>;
};

// field_values carries the label the applicant saw; raw values only have keys.
export function submissionFieldRows(row: SubmissionLike, locale: "sq" | "en" = "sq"): SubmissionFieldRow[] {
  if (row.field_values && row.field_values.length > 0) {
    return row.field_values.map((field) => {
      const translated = field.translations?.[locale] as Record<string, unknown> | undefined;
      let display = field.display_value;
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
        attachments:
          row.attachments
            ?.filter((attachment) => attachment.field_key === field.key)
            .map(({ id, name, size_bytes }) => ({ id, name, size_bytes })) ?? [],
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
  const m = useMessages();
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
  if (
    field.field_type === "file_upload" &&
    field.attachments?.length &&
    field.submission_id
  ) {
    return (
      <AttachmentList
        submissionId={field.submission_id}
        attachments={field.attachments}
        downloadAttachment={downloadAttachment}
      />
    );
  }
  if (field.field_type === "repeatable_group" && Array.isArray(field.value)) {
    const children = (field.config?.children as Array<{ field_key?: string; label?: string }> | undefined) ?? [];
    return (
      <RepeatableGroupTable
        caption={field.label}
        children={children}
        rows={field.value as Array<Record<string, unknown>>}
      />
    );
  }
  if (
    field.field_type === "date_range" &&
    field.value &&
    typeof field.value === "object"
  ) {
    const range = field.value as { start?: string; end?: string };
    return <DateRangeValue start={range.start} end={range.end} />;
  }
  if (field.field_type === "consent" && typeof field.value === "boolean") {
    return <>{field.value ? m.detail.consentConfirmed : m.detail.consentNotConfirmed}</>;
  }
  if (
    (field.field_type === "boolean" || field.field_type === "checkbox") &&
    typeof field.value === "boolean"
  ) {
    return <>{field.value ? m.form.choice.yes : m.form.choice.no}</>;
  }
  return <>{field.display_value || String(field.value ?? "") || empty}</>;
}
