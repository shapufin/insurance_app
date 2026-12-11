import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./PageHeader";

describe("PageHeader", () => {
  it("keeps the title and description on the mockup's compact 4px rhythm", () => {
    const html = renderToStaticMarkup(
      createElement(PageHeader, { title: "Forms", description: "Choose a form" }),
    );

    expect(html).toContain("flex min-w-0 flex-col gap-1");
  });
});
