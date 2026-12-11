import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../../../lib/queryKeys";
import { AnalyticsPage } from "./OverviewPages";

// Render tests run in the node environment: react-dom/server renders the tree
// once with no effects, so seeded query data is the only way to reach the
// loaded state. No fetch fires because effects never run.

const submissions = [
  {
    id: 1,
    reference_code: "REF-001",
    status: "pending",
    calculated_price: "120.50",
    owner_name: "Elira Hoxha",
    owner_email: "elira@example.test",
    form_title: "Travel",
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    reference_code: "REF-002",
    status: "approved",
    calculated_price: "80.00",
    owner_name: "Ardit Krasniqi",
    owner_email: "ardit@example.test",
    form_title: "Home",
    created_at: new Date().toISOString(),
  },
  {
    id: 3,
    reference_code: "REF-003",
    status: "rejected",
    calculated_price: "45.25",
    owner_name: "Mira Berisha",
    owner_email: "mira@example.test",
    form_title: "Travel",
    created_at: new Date().toISOString(),
  },
];

const emailLogs = [
  {
    id: 11,
    submission_id: 1,
    recipient_email: "client@example.com",
    recipient_role: "client",
    template_key: "submission_received",
    subject: "We received your application",
    status: "sent",
    created_at: new Date().toISOString(),
  },
];

function makeClient(subs: unknown[] = submissions) {
  const client = new QueryClient();
  client.setQueryData(queryKeys.adminRecent, subs);
  client.setQueryData(queryKeys.adminUsers, { total_count: 7 });
  client.setQueryData(queryKeys.adminEmailLogs, emailLogs);
  client.setQueryData(queryKeys.siteConfig, { currency_code: "EUR" });
  return client;
}

function renderPage(page: ReactElement, subs: unknown[] = submissions): string {
  const client = makeClient(subs);
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, page),
    ),
  );
}

describe("admin analytics page", () => {
  it("renders one heading, the four KPI cells, the queue and the deliveries", () => {
    const html = renderPage(createElement(AnalyticsPage));
    expect(html).toContain("Analitika operative");
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    expect(html).toContain("Primi total");
    expect(html).toContain("Shkalla e miratimit");
    expect(html).toContain("Përdorues të regjistruar");
    expect(html).toContain("REF-001");
    expect(html).toContain("client@example.com");
    expect(html).toContain("14D");
    expect(html).toContain("30D");
  });

  it("renders the empty state when there are no submissions", () => {
    const html = renderPage(createElement(AnalyticsPage), []);
    expect(html).toContain("Pa të dhëna për të llogaritur.");
  });
});
