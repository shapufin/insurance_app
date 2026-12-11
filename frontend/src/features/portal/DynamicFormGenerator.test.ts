import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { components } from "../../types/api";
import { sq } from "../../lib/messages";
import { DynamicFormGenerator, isPublishedFieldVisible, type PublishedSchema } from "./DynamicFormGenerator";

// Render test in the node environment: react-dom/server renders once with no
// effects, so each field type is checked from its rendered markup only.

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    login: async () => {
      throw new Error("login is not used in render tests");
    },
    logout: async () => {},
  }),
}));

type Field = components["schemas"]["FieldOut"];

function field(field_type: string, field_key: string, label: string): Field {
  return {
    field_key,
    label,
    field_type,
    required: false,
    position: 0,
    row_key: "r1",
    col_span: 12,
  } as Field;
}

function schemaWith(fields: Field[]): PublishedSchema {
  return {
    form_key: "test-form",
    title: "Test form",
    description: "",
    version: 1,
    design: "classic",
    design_tokens: {},
    schema_version_id: 1,
    fields,
  } as PublishedSchema;
}

function renderForm(fields: Field[]): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(DynamicFormGenerator, {
        schema: schemaWith(fields),
        onValuesChange: () => {},
        onSubmit: () => {},
        submitting: false,
        submitLabel: "Submit",
      }),
    ),
  );
}

describe("DynamicFormGenerator field types", () => {
  it("renders a country field", () => {
    const html = renderForm([field("country", "shteti", "Shteti i banimit")]);
    expect(html).toContain("Shteti i banimit");
    expect(html).toContain("shteti");
  });

  it("renders a phone field", () => {
    const html = renderForm([field("phone", "telefon", "Telefoni")]);
    expect(html).toContain("Telefoni");
    expect(html).toContain('type="tel"');
    expect(html).toContain('name="telefon"');
  });

  it("renders a signature field as a labelled signature pad", () => {
    const html = renderForm([field("signature", "nenshkrimi", "Nënshkrimi")]);
    expect(html).toContain("Nënshkrimi");
    expect(html).toContain("<canvas");
  });

  it("renders date ranges, repeatable groups, and consent controls", () => {
    const range = { ...field("date_range", "dates", "Coverage period"), required: true };
    const group = { ...field("repeatable_group", "people", "People"), config: { children: [{ field_key: "name", label: "Full name" }] } };
    const consent = field("consent", "accept", "I agree");
    const html = renderForm([range, group, consent]);
    expect(html).toContain("Data e fillimit");
    expect(html).toContain("Data e mbarimit");
    expect(html).toContain("Shto person");
    expect(html).toContain("I agree");
  });

  it("evaluates conditional visibility using values from the published schema", () => {
    const conditional = {
      ...field("text", "details", "Details"),
      visibility_rule: { source_field_key: "has_addon", operator: "equals", value: "true" },
    } as Field;
    expect(isPublishedFieldVisible(conditional, { has_addon: true })).toBe(true);
    expect(isPublishedFieldVisible(conditional, { has_addon: false })).toBe(false);
  });
});

describe("Albanian signature label", () => {
  it("is present in the sq messages", () => {
    expect(sq.admin.form.typeNames.signature).toBe("Nënshkrim");
    expect(sq.admin.form.typeHints.signature).toBeTruthy();
  });
});
