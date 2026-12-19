import { describe, it, expect } from "vitest";
import { paintRange, toggleAll } from "./dragSelect";

describe("paintRange", () => {
  it("ticks every row from the anchor down to the pointer", () => {
    expect([...paintRange(new Set(), 1, 3, true)].sort()).toEqual([1, 2, 3]);
  });

  it("works upward too", () => {
    expect([...paintRange(new Set(), 3, 1, true)].sort()).toEqual([1, 2, 3]);
  });

  it("unticks the range when the drag started on a ticked row", () => {
    expect([...paintRange(new Set([0, 1, 2, 3]), 1, 2, false)].sort()).toEqual(
      [0, 3],
    );
  });

  it("restores rows outside the range from the base when dragging back", () => {
    const base = new Set([4]);
    // Dragged 0 → 4, then back up to 2: rows 3 and 4 return to how they were
    expect([...paintRange(base, 0, 2, true)].sort()).toEqual([0, 1, 2, 4]);
  });

  it("never mutates the base", () => {
    const base = new Set([1]);
    paintRange(base, 0, 2, false);
    expect([...base]).toEqual([1]);
  });
});

describe("toggleAll", () => {
  it("selects every row when some are missing", () => {
    expect([...toggleAll(new Set([1]), 3)]).toEqual([0, 1, 2]);
  });

  it("clears the selection when every row is already in", () => {
    expect(toggleAll(new Set([0, 1, 2]), 3).size).toBe(0);
  });
});
