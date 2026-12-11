import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KpiStrip } from "./KpiStrip";

describe("KpiStrip", () => {
  it("uses the mockup's 14px surface radius", () => {
    const html = renderToStaticMarkup(
      createElement(KpiStrip, { items: [{ label: "Total", value: "€100" }] }),
    );

    expect(html).toContain("rounded-xl");
  });
});
