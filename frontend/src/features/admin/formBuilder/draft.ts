import type { components } from "../../../types/api";

// Pure draft logic for the form builder. No React here, so the rules can be read and tested alone.
// Money stays a string end to end (HANDOVER 9.1, review O10). Totals are never computed in the browser.

export type FieldType =
  | "text"
  | "number"
  | "date"
  | "boolean"
  | "checkbox"
  | "select"
  | "radio"
  | "price_tier";

export type ServerDraft = components["schemas"]["DraftOut"];
export type PublishedSchema = components["schemas"]["PublishedOut"];
export type PublishedField = components["schemas"]["FieldOut"];

export type DraftOption = {
  value: string;
  label: string;
  price_delta: string | null;
  price_multiplier: string | null;
};

export type DraftField = {
  // Local key for React and selection. Stable across saves in one session.
  uid: string;
  // Server id. Null for a field that has never been saved.
  id: number | null;
  label: string;
  field_type: FieldType;
  required: boolean;
  is_active: boolean;
  price_delta: string | null;
  options: DraftOption[];
};

export type Change = { kind: "added" | "removed" | "changed"; label: string };

export const FIELD_TYPES: FieldType[] = [
  "text",
  "number",
  "date",
  "boolean",
  "checkbox",
  "select",
  "radio",
  "price_tier",
];

export const OPTION_TYPES: FieldType[] = ["select", "radio", "price_tier"];
// The backend keeps a field-level price only for checkbox (forms/services.py). Boolean has none.
export const FIELD_PRICE_TYPES: FieldType[] = ["checkbox"];

// Eight integer digits, two decimals: the column is DecimalField(max_digits=10, decimal_places=2).
const MONEY = /^-?\d{1,8}(\.\d{1,2})?$/;

export function isMoneyValid(raw: string | null): boolean {
  return raw === null || raw.trim() === "" || MONEY.test(raw.trim());
}

// "25" and "25.5" become "25.00" and "25.50", so an edit that changes nothing is not a change.
// String arithmetic only: money never passes through a float.
export function normalizeMoney(raw: string | null): string | null {
  if (raw === null || raw.trim() === "") return null;
  const [whole, frac = ""] = raw.trim().split(".");
  return `${whole}.${(frac + "00").slice(0, 2)}`;
}

export function newUid(): string {
  return crypto.randomUUID();
}

export function fromServer(draft: ServerDraft): DraftField[] {
  return draft.fields.map((f) => ({
    uid: `s${f.id}`,
    id: f.id,
    label: f.label,
    field_type: f.field_type as FieldType,
    required: f.required,
    is_active: f.is_active,
    price_delta: f.price_delta ?? null,
    options: (f.options ?? []).map((o) => ({
      value: o.value,
      label: o.label,
      price_delta: o.price_delta ?? null,
      price_multiplier: o.price_multiplier ?? null,
    })),
  }));
}

export function newField(type: FieldType, label: string): DraftField {
  return {
    uid: newUid(),
    id: null,
    label,
    field_type: type,
    required: false,
    is_active: true,
    price_delta: null,
    options: OPTION_TYPES.includes(type)
      ? [
          { value: newUid(), label: "", price_delta: null, price_multiplier: null },
          { value: newUid(), label: "", price_delta: null, price_multiplier: null },
        ]
      : [],
  };
}

// The request body for PUT /api/schema/manage. Money is normalised here, once.
export function toPayload(fields: DraftField[]) {
  return {
    fields: fields.map((f) => ({
      id: f.id,
      label: f.label.trim(),
      field_type: f.field_type,
      required: f.required,
      is_active: f.is_active,
      price_delta: FIELD_PRICE_TYPES.includes(f.field_type) ? normalizeMoney(f.price_delta) : null,
      options: OPTION_TYPES.includes(f.field_type)
        ? f.options.map((o) => ({
            value: o.value,
            label: o.label.trim(),
            price_delta: normalizeMoney(o.price_delta),
            price_multiplier: o.price_multiplier?.trim() || null,
          }))
        : [],
    })),
  };
}

// Comparable form of the draft. Two drafts with the same signature are the same draft.
export function signature(fields: DraftField[]): string {
  return JSON.stringify(toPayload(fields).fields);
}

// Per-field validation. Empty object means the draft can be saved and published.
export function validate(fields: DraftField[]): Record<string, "label" | "money" | "options"> {
  const errors: Record<string, "label" | "money" | "options"> = {};
  for (const f of fields) {
    if (f.label.trim() === "") {
      errors[f.uid] = "label";
    } else if (FIELD_PRICE_TYPES.includes(f.field_type) && !isMoneyValid(f.price_delta)) {
      errors[f.uid] = "money";
    } else if (OPTION_TYPES.includes(f.field_type)) {
      if (f.options.length === 0 || f.options.some((o) => o.label.trim() === "")) {
        errors[f.uid] = "options";
      } else if (f.options.some((o) => !isMoneyValid(o.price_delta))) {
        errors[f.uid] = "money";
      }
    }
  }
  return errors;
}

// Compares the draft with the published snapshot, matching fields by field_key.
// keyById maps a saved field's id to the field_key the server assigned.
// Position is part of the comparison, so a move counts as a change.
export function diffAgainstPublished(
  fields: DraftField[],
  keyById: Map<number, string>,
  published: PublishedField[],
): Change[] {
  const active = fields.filter((f) => f.is_active);
  const publishedByKey = new Map(published.map((p) => [p.field_key, p]));
  // Position among the published active fields, which is the order the portal shows them in.
  const publishedIndex = new Map(published.map((p, i) => [p.field_key, i]));
  const changes: Change[] = [];
  const seen = new Set<string>();

  active.forEach((f, index) => {
    const key = f.id === null ? undefined : keyById.get(f.id);
    const before = key === undefined ? undefined : publishedByKey.get(key);
    if (key === undefined || before === undefined) {
      changes.push({ kind: "added", label: f.label });
      return;
    }
    seen.add(key);
    const same =
      before.label === f.label.trim() &&
      before.field_type === f.field_type &&
      before.required === f.required &&
      publishedIndex.get(key) === index &&
      (before.price_delta ?? null) === normalizeMoney(f.price_delta) &&
      JSON.stringify((before.options ?? []).map((o) => optionKey(o))) ===
        JSON.stringify(f.options.map((o) => optionKey(normalizeOption(o))));
    if (!same) changes.push({ kind: "changed", label: f.label });
  });

  for (const p of published) {
    if (!seen.has(p.field_key)) changes.push({ kind: "removed", label: p.label });
  }
  return changes;
}

function normalizeOption(o: DraftOption) {
  return { ...o, price_delta: normalizeMoney(o.price_delta) };
}

function optionKey(o: { value: string; label: string; price_delta?: string | null; price_multiplier?: string | null }) {
  return `${o.value}|${o.label.trim()}|${o.price_delta ?? ""}|${o.price_multiplier ?? ""}`;
}
