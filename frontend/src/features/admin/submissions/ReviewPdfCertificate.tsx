import type { components } from "../../../types/api";
import { useLocale, useMessages } from "../../../lib/locale";
import { quotePdfUrl } from "../../submissions/quotePdf";

type SubmissionOut = components["schemas"]["SubmissionOut"];

/** The server PDF is authoritative for stored answers, consent evidence, and the saved total. */
export function ReviewPdfCertificate({ row }: { row: SubmissionOut }) {
  const m = useMessages();
  const [locale] = useLocale();
  return (
    <iframe
      title={`${m.admin.submissions.detail.tabPdf} - ${row.reference_code}`}
      src={quotePdfUrl(row.id, locale, true)}
      className="min-h-[72vh] w-full rounded-lg border border-border bg-white"
    />
  );
}
