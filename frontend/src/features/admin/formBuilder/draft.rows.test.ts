import { describe, expect, it } from "vitest";
import {
  detachFromRow,
  dissolveRow,
  duplicateInPlace,
  foldText,
  joinFieldToRow,
  joinWithNext,
  moveFieldTo,
  moveRowTo,
  rowGroups,
  rowLeftSpan,
  rowOrdinal,
  rowSpanFor,
  validate,
  type DraftField,
} from "./draft";

function f(uid: string, rowKey = "", colSpan = 12, extra: Partial<DraftField> = {}): DraftField {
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
    ...extra,
  };
}

// One line per layout: "a r1:b/6 r1:c/6 d".
const layout = (list: DraftField[]) =>
  list.map((x) => (x.row_key ? `${x.row_key}:${x.uid}/${x.col_span}` : x.uid)).join(" ");

describe("batch 1 regressions", () => {
  it("numbers rows by rows, not by every group above them", () => {
    const fields = [f("a"), f("b", "r1", 6), f("c"), f("d", "r2", 6)];
    expect(rowOrdinal(fields, "r1")).toBe(1);
    expect(rowOrdinal(fields, "r2")).toBe(2);
  });

  it("folds Albanian diacritics so plain typing matches", () => {
    expect(foldText("Tekst i shkurtër")).toContain(foldText("SHKURTER"));
    expect(foldText("Çmimi")).toBe("cmimi");
  });
});

describe("row keys are compared the way validation reads them", () => {
  it("groups members whose keys differ only in case or padding", () => {
    expect(rowGroups([f("a", "R1", 6), f("b", " r1 ", 6)])).toHaveLength(1);
    expect(rowLeftSpan([f("a", "R1", 6)], "r1")).toBe(6);
  });
});

describe("joinFieldToRow", () => {
  it("shrinks a full-width field to the room left", () => {
    const next = joinFieldToRow([f("a", "r1", 6), f("b")], "b", "r1")!;
    expect(layout(next)).toBe("r1:a/6 r1:b/6");
  });

  it("keeps a narrower span and joins a 4 + 4 row", () => {
    const next = joinFieldToRow([f("a", "r1", 4), f("b", "r1", 4), f("c")], "c", "r1")!;
    expect(layout(next)).toBe("r1:a/4 r1:b/4 r1:c/4");
  });

  it("refuses a full row, including three thirds", () => {
    expect(joinFieldToRow([f("a", "r1", 6), f("b", "r1", 6), f("c")], "c", "r1")).toBeNull();
    const thirds = [f("a", "r1", 4), f("b", "r1", 4), f("c", "r1", 4), f("d")];
    expect(joinFieldToRow(thirds, "d", "r1")).toBeNull();
  });

  it("refuses its own row and an unknown field or row", () => {
    const fields = [f("a", "r1", 6), f("b")];
    expect(joinFieldToRow(fields, "a", "r1")).toBeNull();
    expect(joinFieldToRow(fields, "zz", "r1")).toBeNull();
    expect(joinFieldToRow(fields, "b", "zz")).toBeNull();
  });

  it("moves across rows and widens the lone survivor", () => {
    const fields = [f("a", "r1", 6), f("b", "r1", 6), f("c"), f("d", "r2", 6)];
    expect(layout(joinFieldToRow(fields, "b", "r2")!)).toBe("a c r2:d/6 r2:b/6");
  });

  it("counts inactive members toward the row", () => {
    const fields = [f("a", "r1", 6, { is_active: false }), f("b", "r1", 6), f("c")];
    expect(joinFieldToRow(fields, "c", "r1")).toBeNull();
  });
});

describe("detachFromRow", () => {
  it("normalizes both fields of a two-member row to full width", () => {
    const next = detachFromRow([f("a", "r1", 6), f("b", "r1", 6)], "b");
    expect(layout(next)).toBe("a b");
    expect(next.map((x) => x.col_span)).toEqual([12, 12]);
    expect(validate(next)).toEqual({});
  });

  it("takes a middle member out after the row, so the row stays together", () => {
    const next = detachFromRow([f("a", "r1", 4), f("b", "r1", 4), f("c", "r1", 4), f("d")], "b");
    expect(layout(next)).toBe("r1:a/4 r1:c/4 b d");
    expect(validate(next)).toEqual({});
  });

  it("leaves the first member in place", () => {
    const next = detachFromRow([f("a", "r1", 4), f("b", "r1", 4), f("c", "r1", 4)], "a");
    expect(layout(next)).toBe("a r1:b/4 r1:c/4");
  });

  it("widens a lone half field and ignores a plain field", () => {
    expect(layout(detachFromRow([f("a", "r1", 6)], "a"))).toBe("a");
    const plain = [f("a")];
    expect(detachFromRow(plain, "a")).toBe(plain);
  });
});

