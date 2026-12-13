import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Copy,
  GripVertical,
  MoreHorizontal,
  Plus,
  Rows3,
  Trash2,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Menu, type MenuItem } from "../../../components/ui/Menu";
import { cn } from "../../../lib/cn";
import { useMoney } from "../../../lib/useMoney";
import { useMessages } from "../../../lib/locale";
import type { AdminMessages } from "../../../lib/messages.en";
import {
  OPTION_TYPES,
  rowGroups,
  rowOrdinal,
  rowUsedSpan,
  type DraftField,
  type FieldErrorKind,
} from "./draft";
import { FIELD_ICONS } from "./fieldIcons";
import { typeLabel } from "./fieldCopy";
import { targetLabel, type AddTarget } from "./AddFieldDialog";

type DropData = { type: "gap"; index: number; beforeUid: string | null } | { type: "slot"; rowKey: string };

// A row is dragged by its header handle; its id must not collide with a field uid.
const ROW_DRAG = "row:";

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
  formTitle: string;
  baseFee: string;
  fields: DraftField[];
  selectedUid: string | null;
  errors: Record<string, FieldErrorKind>;
  readOnly?: boolean;
  onSelect: (uid: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onMoveField: (uid: string, beforeUid: string | null) => void;
  onMoveRow: (rowKey: string, beforeUid: string | null) => void;
  onJoinRow: (uid: string, rowKey: string) => void;
  onSplitWholeRow: (rowKey: string) => void;
  onDuplicate: (uid: string) => void;
  onRemove: (uid: string) => void;
  onRequestAdd: (target: AddTarget) => void;
  onJoinWithNext?: (uid: string) => void;
  onSplitRow?: (uid: string) => void;
};

function detailSummary(m: AdminMessages, field: DraftField, money: (amount: string) => string): string {
  const parts: string[] = [typeLabel(m, field.field_type)];
  if (OPTION_TYPES.includes(field.field_type)) {
    parts.push(m.admin.form.optionsCount(field.options.length));
    const priced = field.options.filter((o) => o.price_delta || o.price_multiplier).length;
    if (priced > 0) parts.push(m.admin.form.withPriceCount(priced));
  } else if (field.field_type === "checkbox" && field.price_delta) {
    parts.push(`+${money(field.price_delta)}`);
  }
  if (field.field_type === "date_range" && field.config?.auto_end_field_key) {
    parts.push(m.admin.form.autoEndBadge);
  }
  return parts.join(" · ");
}

