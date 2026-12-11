import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SelectField } from "./SelectField";

describe("SelectField", () => {
  it("can visually hide its label while retaining the trigger name", () => {
    const html = renderToStaticMarkup(
      createElement(SelectField, {
        label: "Form",
        labelSrOnly: true,
        value: "all",
        options: [{ value: "all", label: "All forms" }],
        placeholder: "All forms",
        onChange: vi.fn(),
        triggerClassName: "text-xs",
      }),
    );

    expect(html).toMatch(/class="[^"]*\bsr-only\b[^"]*"/);
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain("text-xs");
    expect(html).not.toContain("shadow-btn-secondary");
  });
});
