import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "../../lib/cn";
import { useMessages } from "../../lib/locale";

type TableProps = HTMLAttributes<HTMLTableElement> & {
  children: ReactNode;
};

// Shared table chrome: bordered card, horizontal scroll, header on --surface-inset,
// row hover on --surface-subtle, numeric cells right-aligned mono. Callers keep their own min-w.
// The wrapper is a keyboard-focusable named region so the scroll area is reachable without a pointer.
export function Table({ className, children, ...rest }: TableProps) {
  const m = useMessages();
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={m.table.scrollRegion}
      className="overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-focus-ring"
    >
      <table className={cn("w-full border-collapse text-start", className)} {...rest}>
        {children}
      </table>
    </div>
  );
}

// THead renders its own <tr>: header cells never get the body row hover, and no
// call site needs a hover override. Pass <Th> children directly.
export function THead({ className, children, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead {...rest}>
      <tr className={cn("border-b border-border", className)}>{children}</tr>
    </thead>
  );
}

export function TBody({ className, children, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={cn("divide-y divide-border", className)} {...rest}>
      {children}
    </tbody>
  );
}

export function Tr({ className, children, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "transition-colors duration-fast ease-standard hover:bg-surface-subtle motion-reduce:transition-none",
        className,
      )}
      {...rest}
    >
      {children}
    </tr>
  );
}

type CellAlign = { numeric?: boolean };

export function Th({ numeric, className, children, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & CellAlign) {
  return (
    <th
      scope="col"
      className={cn(
        "bg-transparent px-5 py-3 text-xs font-bold text-text-secondary",
        numeric ? "text-end" : "text-start",
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export function Td({ numeric, className, children, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & CellAlign) {
  return (
    <td
      className={cn(
        "px-5 py-table-cell-y text-xs text-text-primary",
        numeric && "text-end font-mono tabular-nums",
        className,
      )}
      {...rest}
    >
      {children}
    </td>
  );
}
