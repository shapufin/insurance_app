import { describe, expect, it } from "vitest";
import { parseDraftJson } from "./draft";
import { en } from "../../../lib/messages.en";
import { sq } from "../../../lib/messages";

const json = (fields: unknown[]) => JSON.stringify({ fields });

describe("draft JSON import messages follow the active language", () => {
  it("reports an invalid root in English when the English catalogue is passed", () => {
    const result = parseDraftJson("[]", [], [], en.admin.form.json);
    expect(result).toEqual({ ok: false, errors: ["The root must be a JSON object with a 'fields' key."] });
  });

  it("prefixes a field error with its number in each language", () => {
    const text = json([{ label: "", field_type: "text" }]);
    expect(parseDraftJson(text, [], [], en.admin.form.json)).toEqual({
      ok: false,
      errors: ["Field #1: the label must be 1 to 150 characters."],
    });
    expect(parseDraftJson(text, [], [], sq.admin.form.json)).toEqual({
      ok: false,
      errors: ["Fusha #1: etiketa duhet të jetë 1 deri në 150 karaktere."],
    });
  });

  it("names the offending value in the message", () => {
    const text = json([{ label: "Mbiemri", field_type: "select", options: [] }]);
    const result = parseDraftJson(text, [], [], en.admin.form.json);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toBe("Field #1: must have 1 to 100 options.");
  });

  it("accepts a valid import", () => {
    const text = json([{ label: "Emri", field_type: "text", required: true }]);
    const result = parseDraftJson(text, [], [], en.admin.form.json);
    expect(result.ok).toBe(true);
  });

  it("round trips the versioned mockup field rules and per-day option pricing", () => {
    const text = json([{
      label: "Travel dates",
      field_type: "date_range",
      config: { max_days: 30 },
      translations: { sq: { label: "Datat e udhëtimit" } },
      visibility_rule: { source_field_key: "insured", operator: "equals", value: "true" },
      pricing_rule: { mode: "per_day_flat", amount: "2.50" },
    }]);
    const result = parseDraftJson(text, [], [], en.admin.form.json);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.fields[0]).toMatchObject({
        config: { max_days: 30 },
        translations: { sq: { label: "Datat e udhëtimit" } },
        visibility_rule: { source_field_key: "insured", operator: "equals", value: "true" },
        pricing_rule: { mode: "per_day_flat", amount: "2.50" },
      });
    }
  });
});
