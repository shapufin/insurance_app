import type { components } from "../../../types/api";
import { sq } from "../../../lib/messages";
import type { DraftErrorCode, DraftErrorParams, DraftJsonCopy } from "../../../lib/draftErrors";

// Pure draft logic for the form builder. No React here, so the rules can be read and tested alone.
// Money stays a string end to end (HANDOVER 9.1, review O10). Totals are never computed in the browser.

export type FieldType =
  | "text"
  | "email"
  | "phone"
  | "country"
  | "number"
  | "date"
  | "boolean"
  | "checkbox"
  | "select"
  | "radio"
  | "price_tier"
  | "signature"
  | "section_divider"
  | "date_range"
  | "number_stepper"
  | "formula_display"
  | "repeatable_group"
  | "file_upload"
  | "consent";

export type FieldPresetId = "emri" | "mbiemri" | "email" | "phone" | "country";

export type AdminFormDetail = components["schemas"]["AdminFormDetailOut"];
export type FormPublishOut = components["schemas"]["FormPublishOut"];
export type PublishedSchema = components["schemas"]["PublishedOut"];
export type PublishedField = components["schemas"]["FieldOut"];

export type DraftOption = {
  value: string;
  label: string;
  price_delta: string | null;
  price_multiplier: string | null;
  rate_per_day?: string | null;
  // Days of cover the option includes. The date range uses it to prefill its end date.
  duration_days?: string | null;
};

export type DraftField = {
  uid: string;
  id: number | null;
  field_key: string | null;
  label: string;
  field_type: FieldType;
  required: boolean;
  is_active: boolean;
  // Contiguous fields sharing a non-empty row_key render in one 12-column row.
  row_key: string;
  col_span: number;
  price_delta: string | null;
  options: DraftOption[];
  config?: Record<string, unknown>;
  translations?: Record<string, Record<string, string>>;
  visibility_rule?: Record<string, unknown> | null;
  pricing_rule?: Record<string, unknown> | null;
};

export type FormDesign = string;

export type DesignTokens = {
  surface: "paper" | "mist" | "night";
  accent: "blue" | "teal" | "amber" | "violet";
  density: "comfortable" | "compact";
  corners: "soft" | "square";
};

export type FormMetaDraft = {
  title: string;
  description: string;
  design: FormDesign;
  design_tokens: DesignTokens;
  translations?: Record<string, Record<string, string>>;
  base_fee?: string;
  pricing_version?: number;
};

export type FieldErrorKind =
  | "label"
  | "money"
  | "options"
  | "multiplier"
  | "duration"
  | "duplicate_key"
  | "layout";

export type Change = { kind: "added" | "removed" | "changed"; label: string };

export const FIELD_TYPES: FieldType[] = [
  "text",
  "email",
  "phone",
  "country",
  "number",
  "date",
  "boolean",
  "checkbox",
  "select",
  "radio",
  "price_tier",
  "signature",
  "section_divider",
  "date_range",
  "number_stepper",
  "formula_display",
  "repeatable_group",
  "file_upload",
  "consent",
];

export const OPTION_TYPES: FieldType[] = ["select", "radio", "price_tier"];

// Every type the builder can hold is offered, including the profile-backed email, phone and
// country and the newer signature. Profile presets still add the linked keys in one click.
export const PALETTE_TYPES: FieldType[] = [...FIELD_TYPES];

export const PRESET_IDS: FieldPresetId[] = ["emri", "mbiemri", "email", "phone", "country"];
// The backend keeps a field-level price only for checkbox (forms/services.py). Boolean has none.
export const FIELD_PRICE_TYPES: FieldType[] = ["checkbox"];

export const MAX_FIELDS = 500;
export const MAX_OPTIONS = 100;
const FIELD_KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;
const ROW_KEY_RE = /^[a-z0-9][a-z0-9-]{0,19}$/;
// Eight integer digits, two decimals: the column is DecimalField(max_digits=10, decimal_places=2).
const MONEY = /^-?\d{1,8}(\.\d{1,2})?$/;
const MULTIPLIER = /^\d{1,4}(\.\d{1,6})?$/;

const ALLOWED_FIELD_KEYS = new Set([
  "id",
  "field_key",
  "label",
  "field_type",
  "required",
  "is_active",
  "row_key",
  "col_span",
  "price_delta",
  "options",
  "config",
  "translations",
  "visibility_rule",
  "pricing_rule",
]);

const ALLOWED_OPTION_KEYS = new Set([
  "value",
  "label",
  "price_delta",
  "price_multiplier",
  "rate_per_day",
  "duration_days",
]);

export function deriveClientFieldKey(label: string): string {
  const folded = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  let key = folded
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!key) return "";
  if (!/^[a-z]/.test(key)) key = `f_${key}`;
  return key.slice(0, 40).replace(/_+$/g, "");
}

export function isMoneyValid(raw: string | null): boolean {
  return raw === null || raw.trim() === "" || MONEY.test(raw.trim());
}

export function isMultiplierValid(raw: string | null): boolean {
  if (raw === null || raw.trim() === "") return true;
  const trimmed = raw.trim();
  if (!MULTIPLIER.test(trimmed)) return false;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 && num <= 1000;
}

// A package duration is a whole number of days, or empty when the option has none.
export function isDurationValid(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined || raw.trim() === "") return true;
  if (!/^\d{1,3}$/.test(raw.trim())) return false;
  const num = Number(raw.trim());
  return Number.isInteger(num) && num >= 1 && num <= 365;
}

