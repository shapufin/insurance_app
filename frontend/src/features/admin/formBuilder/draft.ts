import type { components } from "../../../types/api";
import { sq } from "../../../lib/messages";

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
  | "price_tier";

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
};

export type FieldErrorKind =
  | "label"
  | "money"
  | "options"
  | "multiplier"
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
];

export const OPTION_TYPES: FieldType[] = ["select", "radio", "price_tier"];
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
]);

const ALLOWED_OPTION_KEYS = new Set(["value", "label", "price_delta", "price_multiplier"]);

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
    })),
  }));
}

export function newField(type: FieldType, label: string): DraftField {
  return {
    uid: newUid(),
    id: null,
    field_key: null,
    label,
    field_type: type,
    required: false,
    is_active: true,
    row_key: "",
    col_span: 12,
    price_delta: null,
    options: OPTION_TYPES.includes(type)
      ? [
          { value: newUid().slice(0, 12), label: "", price_delta: null, price_multiplier: null },
          { value: newUid().slice(0, 12), label: "", price_delta: null, price_multiplier: null },
        ]
      : [],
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
  };
}

function serializeFields(fields: DraftField[]) {
  return fields.map((f) => ({
    id: f.id,
    field_key: f.field_key,
    label: f.label.trim(),
    field_type: f.field_type,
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
        }))
      : [],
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
  };
}

