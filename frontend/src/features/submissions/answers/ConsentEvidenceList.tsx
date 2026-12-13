import type { components } from "../../../types/api";
import { useMessages } from "../../../lib/locale";
import { useDateTime } from "../../../lib/useDateTime";

type ConsentEvidence = components["schemas"]["ConsentEvidenceOut"];

export function ConsentEvidenceList({ evidence }: { evidence: ConsentEvidence[] }) {
  const m = useMessages();
  const formatDate = useDateTime();

  return (
    <ul className="flex flex-col gap-4">
      {evidence.map((item, index) => (
        <li key={`${item.field_key}-${index}`} className="flex flex-col gap-1">
          <p className="text-sm font-medium text-text-primary">{item.accepted_text}</p>
          <p className="text-xs text-text-secondary">
            {m.detail.consentAccepted} · {item.locale.toUpperCase()} ·{" "}
            {m.admin.form.version(item.schema_version)} · {formatDate(item.accepted_at)}
          </p>
        </li>
      ))}
    </ul>
  );
}
