import { useState, type ComponentType } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Globe,
  Hash,
  List,
  Mail,
  Phone,
  Plus,
  Square,
  Tag,
  ToggleLeft,
  Type,
  User,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { sq } from "../../../lib/messages";
import { FIELD_TYPES, type FieldPresetId, type FieldType } from "./draft";

const icons: Record<FieldType, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  text: Type,
  email: Mail,
  phone: Phone,
  country: Globe,
  number: Hash,
  date: CalendarDays,
  boolean: ToggleLeft,
  checkbox: Square,
  select: List,
  radio: CircleDot,
  price_tier: Tag,
};

const presetIcons: Record<FieldPresetId, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  emri: User,
  mbiemri: User,
  email: Mail,
  phone: Phone,
  country: Globe,
};

const PRESETS: FieldPresetId[] = ["emri", "mbiemri", "email", "phone", "country"];
const COMMON_TYPES: FieldType[] = ["text", "select", "boolean", "number"];
const OTHER_TYPES: FieldType[] = ["date", "checkbox", "radio", "price_tier", "email", "phone", "country"];

type Props = {
  onAdd: (type: FieldType) => void;
  onAddPreset: (preset: FieldPresetId) => void;
  readOnly?: boolean;
};

// Left pane. Standard profile-linked presets + common-first field types.
export function FieldPalette({ onAdd, onAddPreset, readOnly = false }: Props) {
  const [showAll, setShowAll] = useState(false);

  const renderTypeButton = (type: FieldType) => {
    if (!FIELD_TYPES.includes(type)) return null;
    const Icon = icons[type];
    return (
      <li key={type}>
        <Button
          variant="ghost"
          size="sm"
          align="start"
          disabled={readOnly}
          onClick={() => onAdd(type)}
          className="group h-auto! w-full items-start justify-between! gap-2 rounded-md border border-transparent px-2.5 py-2 hover:border-border hover:bg-surface-subtle"
        >
          <span className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-text-secondary group-hover:bg-surface group-hover:text-action-primary">
              <Icon aria-hidden={true} className="size-4" />
            </span>
            <span className="flex min-w-0 flex-col text-start">
              <span className="text-sm font-medium text-text-primary">
                {sq.admin.form.typeNames[type]}
              </span>
              <span className="text-xs font-normal text-text-secondary">
                {sq.admin.form.typeHints[type]}
              </span>
            </span>
          </span>
          <Plus aria-hidden={true} className="mt-1 size-4 shrink-0 text-text-muted opacity-0 transition-opacity duration-fast ease-standard group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
        </Button>
      </li>
    );
  };

  return (
    <section aria-labelledby="palette-title" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-(--elev-card)">
      <h2 id="palette-title" tabIndex={-1} className="text-base font-semibold text-text-primary focus:outline-none">
        {sq.admin.form.paletteTitle}
      </h2>

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-text-secondary">
          {sq.admin.form.palettePresetsTitle}
        </h3>
        <ul className="flex flex-col gap-1">
          {PRESETS.map((preset) => {
            const Icon = presetIcons[preset];
            return (
              <li key={preset}>
                <Button
                  variant="ghost"
                  size="sm"
                  align="start"
                  disabled={readOnly}
                  onClick={() => onAddPreset(preset)}
                  className="group h-auto! w-full items-start justify-between! gap-2 rounded-md border border-transparent px-2.5 py-2 hover:border-border hover:bg-surface-subtle"
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-text-secondary group-hover:bg-surface group-hover:text-action-primary">
                      <Icon aria-hidden={true} className="size-4" />
                    </span>
                    <span className="flex min-w-0 flex-col text-start">
                      <span className="text-sm font-medium text-text-primary">
                        {sq.admin.form.presets[preset].label}
                      </span>
                      <span className="text-xs font-normal text-text-secondary">
                        {sq.admin.form.presets[preset].hint}
                      </span>
                    </span>
                  </span>
                  <Plus aria-hidden={true} className="mt-1 size-4 shrink-0 text-text-muted opacity-0 transition-opacity duration-fast ease-standard group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                </Button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <h3 className="text-xs font-medium uppercase tracking-wide text-text-secondary">
          {sq.admin.form.paletteCommonTitle}
        </h3>
        <ul className="flex flex-col gap-1">
          {COMMON_TYPES.map(renderTypeButton)}
        </ul>
      </div>

      <div className="border-t border-border pt-3">
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showAll}
          onClick={() => setShowAll((prev) => !prev)}
          className="h-auto! w-full justify-between! px-2 py-1.5 text-xs font-medium text-text-secondary"
        >
          <span>{showAll ? sq.admin.form.paletteShowLess : sq.admin.form.paletteShowAll}</span>
          {showAll ? (
            <ChevronUp aria-hidden={true} className="size-4 shrink-0" />
          ) : (
            <ChevronDown aria-hidden={true} className="size-4 shrink-0" />
          )}
        </Button>
        {showAll ? (
          <ul className="mt-2 flex flex-col gap-1">
            {OTHER_TYPES.map(renderTypeButton)}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