describe("dissolveRow", () => {
  it("splits every member, not only the first", () => {
    const next = dissolveRow([f("a", "r1", 6), f("b", "r1", 6), f("c")], "r1");
    expect(layout(next)).toBe("a b c");
    expect(next.every((x) => x.col_span === 12)).toBe(true);
  });
});

describe("moveFieldTo", () => {
  const fields = [f("a"), f("b", "r1", 6), f("c", "r1", 6), f("d")];

  it("detaches and moves a member in one step", () => {
    expect(layout(moveFieldTo(fields, "c", null))).toBe("a b d c");
    expect(layout(moveFieldTo(fields, "b", "a"))).toBe("b a c d");
  });

  it("detaches a member dropped on the gap beside its own row", () => {
    expect(layout(moveFieldTo(fields, "c", "d"))).toBe("a b c d");
  });

  it("never splits a row: a target inside one lands after it", () => {
    expect(layout(moveFieldTo(fields, "a", "c"))).toBe("r1:b/6 r1:c/6 a d");
  });

  it("returns the same list when nothing moves", () => {
    expect(moveFieldTo(fields, "a", "a")).toBe(fields);
    expect(moveFieldTo(fields, "a", "b")).toBe(fields);
    expect(moveFieldTo(fields, "d", null)).toBe(fields);
    expect(moveFieldTo(fields, "zz", null)).toBe(fields);
  });
});

describe("moveRowTo", () => {
  const fields = [f("a"), f("b", "r1", 6), f("c", "r1", 6), f("d")];

  it("moves the whole row to a gap", () => {
    expect(layout(moveRowTo(fields, "r1", null))).toBe("a d r1:b/6 r1:c/6");
    expect(layout(moveRowTo(fields, "r1", "a"))).toBe("r1:b/6 r1:c/6 a d");
  });

  it("returns the same list for its own boundaries", () => {
    expect(moveRowTo(fields, "r1", "b")).toBe(fields);
    expect(moveRowTo(fields, "r1", "c")).toBe(fields);
    expect(moveRowTo(fields, "r1", "d")).toBe(fields);
  });
});

describe("joinWithNext", () => {
  it("makes a 6 + 6 row from two plain fields", () => {
    expect(layout(joinWithNext([f("a"), f("b")], "a", "rx")!)).toBe("rx:a/6 rx:b/6");
  });

  it("refuses to take the first member of another row", () => {
    expect(joinWithNext([f("a"), f("b", "r1", 6), f("c", "r1", 6)], "a", "rx")).toBeNull();
  });

  it("refuses when the field is last or the current row is full", () => {
    expect(joinWithNext([f("a")], "a", "rx")).toBeNull();
    expect(joinWithNext([f("a", "r1", 12), f("b")], "a", "rx")).toBeNull();
  });
});

describe("rowSpanFor", () => {
  it("clamps a member to the room the others leave", () => {
    const fields = [f("a", "r1", 6), f("b", "r1", 3)];
    expect(rowSpanFor(fields, "b", 9)).toBe(6);
    expect(rowSpanFor(fields, "b", 4)).toBe(4);
  });

  it("does not clamp a plain field", () => {
    expect(rowSpanFor([f("a")], "a", 6)).toBe(6);
  });
});

describe("duplicateInPlace", () => {
  it("puts the copy of a row member after the row", () => {
    const fields = [f("a", "r1", 6), f("b", "r1", 6), f("c")];
    expect(layout(duplicateInPlace(fields, "a", f("copy")))).toBe("r1:a/6 r1:b/6 copy c");
  });
});

describe("any sequence of row operations", () => {
  it("keeps every field, keeps rows contiguous and within 12", () => {
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    let fields = [f("a"), f("b", "r1", 6), f("c", "r1", 6), f("d"), f("e", "r2", 4), f("g")];
    const ids = fields.map((x) => x.uid).sort();
    for (let step = 0; step < 600; step += 1) {
      const uid = ids[rand(ids.length)];
      const other = rand(ids.length + 1) === ids.length ? null : ids[rand(ids.length)];
      const keys = rowGroups(fields).map((g) => g.key).filter(Boolean);
      const key = keys.length ? keys[rand(keys.length)] : "none";
      const op = rand(6);
      if (op === 0) fields = joinFieldToRow(fields, uid, key) ?? fields;
      else if (op === 1) fields = detachFromRow(fields, uid);
      else if (op === 2) fields = moveFieldTo(fields, uid, other);
      else if (op === 3) fields = moveRowTo(fields, key, other);
      else if (op === 4) fields = joinWithNext(fields, uid, `n${step}`) ?? fields;
      else fields = dissolveRow(fields, key);
      expect(fields.map((x) => x.uid).sort()).toEqual(ids);
      expect(validate(fields)).toEqual({});
    }
  });
});
