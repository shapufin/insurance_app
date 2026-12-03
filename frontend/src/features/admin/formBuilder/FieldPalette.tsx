import { CalendarDays, CircleDot, Hash, List, Square, Tag, ToggleLeft, Type } from "lucide-react";
import type { ComponentType } from "react";
import { Button } from "../../../components/ui/Button";
import { sq } from "../../../lib/messages";
import { FIELD_TYPES, type FieldType } from "./draft";

const icons: Record<FieldType, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  text: Type,
  number: Hash,
  date: CalendarDays,
  boolean: ToggleLeft,
  checkbox: Square,
  select: List,
  radio: CircleDot,
  price_tier: Tag,
};

const groups: { title: string; types: FieldType[] }[] = [
  { title: sq.admin.form.groups.basic, types: ["text", "number", "date"] },
  { title: sq.admin.form.groups.choice, types: ["boolean", "checkbox", "select", "radio"] },
  { title: sq.admin.form.groups.price, types: ["price_tier"] },
];

type Props = { onAdd: (type: FieldType) => void };

// Left pane. Every entry is a button, so add is reachable by keyboard without a mouse.
export function FieldPalette({ onAdd }: Props) {
  return (
    <section aria-labelledby="palette-title" className="flex flex-col gap-5 rounded-lg bg-surface p-4">
      <h2 id="palette-title" className="text-base font-semibold text-text-primary">
        {sq.admin.form.paletteTitle}
      </h2>
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-text-secondary">{group.title}</h3>
          <ul className="flex flex-col gap-1">
            {group.types
              .filter((type) => FIELD_TYPES.includes(type))
              .map((type) => {
                const Icon = icons[type];
                return (
                  <li key={type}>
                    <Button
                      variant="ghost"
                      size="sm"
                      align="start"
                      onClick={() => onAdd(type)}
                      className="h-auto! w-full items-start px-2 py-2"
                    >
                      <Icon aria-hidden={true} className="mt-0.5 size-4 shrink-0 text-text-secondary" />
                      <span className="flex min-w-0 flex-col text-start">
                        <span className="text-sm font-medium text-text-primary">
                          {sq.admin.form.typeNames[type]}
                        </span>
                        <span className="text-xs font-normal text-text-secondary">
                          {sq.admin.form.typeHints[type]}
                        </span>
                      </span>
                    </Button>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </section>
  );
}
