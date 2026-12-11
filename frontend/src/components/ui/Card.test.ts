import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card } from "./Card";

describe("Card", () => {
  it("renders the header title as h2 by default", () => {
    const html = renderToStaticMarkup(
      createElement(Card, { header: { title: "Title" }, children: "body" }),
    );
    expect(html).toContain("<h2");
  });

  it("renders the header title at the requested heading level", () => {
    const html = renderToStaticMarkup(
      createElement(Card, { header: { title: "Title" }, headingLevel: 3, children: "body" }),
    );
    expect(html).toContain("<h3");
    expect(html).not.toContain("<h2");
  });
});
