import { CircleCheck, CircleHelp, CircleX, Clock } from "lucide-react";
import { StatusChip } from "../../components/ui/StatusChip";
import { sq } from "../../lib/messages";

const appearance = {
  pending: { tone: "warning", icon: Clock },
  approved: { tone: "success", icon: CircleCheck },
  rejected: { tone: "error", icon: CircleX },
} as const;

export function SubmissionStatus({ status }: { status: string }) {
  if (status === "pending" || status === "approved" || status === "rejected") {
    return (
      <StatusChip {...appearance[status]}>
        <span className="text-text-primary">{sq.status[status]}</span>
      </StatusChip>
    );
  }

  return <StatusChip tone="neutral" icon={CircleHelp}>{status}</StatusChip>;
}
