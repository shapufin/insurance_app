import { describe, expect, it } from "vitest";
import { formOptionsUrl, withCurrentOption } from "./FormSwitcher";

describe("formOptionsUrl", () => {
  it("asks for every form status with the first page", () => {
    const url = new URL(formOptionsUrl(""), "http://localhost");

    expect(url.pathname).toBe("/api/admin/forms");
    expect(url.searchParams.get("status")).toBe("all");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("offset")).toBe("0");
    expect(url.searchParams.has("search")).toBe(false);
  });

  it("trims and encodes the search term", () => {
    const url = new URL(formOptionsUrl("  travel & medical  "), "http://localhost");

    expect(url.searchParams.get("search")).toBe("travel & medical");
  });
});

describe("withCurrentOption", () => {
  const current = { value: "current", label: "Current form" };

  it("puts the current form first when the results do not include it", () => {
    expect(withCurrentOption([{ value: "other", label: "Other" }], current)).toEqual([
      current,
      { value: "other", label: "Other" },
    ]);
  });

  it("does not duplicate the current form when the results include it", () => {
    const options = [{ value: "current", label: "Current form", meta: "Draft" }];

    expect(withCurrentOption(options, current)).toBe(options);
  });
});
