import { useMessages } from "../../../lib/locale";
import { useMoney } from "../../../lib/useMoney";

export function PriceBreakdownList({ lines }: { lines: Array<Record<string, string>> }) {
  const m = useMessages();
  const money = useMoney();
  const { kinds, included } = m.admin.submissions.detail;

  if (lines.length === 0) return null;

  return (
    <ul className="flex flex-col divide-y divide-border">
      {lines.map((line, index) => {
        const kind = line.kind ?? "";
        return (
          <li
            key={index}
            className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0"
          >
            <span className="min-w-0 break-words text-text-primary">
              {kind === "base" ? kinds.option : kinds[kind as keyof typeof kinds] ?? kind}
              {" · "}
              {line.selection === "Included" ? included : line.selection}
            </span>
            <span className="font-mono tabular-nums text-text-primary">{money(line.amount)}</span>
          </li>
        );
      })}
    </ul>
  );
}
