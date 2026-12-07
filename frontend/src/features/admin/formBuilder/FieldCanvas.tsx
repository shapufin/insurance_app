import { useState, type ComponentType } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CircleDot,
  Columns2,
  Copy,
  Globe,
  GripVertical,
  Hash,
  List,
  Mail,
  Phone,
  Plus,
  Rows3,
  SlidersHorizontal,
  Square,
  Tag,
  ToggleLeft,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { IconButton } from "../../../components/ui/IconButton";
import { cn } from "../../../lib/cn";
import { useMoney } from "../../../lib/useMoney";
import { sq } from "../../../lib/messages";
import { FIELD_TYPES, OPTION_TYPES, type DraftField, type FieldErrorKind, type FieldType } from "./draft";

const typeIcons: Record<FieldType, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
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

// Static classes so Tailwind keeps every span in the build.
const spanClass: Record<number, string> = {
  1: "sm:col-span-1",
  2: "sm:col-span-2",
  3: "sm:col-span-3",
  4: "sm:col-span-4",
  5: "sm:col-span-5",
  6: "sm:col-span-6",
  7: "sm:col-span-7",
  8: "sm:col-span-8",
  9: "sm:col-span-9",
  10: "sm:col-span-10",
  11: "sm:col-span-11",
  12: "sm:col-span-12",
};

