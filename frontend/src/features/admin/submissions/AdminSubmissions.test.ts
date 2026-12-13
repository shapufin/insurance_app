import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { quotePdfUrl } from "../../submissions/quotePdf";
import { ReviewPdfCertificate } from "./ReviewPdfCertificate";

describe("quote PDF link", () => {
  it("points at the submission's server-rendered PDF", () => {
    expect(quotePdfUrl(7, "en")).toBe("/api/submissions/7/quote.pdf?locale=en");
  });
});

describe("review PDF certificate", () => {
  it("previews the authoritative server PDF for the selected submission", () => {
    const qc = new QueryClient();
    const row: Parameters<typeof ReviewPdfCertificate>[0]["row"] = {
      id: 12,
      reference_code: "VC-TEST-012",
      form_key: "travel-cover",
      form_title: "Travel Cover",
      schema_version_id: 2,
      schema_version: 2,
      owner_id: 3,
      owner_name: "Elira Berisha",
      owner_email: "elira@example.test",
      status: "pending",
      values: { full_name: "Elira Berisha" },
      calculated_price: "240.00",
      price_breakdown: [{ kind: "base", label: "Base", selection: "Included", amount: "240.00" }],
      admin_notes: "",
      created_at: "2026-12-02T20:35:00Z",
    };

    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(ReviewPdfCertificate, { row }),
      ),
    );

    expect(html).toContain('title="Pamja e ofertës PDF - VC-TEST-012"');
    expect(html).toContain('src="/api/submissions/12/quote.pdf?inline=1&amp;locale=sq"');
  });
});
