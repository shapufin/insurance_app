import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { queryKeys } from "../../lib/queryKeys";
import { AuthProvider } from "../auth/AuthProvider";
import { isPriced, SubmissionsListPage } from "./SubmissionsPages";

// The quote PDF is only offered once the submission has a positive stored price.

describe("isPriced", () => {
  it("treats a positive stored price as priced", () => {
    expect(isPriced("120.50")).toBe(true);
    expect(isPriced("0.01")).toBe(true);
  });

  it("treats a missing or zero price as unpriced", () => {
    expect(isPriced(null)).toBe(false);
    expect(isPriced(undefined)).toBe(false);
    expect(isPriced("")).toBe(false);
    expect(isPriced("0.00")).toBe(false);
  });

  it("treats a non-numeric price as unpriced", () => {
    expect(isPriced("n/a")).toBe(false);
  });
});

describe("submissions list page", () => {
  it("explains status tracking and PDF access in its page header", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.me, {
      id: 7,
      email: "client@example.com",
      full_name: "Era Demir",
      first_name: "Era",
      last_name: "Demir",
      phone: "",
      country: "",
      role: "user",
    });
    client.setQueryData(queryKeys.siteConfig, { currency_code: "EUR" });
    client.setQueryData(queryKeys.submissionsPage("own", 1), [
      {
        id: 9,
        reference_code: "REF-009",
        status: "pending",
        owner_id: 7,
        owner_email: "client@example.com",
        owner_name: "Era Demir",
        form_key: "travel",
        form_title: "Travel & Medical Shield",
        schema_version_id: 3,
        schema_version: 2,
        calculated_price: "120.00",
        price_breakdown: [],
        values: {},
        created_at: new Date("2026-12-01T10:00:00Z").toISOString(),
      },
    ]);

    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          AuthProvider,
          null,
          createElement(MemoryRouter, null, createElement(SubmissionsListPage)),
        ),
      ),
    );

    expect(html).toContain("Ndiqni statusin e shqyrtimit dhe hapni certifikatat PDF");
    expect(html).toContain("Produkti");
    expect(html).toContain("Travel &amp; Medical Shield");
    expect(html).toContain(">Dorëzuar</th>");
    expect(html).toContain("lucide-file-text size-4");
    expect(html).toContain("PDF i ofertës");
    expect(html).toContain("lucide-printer size-3.5");
    expect((html.match(/\/api\/submissions\/9\/quote\.pdf/g) ?? []).length).toBe(2);
    expect(html).toContain("divide-y divide-border text-sm");
  });
});