// Centre pane. Fields and rows are dragged with @dnd-kit onto two kinds of target: a gap between
// groups (move there, leaving any row) or a row (join it). Move, Join and Split buttons do the same
// without dragging. Fields sharing a row_key are grouped into one 12-column row.
export function FieldCanvas({
  formTitle,
  baseFee,
  fields,
  selectedUid,
  errors,
  readOnly = false,
  onSelect,
  onMove,
  onMoveField,
  onMoveRow,
  onJoinRow,
  onSplitWholeRow,
  onDuplicate,
  onRemove,
  onRequestAdd,
  onJoinWithNext,
  onSplitRow,
}: Props) {
  const m = useMessages();
  const formatMoney = useMoney();
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  // The pointer decides first. A plain field or a row dropped elsewhere snaps to the nearest gap;
  // a row member leaves its row only when the pointer is really on a gap.
  const collisionDetection: CollisionDetection = (args) => {
    const id = String(args.active.id);
    const isRow = id.startsWith(ROW_DRAG);
    const gaps = args.droppableContainers.filter((container) => String(container.id).startsWith("gap:"));
    const targets = isRow ? { ...args, droppableContainers: gaps } : args;
    const hits = pointerWithin(targets);
    if (hits.length > 0) return hits;
    // Keyboard dragging has no pointer.
    if (!args.pointerCoordinates) return closestCenter(targets);
    if (fields.find((f) => f.uid === id)?.row_key) return [];
    return closestCenter({ ...args, droppableContainers: gaps });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const drop = event.over?.data.current as DropData | undefined;
    if (readOnly || !drop) return;
    const id = String(event.active.id);
    if (id.startsWith(ROW_DRAG)) {
      if (drop.type === "gap") onMoveRow(id.slice(ROW_DRAG.length), drop.beforeUid);
    } else if (drop.type === "gap") {
      onMoveField(id, drop.beforeUid);
    } else {
      onJoinRow(id, drop.rowKey);
    }
  };

  if (fields.length === 0) {
    return (
      <section aria-labelledby="canvas-title" className="flex min-h-(--form-canvas-empty-min-height) min-w-0 flex-1 flex-col rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-1 items-center justify-center py-4">
        <EmptyState
          bare
          compact
          titleId="canvas-title"
          icon={Plus}
          title={m.admin.form.canvasEmpty}
          body={m.admin.form.canvasEmptyHint}
          action={
            !readOnly ? (
              <Button onClick={() => onRequestAdd({ kind: "append" })}>{m.admin.form.paletteTitle}</Button>
            ) : null
          }
        />
        </div>
      </section>
    );
  }

  const groups = rowGroups(fields).map((g) => ({
    ...g,
    items: fields.slice(g.start, g.end + 1).map((field, k) => ({ field, index: g.start + k })),
  }));

  const dragLabel = (id: string | number) => {
    const text = String(id);
    if (text.startsWith(ROW_DRAG)) {
      return `${m.admin.form.rowLabel} ${rowOrdinal(fields, text.slice(ROW_DRAG.length))}`;
    }
    return fields.find((item) => item.uid === text)?.label.trim() || m.admin.form.label;
  };
  const dropLabel = (drop: DropData) =>
    targetLabel(
      m,
      fields,
      drop.type === "gap" ? { kind: "insert", index: drop.index } : { kind: "row", rowKey: drop.rowKey },
    );

  const announce = m.admin.form.announce;
  type Dragged = { active: { id: string | number } };
  type Dropped = Dragged & { over: { data: { current?: unknown } } | null };
  const announcements = {
    onDragStart: ({ active }: Dragged) => announce.start(dragLabel(active.id)),
    onDragOver: ({ active, over }: Dropped) =>
      over ? announce.over(dragLabel(active.id), dropLabel(over.data.current as DropData)) : announce.moved(dragLabel(active.id)),
    onDragEnd: ({ active, over }: Dropped) =>
      over
        ? announce.end(dragLabel(active.id), dropLabel(over.data.current as DropData))
        : announce.endNoTarget(dragLabel(active.id)),
    onDragCancel: ({ active }: Dragged) => announce.cancel(dragLabel(active.id)),
  };

  const beforeUid = (index: number) => fields[index]?.uid ?? null;

  return (
    <section
      aria-labelledby="canvas-title"
      className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0">
          <h2 id="canvas-title" tabIndex={-1} className="text-base font-semibold text-text-primary focus:outline-none">
            {formTitle}
          </h2>
          <p className="font-mono text-xs text-text-secondary">
            {m.admin.forms.fieldsCount(fields.length)} · {m.admin.form.baseFee} {formatMoney(baseFee)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!readOnly ? (
            <Button size="sm" onClick={() => onRequestAdd({ kind: "append" })}>
              <Plus aria-hidden={true} className="size-4" />
              {m.admin.form.paletteTitle}
            </Button>
          ) : null}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={({ active }) => setActiveId(String(active.id))}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
      <ol className="flex flex-col gap-1">
            {!readOnly ? (
              <li className="flex flex-col gap-1">
                <InsertBetween insertIndex={0} beforeUid={beforeUid(0)} onRequestAdd={onRequestAdd} />
              </li>
            ) : null}
            {groups.map((group) => {
              const anchor = group.items[0];
              const used = rowUsedSpan(fields, group.key);
              const activeIsMember = group.items.some((item) => item.field.uid === activeId);
              return (
                <li key={anchor.field.uid} className="flex flex-col gap-1">
                  {group.key ? (
                    <RowBox
                      rowKey={group.key}
                      used={used}
                      readOnly={readOnly}
                      joinable={activeId !== null && !activeId.startsWith(ROW_DRAG) && !activeIsMember}
                      onSplit={() => onSplitWholeRow(group.key)}
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        {group.items.map(({ field, index }) => (
                          <FieldRow
                            key={field.uid}
                            field={field}
                            index={index}
                            total={fields.length}
                            selected={field.uid === selectedUid}
                            error={errors[field.uid]}
                            readOnly={readOnly}
                            onSelect={onSelect}
                            onMove={onMove}
                            onDuplicate={onDuplicate}
                            onRemove={onRemove}
                            onSplitRow={onSplitRow}
                            canJoinNext={false}
                            inRow
                            spanClassName={spanClass[field.col_span] ?? spanClass[12]}
                          />
                        ))}
                        {!readOnly && used < 12 ? (
                          <div className={cn("flex flex-col", spanClass[12 - used])}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onRequestAdd({ kind: "row", rowKey: group.key })}
                              className="h-auto! w-full justify-center! border-dashed py-3 text-xs"
                            >
                              <Plus aria-hidden="true" className="size-3.5" />
                              {m.admin.form.addToRow}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </RowBox>
                  ) : (
                    <FieldRow
                      field={anchor.field}
                      index={anchor.index}
                      total={fields.length}
                      selected={anchor.field.uid === selectedUid}
                      error={errors[anchor.field.uid]}
                      readOnly={readOnly}
                      onSelect={onSelect}
                      onMove={onMove}
                      onDuplicate={onDuplicate}
                      onRemove={onRemove}
                      onJoinWithNext={onJoinWithNext}
                      canJoinNext={anchor.index < fields.length - 1 && !fields[anchor.index + 1].row_key}
                    />
                  )}
                  {!readOnly ? (
                    <InsertBetween
                      insertIndex={group.end + 1}
                      beforeUid={beforeUid(group.end + 1)}
                      onRequestAdd={onRequestAdd}
                      subtle={group.end < fields.length - 1}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        {/* A small preview follows the pointer, so the dragged card never hides its target. */}
        <DragOverlay dropAnimation={null}>
          {activeId ? (
            <div className="flex w-fit max-w-64 items-center gap-2 rounded-md border border-action-primary bg-surface px-3 py-2 text-sm font-semibold text-text-primary shadow-(--elev-pop)">
              <GripVertical aria-hidden={true} className="size-4 shrink-0 text-text-muted" />
              <span className="truncate">{dragLabel(activeId)}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </section>
  );
}

function RowBox({
  rowKey,
  used,
  readOnly,
  joinable,
  onSplit,
  children,
}: {
  rowKey: string;
  used: number;
  readOnly: boolean;
  joinable: boolean;
  onSplit: () => void;
  children: ReactNode;
}) {
  const m = useMessages();
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `slot:${rowKey}`,
    data: { type: "slot", rowKey } satisfies DropData,
    disabled: readOnly,
  });
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${ROW_DRAG}${rowKey}`,
    disabled: readOnly,
  });
  const over = isOver && joinable;
  const full = used >= 12;

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        setDropRef(node);
      }}
      data-row-slot={rowKey}
      className={cn(
        "rounded-xl border border-dashed p-2 sm:p-3",
        over && full
          ? "border-feedback-error bg-feedback-error-subtle"
          : over
            ? "border-action-primary bg-action-primary-tint"
            : "border-border-strong bg-surface-subtle/40",
        isDragging && "opacity-50",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-text-secondary">
          {!readOnly ? (
            <button
              type="button"
              aria-label={m.admin.form.dragRow}
              {...attributes}
              {...listeners}
              className="inline-flex size-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-text-muted hover:bg-surface-subtle hover:text-text-primary active:cursor-grabbing active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <GripVertical aria-hidden={true} className="size-4" />
            </button>
          ) : null}
          <Rows3 aria-hidden={true} className="size-3.5" />
          {m.admin.form.rowLabel}
          <span className="font-mono normal-case tabular-nums text-text-muted">{used}/12</span>
          {over && full ? (
            <span className="font-medium normal-case text-feedback-error">{m.admin.form.rowFullShort}</span>
          ) : null}
        </span>
        {!readOnly ? (
          <Button variant="ghost" size="sm" className="h-auto! px-2 py-1 text-xs" onClick={onSplit}>
            {m.admin.form.splitWholeRow}
          </Button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function FieldRow({
  field,
  index,
  total,
  selected,
  error,
  readOnly,
  onSelect,
  onMove,
  onDuplicate,
  onRemove,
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
  onSelect: (uid: string) => void;
  onMove: (uid: string, direction: -1 | 1) => void;
  onDuplicate: (uid: string) => void;
  onRemove: (uid: string) => void;
  onJoinWithNext?: (uid: string) => void;
  onSplitRow?: (uid: string) => void;
  canJoinNext: boolean;
  inRow?: boolean;
  spanClassName?: string;
}) {
  const m = useMessages();
  const money = useMoney();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: field.uid,
    disabled: readOnly || total < 2,
  });
  const Icon = FIELD_ICONS[field.field_type];
  const actions: MenuItem[] = [
    { label: m.admin.form.moveUp, icon: ArrowUp, disabled: index === 0, onSelect: () => onMove(field.uid, -1) },
    {
      label: m.admin.form.moveDown,
      icon: ArrowDown,
      disabled: index === total - 1,
      onSelect: () => onMove(field.uid, 1),
    },
    { label: m.admin.form.duplicate, icon: Copy, onSelect: () => onDuplicate(field.uid) },
    ...(inRow && onSplitRow
      ? [{ label: m.admin.form.splitRow, icon: Rows3, onSelect: () => onSplitRow(field.uid) }]
      : []),
    ...(!inRow && canJoinNext && onJoinWithNext
      ? [{ label: m.admin.form.joinRow, icon: Columns2, onSelect: () => onJoinWithNext(field.uid) }]
      : []),
    { label: m.admin.form.remove, icon: Trash2, destructive: true, onSelect: () => onRemove(field.uid) },
  ];

  return (
    <div ref={setNodeRef} className={cn("group flex min-w-0 flex-col", isDragging && "opacity-50", spanClassName)}>
      <div
        data-canvas-card={field.uid}
        className={cn(
          "relative flex h-full items-center rounded-lg border p-2 transition-[border-color,box-shadow,background-color] duration-fast ease-standard motion-reduce:transition-none",
          selected
            ? "border-action-primary bg-action-primary-tint ring-2 ring-action-primary"
            : field.is_active
              ? "border-border bg-surface hover:border-border-hover"
              : "border-dashed border-border-strong bg-surface hover:border-border-hover",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <button
            type="button"
            aria-label={m.admin.form.dragHandle}
            disabled={readOnly || total < 2}
            {...attributes}
            {...listeners}
            className="inline-flex size-6 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-text-muted hover:bg-surface-subtle hover:text-text-primary active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GripVertical aria-hidden={true} className="size-4" />
          </button>

          <button
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(field.uid)}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 text-start transition-colors duration-fast ease-standard hover:bg-surface-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
          >
            <span className="hidden size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle text-text-secondary sm:flex">
              <Icon aria-hidden={true} className="size-4" />
            </span>

              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-x-2">
                <span
                  className={cn(
                    "font-mono text-xs tabular-nums",
                    selected ? "text-text-secondary" : "text-text-muted",
                  )}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="truncate text-sm font-medium text-text-primary">
                  {field.label.trim() === "" ? m.admin.form.label : field.label}
                </span>
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-text-secondary">
                <span className="min-w-0 truncate">{detailSummary(m, field, money)}</span>
                {field.required ? (
                  <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-medium text-text-secondary">
                    {m.common.required}
                  </span>
                ) : null}
                {field.is_active ? null : (
                  <span className="rounded-sm border border-border-strong px-1.5 py-0.5 font-medium text-text-secondary">
                    {m.admin.form.inactive}
                  </span>
                )}
              </span>
              {error ? (
                <span className="text-xs font-medium text-feedback-error">{errorText(m, error)}</span>
              ) : null}
            </span>
          </button>

          {!readOnly ? (
            <div className="absolute right-1 top-1 z-10">
            <Menu
              items={actions}
              trigger={
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={m.admin.form.fieldActions}
                  title={m.admin.form.fieldActions}
                  className="size-7 bg-surface opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                >
                  <MoreHorizontal aria-hidden={true} className="size-4" />
                </Button>
              }
            />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function InsertBetween({
  insertIndex,
  beforeUid,
  onRequestAdd,
  subtle = false,
}: {
  insertIndex: number;
  beforeUid: string | null;
  onRequestAdd: (target: AddTarget) => void;
  subtle?: boolean;
}) {
  const m = useMessages();
  const { setNodeRef, isOver } = useDroppable({
    id: `gap:${insertIndex}`,
    data: { type: "gap", index: insertIndex, beforeUid } satisfies DropData,
  });
  const line = cn("flex-1", isOver ? "h-0.5 bg-action-primary" : cn("h-px", subtle ? "bg-border/60" : "bg-border"));
  return (
    <div ref={setNodeRef} data-drop-gap={insertIndex} className="flex min-h-6 items-center gap-1 px-1">
      <span className={line} aria-hidden="true" />
      <Button
        id={`insert-trigger-${insertIndex}`}
        variant="ghost"
        size="icon"
        onClick={() => onRequestAdd({ kind: "insert", index: insertIndex })}
        className="h-6! w-6! p-1! text-text-secondary"
      >
        <Plus aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{m.admin.form.insertHere}</span>
      </Button>
      <span className={line} aria-hidden="true" />
    </div>
  );
}

function errorText(m: AdminMessages, kind: FieldErrorKind): string {
  if (kind === "label") return m.admin.form.labelRequired;
  if (kind === "money") return m.admin.form.priceInvalid;
  if (kind === "multiplier") return m.admin.form.optionMultiplierInvalid;
  if (kind === "duplicate_key") return m.admin.form.duplicateKeyError;
  if (kind === "layout") return m.admin.form.layoutInvalid;
  return m.admin.form.optionsEmpty;
}