type Props = {
  formTitle?: string;
  fields: DraftField[];
  selectedUid: string | null;
  errors: Record<string, FieldErrorKind>;
  readOnly?: boolean;
  onSelect: (uid: string) => void;
  onConfigure?: (uid: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDuplicate: (uid: string) => void;
  onRemove: (uid: string) => void;
  onInsertAt: (index: number, type: FieldType) => void;
  onJoinWithNext?: (uid: string) => void;
  onSplitRow?: (uid: string) => void;
  onAddFirst: () => void;
};

type RowGroup = {
  key: string;
  start: number;
  end: number;
  items: { field: DraftField; index: number }[];
};

// Contiguous fields sharing a non-empty row_key render inside one bordered row.
function groupRows(fields: DraftField[]): RowGroup[] {
  const groups: RowGroup[] = [];
  fields.forEach((field, index) => {
    const key = field.row_key.trim();
    const last = groups[groups.length - 1];
    if (key && last && last.key === key) {
      last.items.push({ field, index });
      last.end = index;
    } else {
      groups.push({ key, start: index, end: index, items: [{ field, index }] });
    }
  });
  return groups;
}

function detailSummary(field: DraftField, money: (amount: string) => string): string {
  const parts: string[] = [sq.admin.form.typeNames[field.field_type]];
  if (OPTION_TYPES.includes(field.field_type)) {
    parts.push(sq.admin.form.optionsCount(field.options.length));
    const priced = field.options.filter((o) => o.price_delta || o.price_multiplier).length;
    if (priced > 0) parts.push(sq.admin.form.withPriceCount(priced));
  } else if (field.field_type === "checkbox" && field.price_delta) {
    parts.push(`+${money(field.price_delta)}`);
  }
  return parts.join(" · ");
}

// Centre pane. Compact summary rows powered by @dnd-kit/sortable (animated pointer/touch drag,
// keyboard sorting, and auto-scroll) alongside Move Up/Down buttons and insert-between pickers.
// Fields sharing a row_key are grouped into one 12-column row with its own split affordance.
export function FieldCanvas({
  formTitle,
  fields,
  selectedUid,
  errors,
  readOnly = false,
  onSelect,
  onConfigure,
  onMove,
  onReorder,
  onDuplicate,
  onRemove,
  onInsertAt,
  onJoinWithNext,
  onSplitRow,
  onAddFirst,
}: Props) {
  const [openInsertIdx, setOpenInsertIdx] = useState<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIndex = fields.findIndex((f) => f.uid === active.id);
    const toIndex = fields.findIndex((f) => f.uid === over.id);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      onReorder(fromIndex, toIndex);
    }
  };

  if (fields.length === 0) {
    return (
      <section
        aria-labelledby="canvas-title"
        className="flex min-h-64 flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface p-8 text-center shadow-(--elev-card)"
      >
        <h2 id="canvas-title" tabIndex={-1} className="sr-only">
          {sq.admin.form.canvasTitle}
        </h2>
        <div className="flex size-11 items-center justify-center rounded-lg border border-border bg-surface-subtle text-text-secondary">
          <Plus aria-hidden={true} className="size-5" />
        </div>
        <p className="font-display text-lg font-semibold text-text-primary">{sq.admin.form.canvasEmpty}</p>
        <p className="max-w-sm text-sm text-text-secondary">{sq.admin.form.canvasEmptyHint}</p>
        {!readOnly ? (
          <Button onClick={onAddFirst} className="mt-2">
            {sq.admin.form.paletteTitle}
          </Button>
        ) : null}
      </section>
    );
  }

  const displayTitle = formTitle?.trim() || sq.admin.form.canvasUntitled;
  const groups = groupRows(fields);

  const fieldLabelFor = (id: string | number) => {
    const f = fields.find((item) => item.uid === String(id));
    return f ? f.label.trim() || sq.admin.form.label : sq.admin.form.label;
  };

  const announcements = {
    onDragStart: ({ active }: { active: { id: string | number } }) =>
      `Fusha "${fieldLabelFor(active.id)}" u kap për renditje.`,
    onDragOver: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over
        ? `Fusha "${fieldLabelFor(active.id)}" mbi "${fieldLabelFor(over.id)}".`
        : `Fusha "${fieldLabelFor(active.id)}" u zhvendos.`,
    onDragEnd: ({ active, over }: { active: { id: string | number }; over: { id: string | number } | null }) =>
      over
        ? `Fusha "${fieldLabelFor(active.id)}" u vendos te "${fieldLabelFor(over.id)}".`
        : `Renditja për "${fieldLabelFor(active.id)}" përfundoi.`,
    onDragCancel: ({ active }: { active: { id: string | number } }) =>
      `Renditja për "${fieldLabelFor(active.id)}" u anulua.`,
  };

  return (
    <section
      aria-labelledby="canvas-title"
      className="flex min-w-0 flex-1 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-(--elev-card) sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
            {sq.admin.form.canvasTitle}
          </span>
          <h2 id="canvas-title" tabIndex={-1} className="font-display text-xl font-semibold text-text-primary break-words focus:outline-none">
            {displayTitle}
          </h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-text-muted">
          {fields.length}
        </span>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <SortableContext items={fields.map((f) => f.uid)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2">
            {!readOnly ? (
              <li className="flex flex-col gap-2">
                <InsertBetween
                  insertIndex={0}
                  openInsertIdx={openInsertIdx}
                  setOpenInsertIdx={setOpenInsertIdx}
                  onInsertAt={onInsertAt}
                />
              </li>
            ) : null}
            {groups.map((group) => {
              const anchor = group.items[0];
              return (
                <li key={anchor.field.uid} className="flex flex-col gap-2">
                  {group.key ? (
                    <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle/40 p-2 sm:p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-text-secondary">
                          <Rows3 aria-hidden={true} className="size-3.5" />
                          {sq.admin.form.rowLabel}
                          <span className="font-mono normal-case tabular-nums text-text-muted">
                            {group.items.reduce((sum, item) => sum + item.field.col_span, 0)}/12
                          </span>
                        </span>
                        {!readOnly && onSplitRow ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-auto! px-2 py-1 text-xs"
                            onClick={() => onSplitRow(anchor.field.uid)}
                          >
                            {sq.admin.form.splitRow}
                          </Button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        {group.items.map(({ field, index }) => (
                          <SortableFieldRow
                            key={field.uid}
                            field={field}
                            index={index}
                            total={fields.length}
                            selected={field.uid === selectedUid}
                            error={errors[field.uid]}
                            readOnly={readOnly}
                            openInsertIdx={openInsertIdx}
                            setOpenInsertIdx={setOpenInsertIdx}
                            onSelect={onSelect}
                            onConfigure={onConfigure}
                            onMove={onMove}
                            onDuplicate={onDuplicate}
                            onRemove={onRemove}
                            onInsertAt={onInsertAt}
                            onJoinWithNext={onJoinWithNext}
                            onSplitRow={onSplitRow}
                            canJoinNext={index < fields.length - 1}
                            inRow
                            spanClassName={spanClass[field.col_span] ?? spanClass[12]}
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <SortableFieldRow
                      field={anchor.field}
                      index={anchor.index}
                      total={fields.length}
                      selected={anchor.field.uid === selectedUid}
                      error={errors[anchor.field.uid]}
                      readOnly={readOnly}
                      openInsertIdx={openInsertIdx}
                      setOpenInsertIdx={setOpenInsertIdx}
                      onSelect={onSelect}
                      onConfigure={onConfigure}
                      onMove={onMove}
                      onDuplicate={onDuplicate}
                      onRemove={onRemove}
                      onInsertAt={onInsertAt}
                      onJoinWithNext={onJoinWithNext}
                      onSplitRow={onSplitRow}
                      canJoinNext={anchor.index < fields.length - 1}
                    />
                  )}
                  {!readOnly ? (
                    <InsertBetween
                      insertIndex={group.end + 1}
                      openInsertIdx={openInsertIdx}
                      setOpenInsertIdx={setOpenInsertIdx}
                      onInsertAt={onInsertAt}
                      subtle={group.end < fields.length - 1}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function SortableFieldRow({
  field,
  index,
  total,
  selected,
  error,
  readOnly,
  openInsertIdx,
  setOpenInsertIdx,
  onSelect,
  onConfigure,
  onMove,
  onDuplicate,
  onRemove,
  onInsertAt,
  onJoinWithNext,
  onSplitRow,
  canJoinNext,
  inRow = false,
  spanClassName,
}: {
  field: DraftField;
  index: number;
  total: number;
  selected: boolean;
  error: FieldErrorKind | undefined;
  readOnly: boolean;
  openInsertIdx: number | null;
  setOpenInsertIdx: (idx: number | null) => void;
  onSelect: (uid: string) => void;
  onConfigure?: (uid: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onDuplicate: (uid: string) => void;
  onRemove: (uid: string) => void;
  onInsertAt: (index: number, type: FieldType) => void;
  onJoinWithNext?: (uid: string) => void;
  onSplitRow?: (uid: string) => void;
  canJoinNext: boolean;
  inRow?: boolean;
  spanClassName?: string;
}) {
  const money = useMoney();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: field.uid,
    disabled: readOnly || total < 2,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const Icon = typeIcons[field.field_type];
  const insertIndex = index + 1;
  const isMiddle = index < total - 1;

  return (
    <div ref={setNodeRef} style={style} className={cn("flex flex-col gap-2", spanClassName)}>
      <div
        data-canvas-card={field.uid}
        className={cn(
          "flex h-full flex-col gap-2 rounded-lg border p-3 transition-[border-color,box-shadow,background-color] duration-fast ease-standard motion-reduce:transition-none sm:px-4 sm:py-3.5",
          isDragging
            ? "relative z-10 border-action-primary bg-surface opacity-85 shadow-(--elev-pop)"
            : selected
              ? "border-action-primary bg-action-primary-tint shadow-(--elev-card)"
              : field.is_active
                ? "border-border bg-surface hover:border-border-hover"
                : "border-dashed border-border-strong bg-surface hover:border-border-hover",
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            aria-label={sq.admin.form.dragHandle}
            disabled={readOnly || total < 2}
            {...attributes}
            {...listeners}
            className="inline-flex size-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-text-muted hover:bg-surface-subtle hover:text-text-primary active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GripVertical aria-hidden={true} className="size-4" />
          </button>

          <button
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(field.uid)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 text-start transition-colors duration-fast ease-standard hover:bg-surface-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-text-secondary">
              <Icon aria-hidden={true} className="size-4" />
            </span>

            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    "font-mono text-xs tabular-nums",
                    selected ? "text-text-secondary" : "text-text-muted",
                  )}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm font-semibold text-text-primary break-words sm:text-base">
                  {field.label.trim() === "" ? sq.admin.form.label : field.label}
                </span>
                {field.required ? (
                  <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 text-xs font-medium text-text-secondary">
                    {sq.common.required}
                  </span>
                ) : null}
                {field.is_active ? null : (
                  <span className="rounded-sm border border-border-strong px-1.5 py-0.5 text-xs font-medium text-text-secondary">
                    {sq.admin.form.inactive}
                  </span>
                )}
              </span>
              <span className="truncate text-xs text-text-secondary">
                {detailSummary(field, money)}
              </span>
              {error ? (
                <span className="text-xs font-medium text-feedback-error">{errorText(error)}</span>
              ) : null}
            </span>
          </button>
        </div>

        <div className="mt-auto flex shrink-0 flex-wrap items-center justify-end gap-0.5 border-t border-border pt-2">
          <IconButton
            label={sq.admin.form.moveUp}
            disabled={readOnly || index === 0}
            onClick={() => onMove(field.uid, -1)}
            icon={<ArrowUp aria-hidden={true} className="size-4" />}
          />
          <IconButton
            label={sq.admin.form.moveDown}
            disabled={readOnly || index === total - 1}
            onClick={() => onMove(field.uid, 1)}
            icon={<ArrowDown aria-hidden={true} className="size-4" />}
          />
          {inRow && onSplitRow ? (
            <IconButton
              label={sq.admin.form.splitRow}
              disabled={readOnly}
              onClick={() => onSplitRow(field.uid)}
              icon={<Rows3 aria-hidden={true} className="size-4" />}
            />
          ) : null}
          {!inRow && canJoinNext && onJoinWithNext ? (
            <IconButton
              label={sq.admin.form.joinRow}
              disabled={readOnly}
              onClick={() => onJoinWithNext(field.uid)}
              icon={<Columns2 aria-hidden={true} className="size-4" />}
            />
          ) : null}
          <IconButton
            label={sq.admin.form.duplicate}
            disabled={readOnly}
            onClick={() => onDuplicate(field.uid)}
            icon={<Copy aria-hidden={true} className="size-4" />}
          />
          {onConfigure ? (
            <IconButton
              label={sq.admin.form.configure}
              className="xl:hidden"
              onClick={() => onConfigure(field.uid)}
              icon={<SlidersHorizontal aria-hidden={true} className="size-4" />}
            />
          ) : null}
          <IconButton
            label={sq.admin.form.remove}
            disabled={readOnly}
            onClick={() => onRemove(field.uid)}
            icon={<Trash2 aria-hidden={true} className="size-4" />}
            destructive
          />
        </div>
      </div>

      {!readOnly && !inRow ? (
        <InsertBetween
          insertIndex={insertIndex}
          openInsertIdx={openInsertIdx}
          setOpenInsertIdx={setOpenInsertIdx}
          onInsertAt={onInsertAt}
          subtle={isMiddle}
        />
      ) : null}
    </div>
  );
}

function InsertBetween({
  insertIndex,
  openInsertIdx,
  setOpenInsertIdx,
  onInsertAt,
  subtle = false,
}: {
  insertIndex: number;
  openInsertIdx: number | null;
  setOpenInsertIdx: (idx: number | null) => void;
  onInsertAt: (index: number, type: FieldType) => void;
  subtle?: boolean;
}) {
  const pickerOpen = openInsertIdx === insertIndex;
  return (
    <div
      className="flex flex-col gap-2 px-1"
      onKeyDown={(event) => {
        if (event.key === "Escape" && pickerOpen) {
          event.stopPropagation();
          setOpenInsertIdx(null);
          requestAnimationFrame(() =>
            document.getElementById(`insert-trigger-${insertIndex}`)?.focus(),
          );
        }
      }}
    >
      <div className="flex items-center gap-2">
        <span className={cn("h-px flex-1", subtle && !pickerOpen ? "bg-border/60" : "bg-border")} aria-hidden="true" />
        <Button
          id={`insert-trigger-${insertIndex}`}
          variant="ghost"
          size="sm"
          aria-expanded={pickerOpen}
          onClick={() => setOpenInsertIdx(pickerOpen ? null : insertIndex)}
          className="h-auto! px-2.5 py-1 text-xs text-text-secondary"
        >
          {pickerOpen ? (
            <X aria-hidden="true" className="size-3.5" />
          ) : (
            <Plus aria-hidden="true" className="size-3.5" />
          )}
          {pickerOpen ? sq.admin.form.insertCancel : sq.admin.form.insertHere}
        </Button>
        <span className={cn("h-px flex-1", subtle && !pickerOpen ? "bg-border/60" : "bg-border")} aria-hidden="true" />
      </div>
      {pickerOpen ? (
        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-surface-subtle p-2 sm:grid-cols-4">
          {FIELD_TYPES.map((type) => (
            <Button
              key={type}
              variant="secondary"
              size="sm"
              onClick={() => {
                setOpenInsertIdx(null);
                onInsertAt(insertIndex, type);
              }}
              className="h-auto! justify-start! px-2 py-1.5 text-start text-xs"
            >
              {sq.admin.form.typeNames[type]}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function errorText(kind: FieldErrorKind): string {
  if (kind === "label") return sq.admin.form.labelRequired;
  if (kind === "money") return sq.admin.form.priceInvalid;
  if (kind === "multiplier") return sq.admin.form.optionMultiplierInvalid;
  if (kind === "duplicate_key") return sq.admin.form.duplicateKeyError;
  if (kind === "layout") return sq.admin.form.layoutInvalid;
  return sq.admin.form.optionsEmpty;
}
