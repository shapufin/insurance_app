import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./Tabs";

describe("SegmentedControl", () => {
  it("exposes selected filters as pressed buttons rather than tabs without panels", () => {
    const html = renderToStaticMarkup(
      createElement(SegmentedControl, {
        label: "Status",
        value: "all",
        onValueChange: vi.fn(),
        options: [
          { value: "all", label: "All (4)" },
          { value: "pending", label: "Under review (2)" },
        ],
      }),
    );

    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Status"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('role="tab"');
    expect(html).not.toContain("aria-controls=");
    expect(html).toContain("py-1.5");
    expect(html).toContain("transition-colors");
  });
});
