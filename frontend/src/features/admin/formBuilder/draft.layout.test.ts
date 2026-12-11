import { describe, expect, it } from "vitest";
import {
  addToRow,
  dividerIndices,
  rowGroups,
  rowUsedSpan,
  type DraftField,
} from "./draft";

// Field fixtures keyed by a short name so each assertion reads as a layout, not as ids.
function f(uid: string, rowKey = "", colSpan = 12): DraftField {
  return {
    uid,
    id: null,
    field_key: uid,
    label: uid,
    field_type: "text",
    required: false,
    is_active: true,
    row_key: rowKey,
    col_span: colSpan,
    price_delta: null,
    options: [],
  };
}

const uids = (list: DraftField[]) => list.map((x) => x.uid);

describe("insert dividers", () => {
  it("renders one divider per boundary for standalone fields", () => {
    const fields = [f("a"), f("b"), f("c")];
    expect(dividerIndices(fields)).toEqual([0, 1, 2, 3]);
  });

  it("never repeats a divider index, so no duplicate DOM ids", () => {
    const fields = [f("a"), f("b", "r1", 6), f("c", "r1", 6), f("d")];
    const indices = dividerIndices(fields);
    expect(new Set(indices).size).toBe(indices.length);
    expect(indices).toEqual([0, 1, 3, 4]);
  });

  it("groups contiguous fields that share a row_key", () => {
    const fields = [f("a"), f("b", "r1", 6), f("c", "r1", 6), f("d")];
    expect(rowGroups(fields)).toEqual([
      { key: "", start: 0, end: 0 },
      { key: "r1", start: 1, end: 2 },
      { key: "", start: 3, end: 3 },
    ]);
  });
});

describe("add to a half-width row", () => {
  it("fills the empty half so the row reaches 12/12", () => {
    const fields = [f("a", "r1", 6)];
    const next = addToRow(fields, "r1", f("new"));
    expect(next).not.toBeNull();
    expect(uids(next!)).toEqual(["a", "new"]);
    expect(next![1].row_key).toBe("r1");
    expect(next![1].col_span).toBe(6);
    expect(rowUsedSpan(next!, "r1")).toBe(12);
  });

  it("refuses to add to a full row", () => {
    const fields = [f("a", "r1", 6), f("b", "r1", 6)];
    expect(addToRow(fields, "r1", f("new"))).toBeNull();
  });

  it("keeps the new field inside the row, after its last member", () => {
    const fields = [f("a", "r1", 4), f("b", "r1", 4), f("c")];
    const next = addToRow(fields, "r1", f("new"))!;
    expect(rowGroups(next)).toEqual([
      { key: "r1", start: 0, end: 2 },
      { key: "", start: 3, end: 3 },
    ]);
  });

  it("does nothing for an unknown row", () => {
    expect(addToRow([f("a")], "missing", f("new"))).toBeNull();
  });
});
