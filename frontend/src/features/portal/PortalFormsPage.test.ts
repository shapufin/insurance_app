import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { queryKeys } from "../../lib/queryKeys";
import { describe, expect, it } from "vitest";
import { FormsCatalogue, type CatalogueForm } from "./PortalFormsPage";

// Render test in the node environment: react-dom/server renders once with no
// effects, so the catalogue is checked from its rendered markup only.

const published: CatalogueForm = {
  key: "client-intake",
  title: "Client Intake",
  description: "Basic details for a new client",
  base_fee: "12.00",
  field_count: 4,
  latest_version: 2,
  published_at: new Date().toISOString(),
  retired_at: null,
} as unknown as CatalogueForm;

const retired: CatalogueForm = {
  key: "old-quote",
  title: "Retired Quote Form",
  description: "No longer accepting submissions",
  latest_version: 1,
  published_at: new Date().toISOString(),
  retired_at: new Date().toISOString(),
} as unknown as CatalogueForm;

function renderCatalogue(forms: CatalogueForm[]): string {
  const client = new QueryClient();
  client.setQueryData(queryKeys.siteConfig, { currency_code: "EUR" });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, createElement(FormsCatalogue, { forms })),
    ),
  );
}

describe("portal forms catalogue", () => {
  it("shows a published form", () => {
    const html = renderCatalogue([published]);
    expect(html).toContain("Client Intake");
    expect(html).toContain("4 fusha");
    expect(html).toContain("12,00");
    expect(html).not.toContain(">client-intake<");
    expect(html).not.toContain("Available");
  });

  it("never shows a retired form", () => {
    const html = renderCatalogue([published, retired]);
    expect(html).toContain("Client Intake");
    expect(html).not.toContain("Retired Quote Form");
    expect(html).not.toContain("old-quote");
  });
});
