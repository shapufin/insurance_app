import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Combobox } from "./Combobox";

const baseProps = {
  value: "travel",
  selectedLabel: "Travel cover",
  options: [{ value: "travel", label: "Travel cover" }],
  onSearchChange: vi.fn(),
  onSelect: vi.fn(),
  placeholder: "Switch form",
  searchPlaceholder: "Search forms",
  emptyText: "No form matches.",
};

describe("Combobox", () => {
  it("renders the combobox contract on the input", () => {
    const html = renderToStaticMarkup(createElement(Combobox, { ...baseProps, label: "Form", labelSrOnly: true }));

    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain("aria-labelledby=");
    expect(html).toContain('placeholder="Switch form"');
    expect(html).toContain('value="Travel cover"');
    expect(html).toMatch(/class="[^"]*\bsr-only\b[^"]*"/);
  });

  it("marks a disabled trigger", () => {
    const html = renderToStaticMarkup(
      createElement(Combobox, { ...baseProps, label: "Form", disabled: true }),
    );

    expect(html).toContain("disabled");
  });
});
