import { describe, expect, it } from "vitest";
import {
  clampMove,
  dropIndex,
  moveBounds,
  nearestIndex,
  rowPitch,
  rowShift,
  slotShift,
  targetPriority,
  travel,
} from "./reorder";

// Three undone tasks, then two done ones
const DONE = [false, false, false, true, true];
// Rows of mixed height stacked with no gaps (a notes line makes one taller)
const ROWS = [
  { top: 0, height: 40 },
  { top: 40, height: 60 },
  { top: 100, height: 40 },
  { top: 140, height: 40 },
  { top: 180, height: 40 },
];

describe("moveBounds", () => {
  it("keeps an undone task among the undone ones", () => {
    expect(moveBounds(DONE, 1)).toEqual([0, 2]);
  });

  it("keeps a done task among the done ones", () => {
    expect(moveBounds(DONE, 3)).toEqual([3, 4]);
  });

  it("spans the whole list when nothing is done", () => {
    expect(moveBounds([false, false, false], 0)).toEqual([0, 2]);
  });

  it("spans the whole list when everything is done", () => {
    expect(moveBounds([true, true], 1)).toEqual([0, 1]);
  });
});

describe("moveBounds with other group keys", () => {
  it("keeps a row inside its run of equal keys (Today: tasks by header)", () => {
    const headers = ["work", "work", "home", "home", "home", "car"];
    expect(moveBounds(headers, 0)).toEqual([0, 1]);
    expect(moveBounds(headers, 3)).toEqual([2, 4]);
    expect(moveBounds(headers, 5)).toEqual([5, 5]);
  });

  it("has no barrier when every row shares a key (headers, events)", () => {
    expect(moveBounds([0, 0, 0, 0], 2)).toEqual([0, 3]);
  });

  it("handles three groups (project tasks: dated, undated, done)", () => {
    const keys = ["dated", "dated", "undated", "done", "done"];
    expect(moveBounds(keys, 2)).toEqual([2, 2]);
    expect(clampMove(keys, 0, 4)).toBe(1);
    expect(clampMove(keys, 4, 0)).toBe(3);
  });
});

describe("clampMove", () => {
  it("stops an undone task above the first done one", () => {
    expect(clampMove(DONE, 0, 4)).toBe(2);
  });

  it("stops a done task below the last undone one", () => {
    expect(clampMove(DONE, 4, 0)).toBe(3);
  });

  it("leaves a move inside the group alone", () => {
    expect(clampMove(DONE, 2, 0)).toBe(0);
  });
});

describe("dropIndex", () => {
  it("stays put until the leading edge reaches a neighbour's midpoint", () => {
    // Row 0's bottom edge is at 40; row 1's midpoint is 70
    expect(dropIndex(ROWS, DONE, 0, 29)).toBe(0);
    expect(dropIndex(ROWS, DONE, 0, 30)).toBe(1);
  });

  it("uses the top edge going up", () => {
    // Row 2's top edge is at 100; row 1's midpoint is 70
    expect(dropIndex(ROWS, DONE, 2, -29)).toBe(2);
    expect(dropIndex(ROWS, DONE, 2, -30)).toBe(1);
  });

  it("lands on the end row when the drag is clamped there", () => {
    // As far up as row 2 goes (its top on row 0's top)…
    expect(dropIndex(ROWS, DONE, 2, travel(ROWS, 2, 0))).toBe(0);
    // …and as far down as row 0 goes (its bottom on row 2's bottom)
    expect(dropIndex(ROWS, DONE, 0, travel(ROWS, 0, 2))).toBe(2);
  });

  it("moves down past several rows", () => {
    expect(dropIndex(ROWS, DONE, 0, 85)).toBe(2);
  });

  it("moves up past several rows", () => {
    expect(dropIndex(ROWS, DONE, 2, -90)).toBe(0);
  });

  it("never drops an undone task among the done ones", () => {
    expect(dropIndex(ROWS, DONE, 0, 500)).toBe(2);
  });

  it("never drops a done task among the undone ones", () => {
    expect(dropIndex(ROWS, DONE, 4, -500)).toBe(3);
  });
});

