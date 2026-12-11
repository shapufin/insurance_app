import { describe, expect, it } from "vitest";
import {
  PALETTE_TYPES,
  newField,
  newPresetField,
  presetInUse,
  profileLinkFor,
  rowGroups,
  standardGroup,
  type DraftField,
} from "./draft";

describe("standard group (q10)", () => {
  it("adds five fields in the q13 layout: name|surname, phone|country, email full width", () => {
    const group = standardGroup([])!;
    expect(group.map((f) => f.field_key)).toEqual(["emri", "mbiemri", "telefon", "shteti", "email"]);
    expect(group.map((f) => f.col_span)).toEqual([6, 6, 6, 6, 12]);
    expect(rowGroups(group)).toEqual([
      { key: group[0].row_key, start: 0, end: 1 },
      { key: group[2].row_key, start: 2, end: 3 },
      { key: "", start: 4, end: 4 },
    ]);
    expect(group[0].row_key).not.toBe(group[2].row_key);
  });

  it("refuses when any standard field is already in the form (no duplicate profile key)", () => {
    const existing = [newPresetField("email")];
    expect(standardGroup(existing)).toBeNull();
  });

  it("never produces a duplicate field_key inside the group", () => {
    const group = standardGroup([])!;
    const keys = group.map((f) => f.field_key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("one profile field per form (q11, q16)", () => {
  it("links each preset key and type to its profile value", () => {
    expect(profileLinkFor(newPresetField("emri"))).toBe("emri");
    expect(profileLinkFor(newPresetField("mbiemri"))).toBe("mbiemri");
    expect(profileLinkFor(newPresetField("email"))).toBe("email");
    expect(profileLinkFor(newPresetField("phone"))).toBe("phone");
    expect(profileLinkFor(newPresetField("country"))).toBe("country");
  });

  it("does not link a plain field that only shares a label", () => {
    const plain: DraftField = { ...newField("text", "Email"), field_key: "email_extra" };
    expect(profileLinkFor(plain)).toBeNull();
  });

  it("a legacy text field with the phone key is not prefilled, so it is not linked", () => {
    const legacy: DraftField = { ...newField("text", "Telefon"), field_key: "telefon" };
    expect(profileLinkFor(legacy)).toBeNull();
  });

  it("reports a preset as in use once its key is in the form", () => {
    expect(presetInUse([], "email")).toBe(false);
    expect(presetInUse([newPresetField("email")], "email")).toBe(true);
  });

  it("palette offers every field type, including the profile and signature types", () => {
    expect(PALETTE_TYPES).toEqual([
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
    ]);
  });
});
