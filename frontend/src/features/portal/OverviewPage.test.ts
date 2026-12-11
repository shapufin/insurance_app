import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../../lib/queryKeys";
import { AuthProvider } from "../auth/AuthProvider";
import { OverviewPage } from "./OverviewPage";

// Render tests run in the node environment: react-dom/server renders the tree
// once with no effects, so seeded query data is the only way to reach the
// loaded state. No fetch fires because effects never run.

const user = {
  id: 7,
  email: "client@example.com",
  full_name: "Era Demir",
  first_name: "Era",
  last_name: "Demir",
  phone: "",
  country: "",
  role: "user",
};

const submissions = [
  {
    id: 1,
    reference_code: "REF-001",
    status: "pending",
    calculated_price: "120.50",
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    reference_code: "REF-002",
    status: "approved",
    calculated_price: "80.00",
    created_at: new Date().toISOString(),
  },
];

function renderPage(rows: unknown[] = submissions): string {
  const client = new QueryClient();
  client.setQueryData(queryKeys.me, user);
  client.setQueryData(queryKeys.submissions("own"), rows);
  client.setQueryData(queryKeys.siteConfig, { currency_code: "EUR" });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(AuthProvider, null, createElement(MemoryRouter, null, createElement(OverviewPage))),
    ),
  );
}

describe("portal overview page", () => {
  it("keeps the mockup's compact three KPI and section rhythm", () => {
    const html = renderPage();
    expect(html).toContain("gap-6");
    expect(html).toContain("lg:grid-cols-3");
    expect(html).not.toContain("Të gjitha kërkesat e regjistruara");
  });

  it("renders the welcome hero, KPIs, charts and recent activity", () => {
    const html = renderPage();
    expect(html).toContain("Mirë se u kthyet,");
    expect(html).toContain("Era");
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    expect(html).toContain("REF-001");
    expect(html).toContain("Aplikimet e mia");
    expect(html).toContain("Veprimtaria e fundit");
  });

  it("renders the empty state when there are no submissions", () => {
    const html = renderPage([]);
    expect(html).toContain("Ende nuk keni dërguar asnjë aplikim sigurimi");
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
  });
});