describe("travel", () => {
  it("moves down by the heights of the rows passed", () => {
    expect(travel(ROWS, 0, 2)).toBe(100); // rows 1 and 2: 60 + 40
  });

  it("moves up to the top of the row it replaces", () => {
    expect(travel(ROWS, 2, 0)).toBe(-100);
  });

  it("is zero when the row stays", () => {
    expect(travel(ROWS, 1, 1)).toBe(0);
  });
});

describe("rowShift", () => {
  it("slides the passed rows up when dragging down", () => {
    expect([0, 1, 2, 3].map((i) => rowShift(i, 0, 2, 40))).toEqual([
      0, -40, -40, 0,
    ]);
  });

  it("slides the passed rows down when dragging up", () => {
    expect([0, 1, 2, 3].map((i) => rowShift(i, 2, 0, 40))).toEqual([
      40, 40, 0, 0,
    ]);
  });
});

describe("rowPitch", () => {
  it("is the dragged row's height when rows touch", () => {
    expect(rowPitch(ROWS, 1)).toBe(60);
  });

  it("adds the gap between spaced rows (header cards)", () => {
    const cards = [
      { top: 0, height: 100 },
      { top: 116, height: 80 },
      { top: 212, height: 120 },
    ];
    expect(rowPitch(cards, 1)).toBe(96); // 80 + the 16px gap
  });

  it("is the height alone for a single row", () => {
    expect(rowPitch([{ top: 0, height: 50 }], 0)).toBe(50);
  });
});

describe("targetPriority", () => {
  it("is the priority of the task now at the drop index", () => {
    expect(targetPriority([0, 1, 2, 3, 4], 3)).toBe(3);
  });

  it("follows the list's own priorities, not its indexes", () => {
    expect(targetPriority([4, 5, 6], 0)).toBe(4);
  });
});

// Six rows in three columns of two, filled column by column (CSS columns)
const GRID = [
  { left: 0, top: 0, width: 100, height: 40 },
  { left: 0, top: 40, width: 100, height: 40 },
  { left: 120, top: 0, width: 100, height: 40 },
  { left: 120, top: 40, width: 100, height: 40 },
  { left: 240, top: 0, width: 100, height: 40 },
  { left: 240, top: 40, width: 100, height: 40 },
];
const ONE_GROUP = GRID.map(() => 0);

describe("nearestIndex", () => {
  it("stays home for a small nudge", () => {
    expect(nearestIndex(GRID, ONE_GROUP, 0, 10, 8)).toBe(0);
  });

  it("lands on the row in the next column across", () => {
    expect(nearestIndex(GRID, ONE_GROUP, 0, 125, 0)).toBe(2);
  });

  it("lands on the row diagonally up and back", () => {
    expect(nearestIndex(GRID, ONE_GROUP, 5, -235, -38)).toBe(0);
  });

  it("never leaves the row's group", () => {
    const groups = [0, 0, 0, 1, 1, 1];
    expect(nearestIndex(GRID, groups, 1, 240, 0)).toBe(2);
  });
});

describe("slotShift", () => {
  it("moves the dragged row to the target's slot", () => {
    expect(slotShift(GRID, 0, 0, 3)).toEqual({ x: 120, y: 40 });
  });

  it("moves each passed row into the slot before it, across columns", () => {
    expect(slotShift(GRID, 2, 0, 3)).toEqual({ x: -120, y: 40 });
    expect(slotShift(GRID, 1, 0, 3)).toEqual({ x: 0, y: -40 });
  });

  it("moves passed rows forward when the drag goes back", () => {
    expect(slotShift(GRID, 1, 3, 1)).toEqual({ x: 120, y: -40 });
  });

  it("leaves rows outside the move alone", () => {
    expect(slotShift(GRID, 5, 0, 3)).toEqual({ x: 0, y: 0 });
  });
});
