import {
  SubmissionFieldValue,
  type SubmissionFieldRow,
} from "../SubmissionFieldValue";

// One bordered surface, rows separated by hairlines: the mockup's answer table.
export function AnswerList({
  rows,
  emptyText,
  signatureAlt,
  downloadAttachment,
}: {
  rows: SubmissionFieldRow[];
  emptyText: string;
  signatureAlt: string;
  downloadAttachment?: (name: string) => string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-text-secondary">{emptyText}</p>;
  }

  return (
    <dl className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {rows.map((field, index) => (
        <div
          key={`${field.key}-${index}`}
          className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-3 sm:gap-4"
        >
          <dt className="min-w-0 break-words text-xs font-medium text-text-secondary">
            {field.label}
          </dt>
          <dd className="min-w-0 break-words text-sm text-text-primary sm:col-span-2">
            <SubmissionFieldValue
              field={field}
              empty={emptyText}
              signatureAlt={signatureAlt}
              downloadAttachment={downloadAttachment}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}
