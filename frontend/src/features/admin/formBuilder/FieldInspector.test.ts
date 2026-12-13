import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sq } from "../../../lib/messages";
import { FieldInspector } from "./FieldInspector";
import type { DraftField } from "./draft";

const field: DraftField = {
  uid: "u1",
  id: null,
  field_key: "emri",
  label: "Emri",
  field_type: "text",
  required: false,
  is_active: true,
  row_key: "",
  col_span: 12,
  price_delta: null,
  options: [],
  config: { helper_text: "Ndihmë për emrin" },
  translations: { en: { label: "Name", helper_text: "Help for the name" } },
  visibility_rule: null,
  pricing_rule: null,
};

const noop = () => {};

describe("FieldInspector", () => {
  it("opens on the properties tab with the SQ label, EN label and both helper texts", () => {
    const html = renderToStaticMarkup(
      createElement(FieldInspector, {
        field,
        error: undefined,
        onPatch: noop,
        availableFields: [field],
        onTypeChange: noop,
        onOptionPatch: noop,
        onOptionAdd: noop,
        onOptionRemove: noop,
      }),
    );

    expect(html).toContain(sq.admin.form.tabProperties);
    expect(html).toContain(sq.admin.form.tabLogic);
    expect(html).toContain(sq.admin.form.labelEn);
    expect(html).toContain(sq.admin.form.helperText);
    expect(html).toContain("Emri");
    expect(html).toContain("Name");
    expect(html).toContain("Ndihmë për emrin");
    expect(html).toContain("Help for the name");
    // Pricing and visibility live on the second tab, not in the properties markup.
    expect(html).not.toContain(sq.admin.form.pricingRule);
  });
});
