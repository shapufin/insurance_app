import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { components } from "../../types/api";
import {
  SubmissionFieldValue,
  isSignatureImage,
  signatureImageSource,
  submissionFieldRows,
} from "./SubmissionFieldValue";

type FieldValueOut = components["schemas"]["FieldValueOut"];

const SIGNATURE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function field(overrides: Partial<FieldValueOut>): FieldValueOut {
  return {
    key: "f",
    label: "Field",
    field_type: "text",
    value: "",
    display_value: "",
    ...overrides,
  };
}

describe("submissionFieldRows", () => {
  it("prefers field_values so answers show under their field labels", () => {
    const rows = submissionFieldRows({
      values: { emri: "Arben" },
      field_values: [field({ key: "emri", label: "Emri", value: "Arben", display_value: "Arben" })],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("Emri");
  });

  it("falls back to raw values keyed by field key when field_values is absent", () => {
    const rows = submissionFieldRows({ values: { emri: "Arben" } });

    expect(rows[0].label).toBe("emri");
    expect(rows[0].display_value).toBe("Arben");
  });
});

describe("signature answers", () => {
  it("detects a signature field whose value is an image data URL", () => {
    const sig = field({ field_type: "signature", value: SIGNATURE_PNG });

    expect(isSignatureImage(sig)).toBe(true);
    expect(signatureImageSource(sig)).toBe(SIGNATURE_PNG);
  });

  it("does not treat a typed signature name or a non-signature image as a signature image", () => {
    expect(isSignatureImage(field({ field_type: "signature", value: "Arben H." }))).toBe(false);
    expect(isSignatureImage(field({ field_type: "text", value: SIGNATURE_PNG }))).toBe(false);
  });

  it("renders a signature image as an img with alt text, never raw text", () => {
    const html = renderToStaticMarkup(
      createElement(SubmissionFieldValue, {
        field: field({ field_type: "signature", value: SIGNATURE_PNG, display_value: SIGNATURE_PNG }),
        empty: "Pa vlerë",
        signatureAlt: "Nënshkrimi i dorëzuar",
      }),
    );

    expect(html).toContain("<img");
    expect(html).toContain('alt="Nënshkrimi i dorëzuar"');
    expect(html).toContain(SIGNATURE_PNG);
    // The raw data URL must not leak as text content.
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).not.toContain("data:image/");
  });

  it("renders a typed signature name and ordinary values as text", () => {
    const typed = renderToStaticMarkup(
      createElement(SubmissionFieldValue, {
        field: field({ field_type: "signature", value: "Arben H.", display_value: "Arben H." }),
        empty: "Pa vlerë",
        signatureAlt: "Nënshkrimi i dorëzuar",
      }),
    );
    const plain = renderToStaticMarkup(
      createElement(SubmissionFieldValue, {
        field: field({ value: "Tiranë", display_value: "Tiranë" }),
        empty: "Pa vlerë",
        signatureAlt: "Nënshkrimi i dorëzuar",
      }),
    );

    expect(typed).toContain("Arben H.");
    expect(typed).not.toContain("<img");
    expect(plain).toContain("Tiranë");
  });
});
