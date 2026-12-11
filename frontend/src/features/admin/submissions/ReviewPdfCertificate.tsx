import type { components } from "../../../types/api";
import { useMessages } from "../../../lib/locale";

type SubmissionOut = components["schemas"]["SubmissionOut"];

/** The server PDF is authoritative for stored answers, consent evidence, and the saved total. */
export function ReviewPdfCertificate({ row }: { row: SubmissionOut }) {
  const m = useMessages();
  return (
    <iframe
      title={`${m.admin.submissions.detail.tabPdf} - ${row.reference_code}`}
      src={`/api/submissions/${row.id}/quote.pdf?inline=1`}
      className="min-h-[72vh] w-full rounded-lg border border-border bg-white"
    />
  );
}
