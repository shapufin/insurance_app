import { useMemo, useState, type ComponentType } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { useMessages } from "../../../lib/locale";
import {
  PALETTE_TYPES,
  PRESET_SPECS,
  foldText,
  type FieldPresetId,
  type FieldType,
} from "./draft";
import { FIELD_ICONS } from "./fieldIcons";
import { typeHint, typeLabel } from "./fieldCopy";

// Profile presets first: they also pin a key the portal can prefill from the signed-in user.
const PRESET_ORDER: FieldPresetId[] = ["emri", "mbiemri", "phone", "country", "email"];

type Props = {
  presetsInUse: FieldPresetId[];
  readOnly?: boolean;
  onAppendType: (type: FieldType) => void;
  onAppendPreset: (preset: FieldPresetId) => void;
  onAppendStandardGroup: () => void;
};

type PaletteButtonProps = {
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  disabled: boolean;
  onSelect: () => void;
};

function PaletteButton({ label, hint, icon: Icon, disabled, onSelect }: PaletteButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className="group flex w-full items-start gap-2.5 rounded-md border border-transparent px-2 py-1.5 text-start transition-colors duration-fast ease-standard hover:border-border hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-transparent disabled:hover:bg-transparent motion-reduce:transition-none"
    >
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-secondary group-hover:text-text-primary">
        <Icon aria-hidden={true} className="size-3.5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-text-primary">{label}</span>
        <span className="line-clamp-2 max-w-32 text-xs leading-snug text-text-secondary">{hint}</span>
      </span>
      <Plus
        aria-hidden={true}
        className="mt-1.5 size-3.5 shrink-0 text-text-muted opacity-0 transition-opacity duration-fast ease-standard group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      />
    </button>
  );
}

// Left pane. Clicking a block appends it to the end of the canvas; the inspector then holds it.
export function FieldPalette({
  presetsInUse,
  readOnly = false,
  onAppendType,
  onAppendPreset,
  onAppendStandardGroup,
}: Props) {
  const m = useMessages();
  const [search, setSearch] = useState("");
  const query = foldText(search.trim());
  const matches = (text: string) => query === "" || foldText(text).includes(query);

  const presets = useMemo(
    () =>
      PRESET_ORDER.filter((preset) => {
        return matches(m.admin.form.presets[preset].label) || matches(m.admin.form.presets[preset].hint);
      }),
    // Language or query changes rebuild the list; PRESET_ORDER is static.
    [m, query],
  );

  const types = useMemo(
    () => PALETTE_TYPES.filter((type) => matches(typeLabel(m, type)) || matches(typeHint(m, type))),
    [m, query],
  );

  return (
    <aside
      aria-labelledby="palette-title"
      className="flex max-h-[calc(100dvh-9rem)] min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface p-3"
    >
      <div className="flex flex-col gap-1">
        <h2 id="palette-title" className="text-sm font-semibold text-text-primary">
          {m.admin.form.paletteTitle}
        </h2>
      </div>

      <label className="relative block">
        <span className="sr-only">{m.admin.form.addSearchLabel}</span>
        <Search
          aria-hidden={true}
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-text-muted"
        />
        <input
          type="search"
          value={search}
          disabled={readOnly}
          placeholder={m.admin.form.addSearchPlaceholder}
          onChange={(event) => setSearch(event.target.value)}
          className="h-control w-full rounded-md border border-border-strong bg-surface ps-8 pe-2 text-sm text-text-primary placeholder:text-text-muted hover:border-border-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring-halo disabled:cursor-not-allowed disabled:opacity-50"
        />
      </label>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="palette-title"
        className="min-h-0 flex-1 overflow-y-auto pe-1 focus-visible:outline-2 focus-visible:outline-focus-ring"
      >
        <div className="flex flex-col gap-4">
          {presets.length > 0 ? (
            <section aria-labelledby="palette-presets-title" className="flex flex-col gap-1.5">
              <h3
                id="palette-presets-title"
                className="px-1 text-xs font-medium uppercase tracking-wide text-text-secondary"
              >
                {m.admin.form.palettePresetsTitle}
              </h3>
              <Button
                variant="secondary"
                size="sm"
                disabled={readOnly || presetsInUse.length > 0}
                onClick={onAppendStandardGroup}
                className="h-auto! w-full justify-center! py-2 text-xs"
              >
                {m.admin.form.addStandardGroup}
              </Button>
              {presets.map((preset) => {
                const inUse = presetsInUse.includes(preset);
                const spec = PRESET_SPECS[preset];
                return (
                  <PaletteButton
                    key={preset}
                    icon={FIELD_ICONS[spec.field_type]}
                    label={m.admin.form.presets[preset].label}
                    hint={inUse ? m.admin.form.presetInUse : m.admin.form.presets[preset].hint}
                    disabled={readOnly || inUse}
                    onSelect={() => onAppendPreset(preset)}
                  />
                );
              })}
            </section>
          ) : null}

          {types.length > 0 ? (
            <section aria-labelledby="palette-types-title" className="flex flex-col gap-1.5">
              <h3
                id="palette-types-title"
                className="px-1 text-xs font-medium uppercase tracking-wide text-text-secondary"
              >
                {m.admin.form.paletteCommonTitle}
              </h3>
              {types.map((type) => (
                <PaletteButton
                  key={type}
                  icon={FIELD_ICONS[type]}
                  label={typeLabel(m, type)}
                  hint={typeHint(m, type)}
                  disabled={readOnly}
                  onSelect={() => onAppendType(type)}
                />
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
