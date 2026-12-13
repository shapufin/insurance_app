import { FileCheck2 } from "lucide-react";
import { formatBytes } from "../../../lib/formatBytes";
import { useLocale } from "../../../lib/locale";

export type SubmissionAttachment = {
  id: number;
  name: string;
  size_bytes?: number;
};

export function AttachmentList({
  submissionId,
  attachments,
  downloadAttachment,
}: {
  submissionId: number;
  attachments: SubmissionAttachment[];
  downloadAttachment?: (name: string) => string;
}) {
  const [locale] = useLocale();

  return (
    <ul className="flex flex-col gap-1.5">
      {attachments.map((attachment) => (
        <li key={attachment.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <FileCheck2 aria-hidden="true" className="size-4 shrink-0 text-action-primary" />
          <a
            className="font-medium text-action-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-focus-ring"
            href={`/api/submissions/${submissionId}/attachments/${attachment.id}`}
            aria-label={downloadAttachment?.(attachment.name) ?? attachment.name}
          >
            {attachment.name}
          </a>
          {attachment.size_bytes !== undefined ? (
            <span className="font-mono tabular-nums text-text-secondary">
              · {formatBytes(attachment.size_bytes, locale)}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
