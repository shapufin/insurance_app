import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { AuthProvider } from "../auth/AuthProvider";
import { ProfilePage } from "./ProfilePage";

// Render tests run in the node environment: react-dom/server renders the tree
// once with no effects, so seeded query data is the only way to reach the
// loaded state. ProfilePage calls useBlocker, so it needs a data router.

const user = {
  id: 7,
  email: "client@example.com",
  full_name: "Era Demir",
  first_name: "Era",
  last_name: "Demir",
  phone: "+355 69 000 0000",
  country: "Albania",
  role: "user",
};

function renderPage(): string {
  const client = new QueryClient();
  client.setQueryData(queryKeys.me, user);
  const router = createMemoryRouter([{ path: "/", element: createElement(ProfilePage) }], {
    initialEntries: ["/"],
  });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(AuthProvider, null, createElement(RouterProvider, { router })),
    ),
  );
}

describe("portal profile page", () => {
  it("renders the heading and the four-field identity card", () => {
    const html = renderPage();
    expect(html).toContain(sq.profile.title);
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    expect(html).toContain('name="first_name"');
    expect(html).toContain('name="last_name"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="phone"');
    expect(html).toContain("client@example.com");
    expect(html).toContain(sq.profile.save_btn);
  });
});
