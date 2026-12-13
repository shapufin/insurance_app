import { useMessages } from "../../../lib/locale";

export type RepeatableChild = { field_key?: string; label?: string };

// Rows share one schema, so the columns come from the field's children definition,
// never from the first row's keys: an empty child would otherwise disappear.
export function RepeatableGroupTable({
  caption,
  children,
  rows,
}: {
  caption: string;
  children: RepeatableChild[];
  rows: Array<Record<string, unknown>>;
}) {
  const m = useMessages();
  const columns = children.filter((child) => child.field_key);

  if (rows.length === 0) {
    return <span className="text-text-secondary">{m.detail.emptyValue}</span>;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-subtle text-text-secondary">
          <tr>
            <th scope="col" className="w-10 px-3 py-2 font-medium">
              #
            </th>
            {columns.map((child) => (
              <th key={child.field_key} scope="col" className="px-3 py-2 font-medium">
                {child.label ?? child.field_key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr key={index}>
              <td className="px-3 py-2 font-mono tabular-nums text-text-secondary">{index + 1}</td>
              {columns.map((child) => (
                <td key={child.field_key} className="px-3 py-2 text-text-primary">
                  {String(row[child.field_key ?? ""] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
