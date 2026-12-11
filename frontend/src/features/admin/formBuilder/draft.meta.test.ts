import { describe, expect, it } from "vitest";
import { metaFromDetail, signature, type FormMetaDraft } from "./draft";

// Regression for audit C1: a successful save must keep base fee, translations
// and pricing version, otherwise the next save writes 0.00, {} and 1 over them.
describe("metaFromDetail", () => {
  const detail = {
    title: "Shtëpi",
    description: "Përshkrim",
    design: "classic",
    design_tokens: { surface: "paper", accent: "teal", density: "comfortable", corners: "soft" },
    base_fee: "12.50",
    pricing_version: 2,
    translations: { en: { title: "Home" } },
  } as const;

  it("carries pricing and translations from the server detail", () => {
    const meta: FormMetaDraft = metaFromDetail(detail as never);
    expect(meta.base_fee).toBe("12.50");
    expect(meta.pricing_version).toBe(2);
    expect(meta.translations).toEqual({ en: { title: "Home" } });
  });

  it("round-trips without making the draft look unsaved", () => {
    const meta = metaFromDetail(detail as never);
    const again = metaFromDetail(detail as never);
    expect(signature([], meta)).toBe(signature([], again));
  });
});
