import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sq } from "../../lib/messages";
import { Table, TBody, Td, Th, Tr } from "./Table";

describe("Table", () => {
  it("makes the scroll wrapper keyboard focusable with an accessible name", () => {
    const html = renderToStaticMarkup(
      createElement(
        Table,
        null,
        createElement(TBody, null, createElement(Tr, null, createElement(Td, null, "x"))),
      ),
    );

    expect(html).toContain('tabindex="0"');
    expect(html).toContain('role="region"');
    expect(html).toContain(`aria-label="${sq.table.scrollRegion}"`);
    expect(html).toContain("focus-visible:outline-focus-ring");
  });

  it("uses the mockup table header weight, spacing, and surface", () => {
    const html = renderToStaticMarkup(createElement(Th, null, "Reference"));

    expect(html).toContain("px-5");
    expect(html).toContain("py-3");
    expect(html).toContain("font-bold");
    expect(html).toContain("bg-transparent");
  });

  it("uses compact mockup body text and spacing", () => {
    const html = renderToStaticMarkup(createElement(Td, null, "VC-123"));

    expect(html).toContain("px-5");
    expect(html).toContain("py-table-cell-y");
    expect(html).toContain("text-xs");
  });
});
