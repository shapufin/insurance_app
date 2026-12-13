import { ArrowRight } from "lucide-react";
import { useMessages } from "../../../lib/locale";

export function DateRangeValue({ start, end }: { start?: string; end?: string }) {
  const m = useMessages();

  return (
    <span className="inline-flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
      <span>{start || "-"}</span>
      <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-text-secondary" />
      <span className="sr-only">{m.detail.rangeTo}</span>
      <span>{end || "-"}</span>
    </span>
  );
}
