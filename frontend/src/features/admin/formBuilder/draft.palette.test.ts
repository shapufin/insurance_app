import { describe, expect, it } from "vitest";
import {
  FIELD_TYPES,
  PALETTE_TYPES,
  appendField,
  newField,
  type DraftField,
} from "./draft";

const typesOf = (fields: DraftField[]) => fields.map((field) => field.field_type);

describe("field palette", () => {
  it("offers the country, phone and signature types", () => {
    expect(PALETTE_TYPES).toEqual(expect.arrayContaining(["country", "phone", "signature"]));
  });

  it("offers every field type the builder can hold", () => {
    expect([...PALETTE_TYPES].sort()).toEqual([...FIELD_TYPES].sort());
  });

  it("has no duplicate entries", () => {
    expect(new Set(PALETTE_TYPES).size).toBe(PALETTE_TYPES.length);
  });
});

describe("appending from the palette", () => {
  it("appends a country field after the fields already on the canvas", () => {
    const existing = [newField("text", "Emri")];
    const country = newField("country", "Shteti");

    const next = appendField(existing, country);

    expect(typesOf(next)).toEqual(["text", "country"]);
    expect(next).toHaveLength(2);
    expect(next[1]).toBe(country);
    expect(next[1].field_type).toBe("country");
    expect(next[1].col_span).toBe(12);
  });

  it("leaves the previous canvas untouched", () => {
    const existing = [newField("text", "Emri")];

    appendField(existing, newField("country", "Shteti"));

    expect(existing).toHaveLength(1);
    expect(existing[0].field_type).toBe("text");
  });

  it("keeps order when the palette appends one after another", () => {
    let fields: DraftField[] = [];
    fields = appendField(fields, newField("phone", "Telefon"));
    fields = appendField(fields, newField("signature", "Nenshkrimi"));

    expect(typesOf(fields)).toEqual(["phone", "signature"]);
  });
});
