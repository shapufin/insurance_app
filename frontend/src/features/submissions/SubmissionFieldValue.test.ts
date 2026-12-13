import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { components } from "../../types/api";
import {
  SubmissionFieldValue,
  isSignatureImage,
  signatureImageSource,
  submissionFieldRows,
  type SubmissionFieldRow,
} from "./SubmissionFieldValue";
import { AnswerList } from "./answers/AnswerList";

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

function answerRow(overrides: Partial<SubmissionFieldRow>): SubmissionFieldRow {
  return {
    key: "field",
    label: "Field",
    field_type: "text",
    display_value: "",
    ...overrides,
  };
}

function renderAnswer(fieldRow: SubmissionFieldRow): string {
  return renderToStaticMarkup(
    createElement(SubmissionFieldValue, {
      field: fieldRow,
      empty: "Pa vlerë",
      signatureAlt: "Nënshkrimi",
    }),
  );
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

  it("keeps attachment sizes in the mapped rows", () => {
    const rows = submissionFieldRows({
      id: 9,
      values: { passport: "token" },
      field_values: [
        field({
          key: "passport",
          label: "Pasaporta",
          field_type: "file_upload",
          value: [],
          display_value: "passport.pdf",
        }),
      ],
      attachments: [{ id: 3, field_key: "passport", name: "passport.pdf", size_bytes: 2048 }],
    });

    expect(rows[0].attachments).toEqual([{ id: 3, name: "passport.pdf", size_bytes: 2048 }]);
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

describe("structured answers", () => {
  it("renders a repeatable group as a labelled table", () => {
    const html = renderAnswer(
      answerRow({
        key: "travelers",
        label: "Udhëtarët shtesë",
        field_type: "repeatable_group",
        value: [{ full_name: "Blerim Krasniqi", passport_no: "XK882019" }],
        config: {
          children: [
            { field_key: "full_name", label: "Full Name" },
            { field_key: "passport_no", label: "Passport No" },
          ],
        },
      }),
    );

    expect(html).toContain("<table");
    expect(html).toContain("Full Name");
    expect(html).toContain("Passport No");
    expect(html).toContain("Blerim Krasniqi");
    expect(html).toContain("XK882019");
    expect(html).not.toContain("Â");
  });

  it("renders an uploaded file with its icon, link and size", () => {
    const html = renderAnswer(
      answerRow({
        key: "passport",
        field_type: "file_upload",
        submission_id: 12,
        attachments: [{ id: 4, name: "passport.pdf", size_bytes: 421888 }],
      }),
    );

    expect(html).toContain('href="/api/submissions/12/attachments/4"');
    expect(html).toContain("passport.pdf");
    expect(html).toContain("412 KB");
    expect(html).toContain("<svg");
  });

  it("renders a date range with an arrow and no dash", () => {
    const html = renderAnswer(
      answerRow({
        field_type: "date_range",
        value: { start: "2026-12-15", end: "2027-03-14" },
      }),
    );

    expect(html).toContain("2026-12-15");
    expect(html).toContain("2027-03-14");
    expect(html).toContain("deri");
    expect(html).not.toContain("–");
  });

  it("states consent as confirmed instead of yes", () => {
    expect(renderAnswer(answerRow({ field_type: "consent", value: true }))).toContain("Konfirmuar");
    expect(renderAnswer(answerRow({ field_type: "consent", value: false }))).toContain("Pa konfirmuar");
  });
});

describe("AnswerList", () => {
  it("renders one bordered surface with divided rows", () => {
    const html = renderToStaticMarkup(
      createElement(AnswerList, {
        rows: [
          answerRow({ label: "Emri", display_value: "Arta" }),
          answerRow({ key: "b", label: "Telefoni", display_value: "044" }),
        ],
        emptyText: "Pa vlerë",
        signatureAlt: "Nënshkrimi",
      }),
    );

    expect(html).toContain("<dl");
    expect(html).toContain("divide-y");
    expect(html).toContain("Emri");
    expect(html).toContain("Arta");
    expect(html).not.toContain("Â");
  });
});