export function parseDuration(raw: string | null | undefined): number | null {
  if (!isDurationValid(raw) || raw === null || raw === undefined || raw.trim() === "") return null;
  return Number(raw.trim());
}

// "25" and "25.5" become "25.00" and "25.50", so an edit that changes nothing is not a change.
// String arithmetic only: money never passes through a float.
export function normalizeMoney(raw: string | null): string | null {
  if (raw === null || raw.trim() === "") return null;
  const trimmed = raw.trim();
  if (!MONEY.test(trimmed)) return trimmed;
  const [whole, frac = ""] = trimmed.split(".");
  return `${whole}.${(frac + "00").slice(0, 2)}`;
}

export function normalizeMultiplier(raw: string | null): string | null {
  if (raw === null || raw.trim() === "") return null;
  return raw.trim();
}

export function newUid(): string {
  return crypto.randomUUID();
}

// Row keys are short opaque strings matching ROW_KEY_RE (a-z, 0-9, dash, max 20).
export function newRowKey(): string {
  return `r${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;
}

export function fromServer(draft: AdminFormDetail): DraftField[] {
  return draft.fields.map((f) => ({
    uid: `s${f.id}`,
    id: f.id,
    field_key: f.field_key,
    label: f.label,
    field_type: f.field_type as FieldType,
    required: f.required,
    is_active: f.is_active,
    row_key: f.row_key ?? "",
    col_span: f.col_span ?? 12,
    price_delta: f.price_delta ?? null,
    options: (f.options ?? []).map((o) => ({
      value: o.value,
      label: o.label,
      price_delta: o.price_delta ?? null,
      price_multiplier: o.price_multiplier ?? null,
      rate_per_day: o.rate_per_day ?? null,
      duration_days: o.duration_days === null || o.duration_days === undefined ? null : String(o.duration_days),
    })),
    config: f.config ?? {},
    translations: (f.translations ?? {}) as Record<string, Record<string, string>>,
    visibility_rule: f.visibility_rule ?? null,
    pricing_rule: f.pricing_rule ?? null,
  }));
}

// Appends one field to the end of the canvas without touching the existing order.
export function appendField(fields: DraftField[], field: DraftField): DraftField[] {
  return [...fields, field];
}

export function newField(type: FieldType, label: string): DraftField {
  return {
    uid: newUid(),
    id: null,
    field_key: null,
    label,
    field_type: type,
    required: type === "date_range" || type === "consent",
    is_active: true,
    row_key: "",
    col_span: 12,
    price_delta: null,
    options: OPTION_TYPES.includes(type)
      ? [
          { value: newUid().slice(0, 12), label: "", price_delta: null, price_multiplier: null, rate_per_day: null, duration_days: null },
          { value: newUid().slice(0, 12), label: "", price_delta: null, price_multiplier: null, rate_per_day: null, duration_days: null },
        ]
      : [],
    config:
      type === "number_stepper"
        ? { min: "1", max: "20", step: "1", default: "1" }
        : type === "date_range"
          ? { max_days: 365 }
          : type === "formula_display"
            ? { source: "quote_total" }
            : type === "repeatable_group"
              ? { min_items: 0, max_items: 20, children: [{ field_key: "full_name", field_type: "text", label: "Full name", required: true }] }
              : type === "file_upload"
                ? { accepted_files: ".pdf,.jpg,.jpeg,.png", max_file_size_mb: 5 }
                : {},
    translations: {},
    visibility_rule: null,
    pricing_rule:
      type === "date_range"
        ? { mode: "per_day_flat", amount: "2.50" }
        : type === "number_stepper"
          ? { mode: "per_unit", amount: "8.00" }
          : type === "repeatable_group"
            ? { mode: "per_item", amount: "12.00" }
            : null,
  };
}

export function duplicateField(source: DraftField, existing: DraftField[]): DraftField {
  const usedKeys = new Set(
    existing
      .map((f) => f.field_key ?? deriveClientFieldKey(f.label))
      .filter((k) => k.length > 0),
  );
  const base = source.label.trim() || sq.admin.form.label;
  let candidate = `${base} (kopje)`.slice(0, 150);
  let suffix = 2;
  while (usedKeys.has(deriveClientFieldKey(candidate)) && suffix < 1000) {
    candidate = `${base} (kopje ${suffix})`.slice(0, 150);
    suffix += 1;
  }
  return {
    uid: newUid(),
    id: null,
    field_key: null,
    label: candidate,
    field_type: source.field_type,
    required: source.required,
    is_active: source.is_active,
    row_key: "",
    col_span: 12,
    price_delta: source.price_delta,
    options: source.options.map((o) => ({ ...o })),
    config: structuredClone(source.config ?? {}),
    translations: structuredClone(source.translations ?? {}),
    visibility_rule: source.visibility_rule ? structuredClone(source.visibility_rule) : null,
    pricing_rule: source.pricing_rule ? structuredClone(source.pricing_rule) : null,
  };
}

export function serializeFields(fields: DraftField[]) {
  return fields.map((f) => ({
    id: f.id,
    field_key: f.field_key,
    label: f.label.trim(),
    // The generated schema union predates the signature type the forms API accepts.
    field_type: f.field_type as components["schemas"]["FormDraftSaveIn"]["fields"][number]["field_type"],
    required: f.required,
    is_active: f.is_active,
    row_key: f.row_key,
    col_span: f.col_span,
    price_delta: FIELD_PRICE_TYPES.includes(f.field_type) ? normalizeMoney(f.price_delta) : null,
    options: OPTION_TYPES.includes(f.field_type)
      ? f.options.map((o) => ({
          value: o.value.trim(),
          label: o.label.trim(),
          price_delta: normalizeMoney(o.price_delta),
          price_multiplier: normalizeMultiplier(o.price_multiplier),
          rate_per_day: normalizeMoney(o.rate_per_day ?? null),
          duration_days: parseDuration(o.duration_days),
        }))
      : [],
    config: f.config ?? {},
    translations: f.translations ?? {},
    visibility_rule: f.visibility_rule,
    pricing_rule: f.pricing_rule,
  }));
}

export function toPayload(
  fields: DraftField[],
  draftRevision: number,
  meta: FormMetaDraft,
): components["schemas"]["FormDraftSaveIn"] {
  return {
    draft_revision: draftRevision,
    title: meta.title.trim(),
    description: meta.description.trim(),
    design: meta.design,
    design_tokens: meta.design_tokens,
    fields: serializeFields(fields),
    translations: meta.translations ?? {},
    base_fee: normalizeMoney(meta.base_fee ?? "0.00") ?? "0.00",
    pricing_version: meta.pricing_version ?? 1,
  };
}

// Rebuilds the full meta from a saved server detail. Every field the server
// stores must come back here, or the next save overwrites it (audit C1).
export function metaFromDetail(detail: {
  title: string;
  description: string;
  design: string | null;
  design_tokens?: unknown;
  base_fee: string;
  pricing_version: number;
  translations?: unknown;
}): FormMetaDraft {
  return {
    title: detail.title,
    description: detail.description,
    design: (detail.design ?? "classic") as FormDesign,
    design_tokens: detail.design_tokens as DesignTokens,
    base_fee: detail.base_fee,
    pricing_version: detail.pricing_version,
    translations: (detail.translations ?? {}) as Record<string, Record<string, string>>,
  };
}

export function signature(fields: DraftField[], meta?: FormMetaDraft): string {
  return JSON.stringify({
    meta: meta
      ? { title: meta.title.trim(), description: meta.description.trim(), design: meta.design, design_tokens: meta.design_tokens, translations: meta.translations ?? {}, base_fee: normalizeMoney(meta.base_fee ?? "0.00") ?? "0.00", pricing_version: meta.pricing_version ?? 1 }
      : null,
    fields: serializeFields(fields),
  });
}

export function hasDuplicateOptionValues(options: DraftOption[]): boolean {
  const seen = new Set<string>();
  for (const o of options) {
    const val = o.value.trim();
    if (!val || val.length > 80 || seen.has(val)) return true;
    seen.add(val);
  }
  return false;
}

export function validate(fields: DraftField[]): Record<string, FieldErrorKind> {
  const errors: Record<string, FieldErrorKind> = {};
  const seenKeys = new Set<string>();

  for (const f of fields) {
    const trimmedLabel = f.label.trim();
    const derived = deriveClientFieldKey(trimmedLabel);
    if (trimmedLabel === "" || trimmedLabel.length > 150 || derived === "") {
      errors[f.uid] = "label";
      continue;
    }
    const effectiveKey = f.field_key ?? derived;
    if (effectiveKey && seenKeys.has(effectiveKey)) {
      errors[f.uid] = "duplicate_key";
      continue;
    }
    if (effectiveKey) seenKeys.add(effectiveKey);

    if (FIELD_PRICE_TYPES.includes(f.field_type) && !isMoneyValid(f.price_delta)) {
      errors[f.uid] = "money";
    } else if (OPTION_TYPES.includes(f.field_type)) {
      if (
        f.options.length === 0 ||
        f.options.length > MAX_OPTIONS ||
        f.options.some((o) => o.label.trim() === "" || o.label.trim().length > 150) ||
        hasDuplicateOptionValues(f.options)
      ) {
        errors[f.uid] = "options";
      } else if (f.options.some((o) => !isMoneyValid(o.price_delta))) {
        errors[f.uid] = "money";
      } else if (f.options.some((o) => !isMultiplierValid(o.price_multiplier))) {
        errors[f.uid] = "multiplier";
      } else if (f.options.some((o) => !isDurationValid(o.duration_days))) {
        errors[f.uid] = "duration";
      }
    }
  }

  // Row layout: contiguous same row_key, spans sum to at most 12, standalone fields span 12.
  const completedRows = new Set<string>();
  let activeKey = "";
  let activeSpan = 0;
  for (const f of fields) {
    const key = f.row_key.trim().toLowerCase();
    if (key && !ROW_KEY_RE.test(key)) {
      errors[f.uid] = errors[f.uid] ?? "layout";
      continue;
    }
    if (!Number.isInteger(f.col_span) || f.col_span < 1 || f.col_span > 12) {
      errors[f.uid] = errors[f.uid] ?? "layout";
      continue;
    }
    if (!key) {
      if (f.col_span !== 12) errors[f.uid] = errors[f.uid] ?? "layout";
      if (activeKey) {
        completedRows.add(activeKey);
        activeKey = "";
        activeSpan = 0;
      }
      continue;
    }
    if (completedRows.has(key)) {
      errors[f.uid] = errors[f.uid] ?? "layout";
      continue;
    }
    if (key !== activeKey) {
      if (activeKey) completedRows.add(activeKey);
      activeKey = key;
      activeSpan = 0;
    }
    activeSpan += f.col_span;
    if (activeSpan > 12) errors[f.uid] = errors[f.uid] ?? "layout";
  }
  return errors;
}

export function toDraftJson(fields: DraftField[]): string {
  const clean = fields.map((f) => ({
    ...(f.id !== null ? { id: f.id } : {}),
    ...(f.field_key ? { field_key: f.field_key } : {}),
    label: f.label,
    field_type: f.field_type,
    required: f.required,
    is_active: f.is_active,
    row_key: f.row_key,
    col_span: f.col_span,
    ...(FIELD_PRICE_TYPES.includes(f.field_type)
      ? { price_delta: normalizeMoney(f.price_delta) }
      : {}),
    ...(OPTION_TYPES.includes(f.field_type)
      ? {
          options: f.options.map((o) => ({
            value: o.value,
            label: o.label,
            price_delta: normalizeMoney(o.price_delta),
            price_multiplier: normalizeMultiplier(o.price_multiplier),
            rate_per_day: normalizeMoney(o.rate_per_day ?? null),
          })),
        }
      : {}),
    ...(f.config && Object.keys(f.config).length ? { config: f.config } : {}),
    ...(f.translations && Object.keys(f.translations).length ? { translations: f.translations } : {}),
    ...(f.visibility_rule ? { visibility_rule: f.visibility_rule } : {}),
    ...(f.pricing_rule ? { pricing_rule: f.pricing_rule } : {}),
  }));
  return JSON.stringify({ fields: clean }, null, 2);
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

export function parseDraftJson(
  raw: string,
  savedFields: DraftField[],
  currentFields: DraftField[],
  copy: DraftJsonCopy = sq.admin.form.json,
): { ok: true; fields: DraftField[] } | { ok: false; errors: string[] } {
  // Messages come from the active language's catalogue; the logic only chooses the code and values.
  const say = <K extends DraftErrorCode>(
    code: K,
    ...params: DraftErrorParams[K] extends undefined ? [] : [DraftErrorParams[K]]
  ): string => (copy.errors[code] as (p?: unknown) => string)(params[0]);

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: [copy.parseError] };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, errors: [say("rootShape")] };
  }
  const extraRoot = Object.keys(parsed).filter((k) => k !== "fields");
  if (extraRoot.length > 0 || !Array.isArray(parsed.fields)) {
    return {
      ok: false,
      errors: [extraRoot.length > 0 ? say("rootExtraKeys", { keys: extraRoot.join(", ") }) : say("fieldsNotList")],
    };
  }
  if (parsed.fields.length > MAX_FIELDS) {
    return { ok: false, errors: [say("tooManyFields", { max: MAX_FIELDS })] };
  }

  const savedById = new Map<number, DraftField>();
  for (const sf of savedFields) {
    if (sf.id !== null) savedById.set(sf.id, sf);
  }
  const currentUidById = new Map<number, string>();
  for (const cf of currentFields) {
    if (cf.id !== null) currentUidById.set(cf.id, cf.uid);
  }

  const errs: string[] = [];
  const nextFields: DraftField[] = [];
  const seenIds = new Set<number>();
  const seenKeys = new Set<string>();

  parsed.fields.forEach((entry, idx) => {
    const prefix = copy.fieldPrefix(idx + 1);
    if (!isPlainRecord(entry)) {
      errs.push(prefix + say("notObject"));
      return;
    }
    const extraKeys = Object.keys(entry).filter((k) => !ALLOWED_FIELD_KEYS.has(k));
    if (extraKeys.length > 0) {
      errs.push(prefix + say("extraAttributes", { keys: extraKeys.join(", ") }));
      return;
    }

    const rawType = entry.field_type;
    if (typeof rawType !== "string" || !FIELD_TYPES.includes(rawType as FieldType)) {
      errs.push(prefix + say("unsupportedType", { type: String(rawType ?? "") }));
      return;
    }
    const fieldType = rawType as FieldType;

    if (typeof entry.label !== "string" || entry.label.trim() === "" || entry.label.trim().length > 150) {
      errs.push(prefix + say("labelLength"));
      return;
    }
    const label = entry.label;
    if (deriveClientFieldKey(label) === "") {
      errs.push(prefix + say("labelNoCharacters"));
      return;
    }

    let id: number | null = null;
    if (entry.id !== undefined && entry.id !== null) {
      if (typeof entry.id !== "number" || !Number.isInteger(entry.id) || entry.id <= 0) {
        errs.push(prefix + say("idNotPositive"));
        return;
      }
      if (!savedById.has(entry.id)) {
        errs.push(prefix + say("idForeign", { id: entry.id }));
        return;
      }
      if (seenIds.has(entry.id)) {
        errs.push(prefix + say("idRepeated", { id: entry.id }));
        return;
      }
      seenIds.add(entry.id);
      id = entry.id;
    }

    let fieldKey: string | null = null;
    if (id !== null) {
      const savedField = savedById.get(id)!;
      if (entry.field_key !== undefined && entry.field_key !== null && entry.field_key !== savedField.field_key) {
        errs.push(prefix + say("fieldKeyImmutable", { key: savedField.field_key ?? "" }));
        return;
      }
      fieldKey = savedField.field_key;
    } else if (entry.field_key !== undefined && entry.field_key !== null && entry.field_key !== "") {
      if (typeof entry.field_key !== "string" || !FIELD_KEY_RE.test(entry.field_key)) {
        errs.push(prefix + say("fieldKeyInvalid", { key: String(entry.field_key) }));
        return;
      }
      fieldKey = entry.field_key;
    }

    const effectiveKey = fieldKey ?? deriveClientFieldKey(label);
    if (seenKeys.has(effectiveKey)) {
      errs.push(prefix + say("fieldKeyDuplicate", { key: effectiveKey }));
      return;
    }
    seenKeys.add(effectiveKey);

    if (entry.required !== undefined && typeof entry.required !== "boolean") {
      errs.push(prefix + say("requiredNotBoolean"));
      return;
    }
    if (entry.is_active !== undefined && typeof entry.is_active !== "boolean") {
      errs.push(prefix + say("activeNotBoolean"));
      return;
    }

    let rowKey = "";
    if (entry.row_key !== undefined && entry.row_key !== null && entry.row_key !== "") {
      if (typeof entry.row_key !== "string" || !ROW_KEY_RE.test(entry.row_key.trim().toLowerCase())) {
        errs.push(prefix + say("rowKeyInvalid"));
        return;
      }
      rowKey = entry.row_key.trim().toLowerCase();
    }
    let colSpan = 12;
    if (entry.col_span !== undefined && entry.col_span !== null) {
      if (
        typeof entry.col_span !== "number" ||
        !Number.isInteger(entry.col_span) ||
        entry.col_span < 1 ||
        entry.col_span > 12
      ) {
        errs.push(prefix + say("colSpanInvalid"));
        return;
      }
      colSpan = entry.col_span;
    }
    if (!rowKey && colSpan !== 12) {
      errs.push(prefix + say("unrowedNotFullWidth"));
      return;
    }

    let priceDelta: string | null = null;
    if (entry.price_delta !== undefined && entry.price_delta !== null) {
      if (typeof entry.price_delta !== "string" && typeof entry.price_delta !== "number") {
        errs.push(prefix + say("priceNotText"));
        return;
      }
      const rawPrice = String(entry.price_delta);
      if (!isMoneyValid(rawPrice)) {
        errs.push(prefix + say("priceInvalid", { raw: rawPrice }));
        return;
      }
      priceDelta = FIELD_PRICE_TYPES.includes(fieldType) ? rawPrice : null;
    }

    const options: DraftOption[] = [];
    if (OPTION_TYPES.includes(fieldType)) {
      if (!Array.isArray(entry.options) || entry.options.length === 0 || entry.options.length > MAX_OPTIONS) {
        errs.push(prefix + say("optionsCount", { max: MAX_OPTIONS }));
        return;
      }
      const seenOptVals = new Set<string>();
      for (const [optIdx, rawOpt] of entry.options.entries()) {
        const n = optIdx + 1;
        if (!isPlainRecord(rawOpt)) {
          errs.push(prefix + say("optionNotObject", { n }));
          return;
        }
        const extraOptKeys = Object.keys(rawOpt).filter((k) => !ALLOWED_OPTION_KEYS.has(k));
        if (extraOptKeys.length > 0) {
          errs.push(prefix + say("optionExtraAttributes", { n, keys: extraOptKeys.join(", ") }));
          return;
        }
        if (typeof rawOpt.value !== "string" || rawOpt.value.trim() === "" || rawOpt.value.trim().length > 80) {
          errs.push(prefix + say("optionValueMissing", { n }));
          return;
        }
        const optVal = rawOpt.value.trim();
        if (seenOptVals.has(optVal)) {
          errs.push(prefix + say("optionValueRepeated", { value: optVal }));
          return;
        }
        seenOptVals.add(optVal);
        if (typeof rawOpt.label !== "string" || rawOpt.label.trim() === "" || rawOpt.label.trim().length > 150) {
          errs.push(prefix + say("optionLabelMissing", { n }));
          return;
        }
        const rawDelta =
          rawOpt.price_delta === undefined || rawOpt.price_delta === null ? null : String(rawOpt.price_delta);
        if (!isMoneyValid(rawDelta)) {
          errs.push(prefix + say("optionPriceInvalid", { value: optVal }));
          return;
        }
        const rawMult =
          rawOpt.price_multiplier === undefined || rawOpt.price_multiplier === null
            ? null
            : String(rawOpt.price_multiplier);
        if (!isMultiplierValid(rawMult)) {
          errs.push(prefix + say("optionMultiplierInvalid", { value: optVal }));
          return;
        }
        const rawRate = rawOpt.rate_per_day === undefined || rawOpt.rate_per_day === null ? null : String(rawOpt.rate_per_day);
        if (!isMoneyValid(rawRate)) {
          errs.push(prefix + say("optionPriceInvalid", { value: optVal }));
          return;
        }
        const rawDuration =
          rawOpt.duration_days === undefined || rawOpt.duration_days === null
            ? null
            : String(rawOpt.duration_days);
        if (!isDurationValid(rawDuration)) {
          errs.push(prefix + say("optionDurationInvalid", { value: optVal }));
          return;
        }
        options.push({
          value: optVal,
          label: rawOpt.label,
          price_delta: rawDelta,
          price_multiplier: rawMult,
          rate_per_day: rawRate,
          duration_days: rawDuration,
        });
      }
    } else if (Array.isArray(entry.options) && entry.options.length > 0) {
      errs.push(prefix + say("typeNoOptions", { type: fieldType }));
      return;
    }

    nextFields.push({
      uid: id !== null ? (currentUidById.get(id) ?? `s${id}`) : newUid(),
      id,
      field_key: fieldKey,
      label,
      field_type: fieldType,
      required: entry.required ?? false,
      is_active: entry.is_active ?? true,
      row_key: rowKey,
      col_span: colSpan,
      price_delta: priceDelta,
      options,
      config: isPlainRecord(entry.config) ? entry.config : {},
      translations: isPlainRecord(entry.translations) ? entry.translations as Record<string, Record<string, string>> : {},
      visibility_rule: isPlainRecord(entry.visibility_rule) ? entry.visibility_rule : null,
      pricing_rule: isPlainRecord(entry.pricing_rule) ? entry.pricing_rule : null,
    });
  });

  if (errs.length === 0) {
    const completedRows = new Set<string>();
    let activeKey = "";
    let activeSpan = 0;
    for (const [idx, f] of nextFields.entries()) {
      if (!f.row_key) {
        if (activeKey) {
          completedRows.add(activeKey);
          activeKey = "";
          activeSpan = 0;
        }
        continue;
      }
      if (completedRows.has(f.row_key)) {
        errs.push(copy.fieldPrefix(idx + 1) + say("rowsNotContiguous"));
        break;
      }
      if (f.row_key !== activeKey) {
        if (activeKey) completedRows.add(activeKey);
        activeKey = f.row_key;
        activeSpan = 0;
      }
      activeSpan += f.col_span;
      if (activeSpan > 12) {
        errs.push(copy.fieldPrefix(idx + 1) + say("rowOverflow"));
        break;
      }
    }
  }

  if (errs.length > 0) {
    return { ok: false, errors: errs.slice(0, 8) };
  }
  return { ok: true, fields: nextFields };
}

export function diffAgainstPublished(
  fields: DraftField[],
  published: PublishedField[],
): Change[] {
  const active = fields.filter((f) => f.is_active);
  const publishedByKey = new Map(published.map((p) => [p.field_key, p]));
  const publishedIndex = new Map(published.map((p, i) => [p.field_key, i]));
  const changes: Change[] = [];
  const seen = new Set<string>();

  active.forEach((f, index) => {
    const key = f.field_key ?? deriveClientFieldKey(f.label);
    const before = key ? publishedByKey.get(key) : undefined;
    if (!key || before === undefined) {
      changes.push({ kind: "added", label: f.label });
      return;
    }
    seen.add(key);
    const same =
      before.label === f.label.trim() &&
      before.field_type === f.field_type &&
      before.required === f.required &&
      publishedIndex.get(key) === index &&
      (before.row_key ?? "") === f.row_key &&
      (before.col_span ?? 12) === f.col_span &&
      (before.price_delta ?? null) === (FIELD_PRICE_TYPES.includes(f.field_type) ? normalizeMoney(f.price_delta) : null) &&
      JSON.stringify((before.options ?? []).map((o) => optionKey(o))) ===
        JSON.stringify(
          (OPTION_TYPES.includes(f.field_type) ? f.options : []).map((o) =>
            optionKey(normalizeOption(o)),
          ),
        );
    if (!same) changes.push({ kind: "changed", label: f.label });
  });

  for (const p of published) {
    if (!seen.has(p.field_key)) changes.push({ kind: "removed", label: p.label });
  }
  return changes;
}

export function toPreviewSchema(
  formKey: string,
  title: string,
  description: string,
  version: number | null,
  fields: DraftField[],
  design: FormDesign = "classic",
  designTokens: PublishedSchema["design_tokens"] = {},
): PublishedSchema {
  return {
    form_key: formKey,
    title,
    description,
    version: (version ?? 0) + 1,
    design,
    design_tokens: designTokens,
    base_fee: "0.00",
    pricing_version: 2,
    translations: {},
    schema_version_id: 0,
    fields: fields
      .filter((f) => f.is_active)
      .map((f, index) => ({
        field_key: f.field_key ?? (deriveClientFieldKey(f.label) || `field_${index + 1}`),
        label: f.label.trim() || sq.admin.form.label,
        field_type: f.field_type,
        required: f.required,
        position: index,
        row_key: f.row_key,
        col_span: f.col_span,
        price_delta: FIELD_PRICE_TYPES.includes(f.field_type) ? normalizeMoney(f.price_delta) : null,
        options: OPTION_TYPES.includes(f.field_type)
          ? f.options.map((o) => ({
              value: o.value,
              label: o.label.trim() || sq.admin.form.optionLabel,
              price_delta: normalizeMoney(o.price_delta),
              price_multiplier: normalizeMultiplier(o.price_multiplier),
              rate_per_day: normalizeMoney(o.rate_per_day ?? null),
              duration_days: parseDuration(o.duration_days),
            }))
          : [],
        config: f.config ?? {},
        translations: f.translations ?? {},
        visibility_rule: f.visibility_rule ?? null,
        pricing_rule: f.pricing_rule ?? null,
      })),
  };
}

export const PRESET_SPECS: Record<
  FieldPresetId,
  { label: string; field_key: string; field_type: FieldType; required: boolean }
> = {
  emri: { label: "Emri", field_key: "emri", field_type: "text", required: true },
  mbiemri: { label: "Mbiemri", field_key: "mbiemri", field_type: "text", required: true },
  email: { label: "Email", field_key: "email", field_type: "email", required: true },
  phone: { label: "Telefon", field_key: "telefon", field_type: "phone", required: false },
  country: { label: "Shteti", field_key: "shteti", field_type: "country", required: true },
};

export function newPresetField(presetId: FieldPresetId, existing: DraftField[] = []): DraftField {
  const spec = PRESET_SPECS[presetId];
  const usedKeys = new Set(
    existing
      .map((f) => f.field_key ?? deriveClientFieldKey(f.label))
      .filter((k): k is string => Boolean(k)),
  );
  let key = spec.field_key;
  if (usedKeys.has(key)) {
    let n = 2;
    while (usedKeys.has(`${spec.field_key.slice(0, 36)}_${n}`)) n += 1;
    key = `${spec.field_key.slice(0, 36)}_${n}`;
  }
  return {
    uid: newUid(),
    id: null,
    field_key: key,
    label: spec.label,
    field_type: spec.field_type,
    required: spec.required,
    is_active: true,
    row_key: "",
    col_span: 12,
    price_delta: null,
    options: [],
  };
}

// A row is a run of contiguous fields sharing a non-empty row_key. Every other field is a group of one.
export type RowGroup = { key: string; start: number; end: number };

// The same normalization validate() applies, so the canvas and the validator agree on what a row is.
export function normalizeRowKey(key: string): string {
  return key.trim().toLowerCase();
}

export function rowGroups(fields: DraftField[]): RowGroup[] {
  const groups: RowGroup[] = [];
  fields.forEach((field, index) => {
    const key = normalizeRowKey(field.row_key);
    const last = groups[groups.length - 1];
    if (key && last && last.key === key) {
      last.end = index;
    } else {
      groups.push({ key, start: index, end: index });
    }
  });
  return groups;
}

// Insert dividers sit at the start of the list and after every group: one per boundary, never twice.
export function dividerIndices(fields: DraftField[]): number[] {
  return [0, ...rowGroups(fields).map((g) => g.end + 1)];
}

function inRowKey(field: DraftField, rowKey: string): boolean {
  const key = normalizeRowKey(rowKey);
  return key !== "" && normalizeRowKey(field.row_key) === key;
}

// Inactive members count too, matching validate().
export function rowUsedSpan(fields: DraftField[], rowKey: string): number {
  return fields.filter((f) => inRowKey(f, rowKey)).reduce((sum, f) => sum + f.col_span, 0);
}

export function rowLeftSpan(fields: DraftField[], rowKey: string): number {
  return Math.max(0, 12 - rowUsedSpan(fields, rowKey));
}

// 1-based position of a row among rows only. Standalone fields are not rows.
export function rowOrdinal(fields: DraftField[], rowKey: string): number {
  const rows = rowGroups(fields).filter((g) => g.key);
  return rows.findIndex((g) => g.key === normalizeRowKey(rowKey)) + 1;
}

// Lower-cased and without diacritics, so "shkurter" finds the label written with an e-diaeresis.
export function foldText(text: string): string {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Adds a field after the last member of an existing row, at the span the row has left.
// Returns null when the row has no room, so the row never exceeds 12 columns.
export function addToRow(fields: DraftField[], rowKey: string, field: DraftField): DraftField[] | null {
  let lastMember = -1;
  fields.forEach((f, i) => {
    if (inRowKey(f, rowKey)) lastMember = i;
  });
  if (lastMember < 0) return null;
  const left = rowLeftSpan(fields, rowKey);
  if (left < 1) return null;
  const next = [...fields];
  next.splice(lastMember + 1, 0, { ...field, row_key: fields[lastMember].row_key, col_span: left });
  return next;
}

const fullWidth = (field: DraftField): DraftField => ({ ...field, row_key: "", col_span: 12 });

// A row that just lost a member and has only one left is no longer a row.
function widenSurvivor(fields: DraftField[], rowKey: string): DraftField[] {
  const members = fields.filter((f) => inRowKey(f, rowKey));
  if (members.length !== 1) return fields;
  return fields.map((f) => (f === members[0] ? fullWidth(f) : f));
}

// A position inside a row snaps to the end of that row, so no operation can split one.
function boundaryBefore(fields: DraftField[], beforeUid: string | null): number {
  if (beforeUid === null) return fields.length;
  const index = fields.findIndex((f) => f.uid === beforeUid);
  if (index < 0) return -1;
  const group = rowGroups(fields).find((g) => index >= g.start && index <= g.end)!;
  return index === group.start ? index : group.end + 1;
}

// Joins an existing field to a row. Null when the row is full, unknown, or already holds the field.
export function joinFieldToRow(fields: DraftField[], uid: string, rowKey: string): DraftField[] | null {
  const field = fields.find((f) => f.uid === uid);
  if (!field || inRowKey(field, rowKey)) return null;
  // addToRow gives the newcomer all the room left; a narrower field keeps its own span.
  const span = Math.min(field.col_span, rowLeftSpan(fields, rowKey));
  const rest = widenSurvivor(fields.filter((f) => f.uid !== uid), field.row_key);
  const joined = addToRow(rest, rowKey, field);
  return joined?.map((f) => (f.uid === uid ? { ...f, col_span: span } : f)) ?? null;
}

// Moves one field to the boundary before beforeUid (null is the end) as a full-width field.
// A row member is detached in the same step. Returns the same list when nothing changes.
export function moveFieldTo(fields: DraftField[], uid: string, beforeUid: string | null): DraftField[] {
  const from = fields.findIndex((f) => f.uid === uid);
  const boundary = boundaryBefore(fields, beforeUid);
  if (from < 0 || boundary < 0) return fields;
  const field = fields[from];
  const insertAt = from < boundary ? boundary - 1 : boundary;
  if (!normalizeRowKey(field.row_key) && insertAt === from) return fields;
  const rest = fields.filter((f) => f.uid !== uid);
  rest.splice(insertAt, 0, fullWidth(field));
  return widenSurvivor(rest, field.row_key);
}

// Takes a member out of its row. The first member stays where it is; any other lands after the row.
export function detachFromRow(fields: DraftField[], uid: string): DraftField[] {
  const index = fields.findIndex((f) => f.uid === uid);
  if (index < 0 || !normalizeRowKey(fields[index].row_key)) return fields;
  const group = rowGroups(fields).find((g) => index >= g.start && index <= g.end)!;
  const before = index === group.start ? uid : (fields[group.end + 1]?.uid ?? null);
  return moveFieldTo(fields, uid, before);
}

// Splits a whole row into full-width fields in their current order.
export function dissolveRow(fields: DraftField[], rowKey: string): DraftField[] {
  if (!fields.some((f) => inRowKey(f, rowKey))) return fields;
  return fields.map((f) => (inRowKey(f, rowKey) ? fullWidth(f) : f));
}

// Moves a whole row to the boundary before beforeUid (null is the end).
export function moveRowTo(fields: DraftField[], rowKey: string, beforeUid: string | null): DraftField[] {
  const group = rowGroups(fields).find((g) => g.key !== "" && g.key === normalizeRowKey(rowKey));
  const boundary = boundaryBefore(fields, beforeUid);
  if (!group || boundary < 0 || (boundary >= group.start && boundary <= group.end + 1)) return fields;
  const block = fields.slice(group.start, group.end + 1);
  const rest = [...fields.slice(0, group.start), ...fields.slice(group.end + 1)];
  rest.splice(boundary > group.end ? boundary - block.length : boundary, 0, ...block);
  return rest;
}

// Puts the field after uid beside it. Refuses to pull a member out of another row.
export function joinWithNext(fields: DraftField[], uid: string, freshKey: string): DraftField[] | null {
  const index = fields.findIndex((f) => f.uid === uid);
  if (index < 0 || index >= fields.length - 1) return null;
  const current = fields[index];
  const next = fields[index + 1];
  if (normalizeRowKey(next.row_key)) return null;
  const rowKey = current.row_key || freshKey;
  const currentSpan = current.row_key ? current.col_span : 6;
  const left = current.row_key ? rowLeftSpan(fields, rowKey) : 12 - currentSpan;
  if (left < 1) return null;
  return fields.map((f) => {
    if (f.uid === uid) return { ...f, row_key: rowKey, col_span: currentSpan };
    if (f.uid === next.uid) return { ...f, row_key: rowKey, col_span: Math.min(6, left) };
    return f;
  });
}

// The widest span a field may take: a row member cannot push its row past 12 columns.
export function rowSpanFor(fields: DraftField[], uid: string, span: number): number {
  const field = fields.find((f) => f.uid === uid);
  if (!field || !normalizeRowKey(field.row_key)) return span;
  const room = 12 - (rowUsedSpan(fields, field.row_key) - field.col_span);
  return room < 1 ? field.col_span : Math.min(span, room);
}

// Inserts a copy after the source, or after the source's row so the row is not split.
export function duplicateInPlace(fields: DraftField[], uid: string, copy: DraftField): DraftField[] {
  const index = fields.findIndex((f) => f.uid === uid);
  if (index < 0) return fields;
  const group = rowGroups(fields).find((g) => index >= g.start && index <= g.end)!;
  const next = [...fields];
  next.splice(group.end + 1, 0, copy);
  return next;
}

// Profile-linked fields. The portal prefills these from the signed-in user (DynamicFormGenerator).
// A preset key may appear once per form (q11): a second copy would prefill the same value.
export function profileLinkFor(field: DraftField): FieldPresetId | null {
  const key = field.field_key ?? "";
  if (field.field_type === "email" && key === "email") return "email";
  if (field.field_type === "phone" && (key === "telefon" || key === "phone")) return "phone";
  if (field.field_type === "country" && (key === "shteti" || key === "country")) return "country";
  if (key === "emri") return "emri";
  if (key === "mbiemri") return "mbiemri";
  return null;
}

export function presetInUse(existing: DraftField[], preset: FieldPresetId): boolean {
  return existing.some((f) => profileLinkFor(f) === preset);
}

// The q13 layout: name and surname in one row, phone and country in a second, email full width.
const STANDARD_LAYOUT: { preset: FieldPresetId; row: "a" | "b" | null; span: number }[] = [
  { preset: "emri", row: "a", span: 6 },
  { preset: "mbiemri", row: "a", span: 6 },
  { preset: "phone", row: "b", span: 6 },
  { preset: "country", row: "b", span: 6 },
  { preset: "email", row: null, span: 12 },
];

// Adds the five standard fields in one step. Returns null when any of them is already in the form,
// so the action never creates a duplicate profile key (q10, q11).
export function standardGroup(existing: DraftField[]): DraftField[] | null {
  if (STANDARD_LAYOUT.some(({ preset }) => presetInUse(existing, preset))) return null;
  const rowKeys = { a: newRowKey(), b: newRowKey() };
  const built: DraftField[] = [];
  for (const { preset, row, span } of STANDARD_LAYOUT) {
    const field = newPresetField(preset, [...existing, ...built]);
    built.push({ ...field, row_key: row ? rowKeys[row] : "", col_span: span });
  }
  return built;
}

function normalizeOption(o: DraftOption) {
  return {
    ...o,
    price_delta: normalizeMoney(o.price_delta),
    price_multiplier: normalizeMultiplier(o.price_multiplier),
    duration_days: o.duration_days?.trim() || null,
  };
}

function optionKey(o: {
  value: string;
  label: string;
  price_delta?: string | null;
  price_multiplier?: string | null;
  duration_days?: string | number | null;
}) {
  return `${o.value.trim()}|${o.label.trim()}|${o.price_delta ?? ""}|${o.price_multiplier ?? ""}|${o.duration_days ?? ""}`;
}