export function signature(fields: DraftField[], meta?: FormMetaDraft): string {
  return JSON.stringify({
    meta: meta
      ? { title: meta.title.trim(), description: meta.description.trim(), design: meta.design, design_tokens: meta.design_tokens }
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
          })),
        }
      : {}),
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
): { ok: true; fields: DraftField[] } | { ok: false; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: [sq.admin.form.json.parseError] };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, errors: ["Struktura rrënjë duhet të jetë një objekt JSON me çelësin 'fields'."] };
  }
  const extraRoot = Object.keys(parsed).filter((k) => k !== "fields");
  if (extraRoot.length > 0 || !Array.isArray(parsed.fields)) {
    return {
      ok: false,
      errors: [
        extraRoot.length > 0
          ? `Çelësa të palejuar në rrënjë: ${extraRoot.join(", ")}. Lejohet vetëm 'fields'.`
          : "Çelësi 'fields' duhet të jetë një listë fushash.",
      ],
    };
  }
  if (parsed.fields.length > MAX_FIELDS) {
    return { ok: false, errors: [`Maksimumi i lejuar është ${MAX_FIELDS} fusha.`] };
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
    const prefix = `Fusha #${idx + 1}: `;
    if (!isPlainRecord(entry)) {
      errs.push(`${prefix}duhet të jetë objekt JSON.`);
      return;
    }
    const extraKeys = Object.keys(entry).filter((k) => !ALLOWED_FIELD_KEYS.has(k));
    if (extraKeys.length > 0) {
      errs.push(`${prefix}atribute të pambështetura (${extraKeys.join(", ")}).`);
      return;
    }

    const rawType = entry.field_type;
    if (typeof rawType !== "string" || !FIELD_TYPES.includes(rawType as FieldType)) {
      errs.push(`${prefix}lloji '${String(rawType ?? "")}' nuk mbështetet.`);
      return;
    }
    const fieldType = rawType as FieldType;

    if (typeof entry.label !== "string" || entry.label.trim() === "" || entry.label.trim().length > 150) {
      errs.push(`${prefix}etiketa duhet të jetë 1 deri në 150 karaktere.`);
      return;
    }
    const label = entry.label;
    if (deriveClientFieldKey(label) === "") {
      errs.push(`${prefix}etiketa duhet të përmbajë të paktën një shkronjë ose numër.`);
      return;
    }

    let id: number | null = null;
    if (entry.id !== undefined && entry.id !== null) {
      if (typeof entry.id !== "number" || !Number.isInteger(entry.id) || entry.id <= 0) {
        errs.push(`${prefix}'id' duhet të jetë numër i plotë pozitiv ose null.`);
        return;
      }
      if (!savedById.has(entry.id)) {
        errs.push(`${prefix}'id' (${entry.id}) nuk i përket këtij formulari.`);
        return;
      }
      if (seenIds.has(entry.id)) {
        errs.push(`${prefix}'id' (${entry.id}) përsëritet.`);
        return;
      }
      seenIds.add(entry.id);
      id = entry.id;
    }

    let fieldKey: string | null = null;
    if (id !== null) {
      const savedField = savedById.get(id)!;
      if (entry.field_key !== undefined && entry.field_key !== null && entry.field_key !== savedField.field_key) {
        errs.push(`${prefix}çelësi i një fushe ekzistuese ('${savedField.field_key}') nuk mund të ndryshohet.`);
        return;
      }
      fieldKey = savedField.field_key;
    } else if (entry.field_key !== undefined && entry.field_key !== null && entry.field_key !== "") {
      if (typeof entry.field_key !== "string" || !FIELD_KEY_RE.test(entry.field_key)) {
        errs.push(`${prefix}çelësi '${String(entry.field_key)}' nuk është i vlefshëm.`);
        return;
      }
      fieldKey = entry.field_key;
    }

    const effectiveKey = fieldKey ?? deriveClientFieldKey(label);
    if (seenKeys.has(effectiveKey)) {
      errs.push(`${prefix}çelësi '${effectiveKey}' dublikohet.`);
      return;
    }
    seenKeys.add(effectiveKey);

    if (entry.required !== undefined && typeof entry.required !== "boolean") {
      errs.push(`${prefix}'required' duhet të jetë boolean.`);
      return;
    }
    if (entry.is_active !== undefined && typeof entry.is_active !== "boolean") {
      errs.push(`${prefix}'is_active' duhet të jetë boolean.`);
      return;
    }

    let rowKey = "";
    if (entry.row_key !== undefined && entry.row_key !== null && entry.row_key !== "") {
      if (typeof entry.row_key !== "string" || !ROW_KEY_RE.test(entry.row_key.trim().toLowerCase())) {
        errs.push(`${prefix}'row_key' nuk është i vlefshëm.`);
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
        errs.push(`${prefix}'col_span' duhet të jetë numër i plotë nga 1 deri në 12.`);
        return;
      }
      colSpan = entry.col_span;
    }
    if (!rowKey && colSpan !== 12) {
      errs.push(`${prefix}një fushë pa rresht duhet të zërë gjithë gjerësinë.`);
      return;
    }

    let priceDelta: string | null = null;
    if (entry.price_delta !== undefined && entry.price_delta !== null) {
      if (typeof entry.price_delta !== "string" && typeof entry.price_delta !== "number") {
        errs.push(`${prefix}'price_delta' duhet të jetë tekst numerik.`);
        return;
      }
      const rawPrice = String(entry.price_delta);
      if (!isMoneyValid(rawPrice)) {
        errs.push(`${prefix}çmimi '${rawPrice}' nuk është i vlefshëm.`);
        return;
      }
      priceDelta = FIELD_PRICE_TYPES.includes(fieldType) ? rawPrice : null;
    }

    const options: DraftOption[] = [];
    if (OPTION_TYPES.includes(fieldType)) {
      if (!Array.isArray(entry.options) || entry.options.length === 0 || entry.options.length > MAX_OPTIONS) {
        errs.push(`${prefix}duhet të ketë 1 deri në ${MAX_OPTIONS} opsione.`);
        return;
      }
      const seenOptVals = new Set<string>();
      for (const [optIdx, rawOpt] of entry.options.entries()) {
        if (!isPlainRecord(rawOpt)) {
          errs.push(`${prefix}opsioni #${optIdx + 1} duhet të jetë objekt.`);
          return;
        }
        const extraOptKeys = Object.keys(rawOpt).filter((k) => !ALLOWED_OPTION_KEYS.has(k));
        if (extraOptKeys.length > 0) {
          errs.push(`${prefix}opsioni #${optIdx + 1} ka atribute të palejuara (${extraOptKeys.join(", ")}).`);
          return;
        }
        if (typeof rawOpt.value !== "string" || rawOpt.value.trim() === "" || rawOpt.value.trim().length > 80) {
          errs.push(`${prefix}opsioni #${optIdx + 1} duhet të ketë 'value' jo bosh.`);
          return;
        }
        const optVal = rawOpt.value.trim();
        if (seenOptVals.has(optVal)) {
          errs.push(`${prefix}vlera e opsionit '${optVal}' përsëritet.`);
          return;
        }
        seenOptVals.add(optVal);
        if (typeof rawOpt.label !== "string" || rawOpt.label.trim() === "" || rawOpt.label.trim().length > 150) {
          errs.push(`${prefix}opsioni #${optIdx + 1} duhet të ketë 'label' jo bosh.`);
          return;
        }
        const rawDelta =
          rawOpt.price_delta === undefined || rawOpt.price_delta === null
            ? null
            : String(rawOpt.price_delta);
        if (!isMoneyValid(rawDelta)) {
          errs.push(`${prefix}çmimi i opsionit '${optVal}' nuk është i vlefshëm.`);
          return;
        }
        const rawMult =
          rawOpt.price_multiplier === undefined || rawOpt.price_multiplier === null
            ? null
            : String(rawOpt.price_multiplier);
        if (!isMultiplierValid(rawMult)) {
          errs.push(`${prefix}shumëzuesi i opsionit '${optVal}' nuk është i vlefshëm.`);
          return;
        }
        options.push({
          value: optVal,
          label: rawOpt.label,
          price_delta: rawDelta,
          price_multiplier: rawMult,
        });
      }
    } else if (Array.isArray(entry.options) && entry.options.length > 0) {
      errs.push(`${prefix}lloji '${fieldType}' nuk pranon 'options'.`);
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
        errs.push(`Fusha #${idx + 1}: rreshtat me të njëjtin çelës duhet të jenë të njëpasnjëshëm.`);
        break;
      }
      if (f.row_key !== activeKey) {
        if (activeKey) completedRows.add(activeKey);
        activeKey = f.row_key;
        activeSpan = 0;
      }
      activeSpan += f.col_span;
      if (activeSpan > 12) {
        errs.push(`Fusha #${idx + 1}: fushat e një rreshti kalojnë 12 kolona.`);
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
            }))
          : [],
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

function normalizeOption(o: DraftOption) {
  return {
    ...o,
    price_delta: normalizeMoney(o.price_delta),
    price_multiplier: normalizeMultiplier(o.price_multiplier),
  };
}

function optionKey(o: {
  value: string;
  label: string;
  price_delta?: string | null;
  price_multiplier?: string | null;
}) {
  return `${o.value.trim()}|${o.label.trim()}|${o.price_delta ?? ""}|${o.price_multiplier ?? ""}`;
}
