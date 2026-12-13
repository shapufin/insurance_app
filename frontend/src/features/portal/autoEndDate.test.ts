import { describe, expect, it } from "vitest";
import { addDays, autoEndDate, durationForSelection } from "./autoEndDate";

describe("addDays", () => {
  it("crosses months and years on the calendar", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
  });

  it("handles a leap day", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("rejects a malformed date", () => {
    expect(addDays("", 3)).toBe("");
    expect(addDays("12/12/2026", 3)).toBe("");
  });
});

describe("durationForSelection", () => {
  const fields = [
    {
      field_key: "paketa",
      options: [
        { value: "basic", duration_days: 5 },
        { value: "plus", duration_days: "10" },
        { value: "none" },
      ],
    },
  ];

  it("reads the selected option's duration", () => {
    expect(durationForSelection(fields, "paketa", "basic")).toBe(5);
    expect(durationForSelection(fields, "paketa", "plus")).toBe(10);
    expect(durationForSelection(fields, "paketa", "none")).toBe(0);
    expect(durationForSelection(fields, "paketa", "")).toBe(0);
  });

  it("returns zero for an unknown source", () => {
    expect(durationForSelection(fields, "missing", "basic")).toBe(0);
    expect(durationForSelection(fields, "", "basic")).toBe(0);
  });
});

describe("autoEndDate", () => {
  it("counts the start day inside the duration", () => {
    // A 5 day package starting on the 15th covers 15, 16, 17, 18 and 19.
    expect(autoEndDate("2026-12-15", 5)).toBe("2026-12-19");
  });

  it("returns nothing without both inputs", () => {
    expect(autoEndDate("", 5)).toBe("");
    expect(autoEndDate("2026-12-15", 0)).toBe("");
  });
});
