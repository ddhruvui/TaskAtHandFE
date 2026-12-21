/* Drag-to-reorder arithmetic for every reorderable list — the pure part of
   `hooks/useDragReorder`, kept apart so it can be unit-tested. Shleeji
   mirrors it in `utils/reorder.js`.

   The one rule: a row moves only within its **group** — the run of
   neighbouring rows that share its group key. A header's tasks group by
   `done` (undone above done, the line the backend keeps); Today and By Date
   group by header; goal steps by started/pending; project tasks by dated /
   undated / done. A list with one key everywhere has no barrier at all. */

/** Inclusive index range row `index` may move within — its own group. */
export function moveBounds(
  groups: readonly unknown[],
  index: number,
): [number, number] {
  let lo = index;
  let hi = index;
  while (lo > 0 && Object.is(groups[lo - 1], groups[index])) lo--;
  while (hi < groups.length - 1 && Object.is(groups[hi + 1], groups[index])) hi++;
  return [lo, hi];
}

/** Clamp a target index into the row's own group. */
export function clampMove(
  groups: readonly unknown[],
  from: number,
  to: number,
): number {
  const [lo, hi] = moveBounds(groups, from);
  return Math.max(lo, Math.min(hi, to));
}

export interface RowBox {
  top: number;
  height: number;
}

/**
 * Where a dragged row lands, `dy` px from home: the furthest row in its group
 * whose midpoint the dragged row's leading edge has reached — its bottom edge
 * going down, its top edge going up. Edges, not the centre, so rows of
 * different heights still swap at the clamp (a drag never leaves its group,
 * and there the leading edge sits on the end row's far edge, past its
 * midpoint). `rows` are the boxes measured when the drag began.
 */
export function dropIndex(
  rows: readonly RowBox[],
  groups: readonly unknown[],
  from: number,
  dy: number,
): number {
  const [lo, hi] = moveBounds(groups, from);
  const top = rows[from].top + dy;
  const bottom = top + rows[from].height;
  const mid = (i: number) => rows[i].top + rows[i].height / 2;
  let to = from;
  for (let i = from + 1; i <= hi; i++) if (bottom >= mid(i)) to = i;
  for (let i = from - 1; i >= lo; i--) if (top <= mid(i)) to = i;
  return to;
}

/** How far (px) the dragged row travels to sit at `to`, rows touching. */
export function travel(rows: readonly RowBox[], from: number, to: number): number {
  if (to > from) {
    return rows[to].top + rows[to].height - (rows[from].top + rows[from].height);
  }
  return rows[to].top - rows[from].top;
}

/**
 * How far the rows passed by a drag slide: the dragged row's height plus the
 * gap between rows (0 for task rows, which touch; header cards are spaced).
 */
export function rowPitch(rows: readonly RowBox[], from: number): number {
  const gap =
    rows.length > 1 ? rows[1].top - (rows[0].top + rows[0].height) : 0;
  return rows[from].height + Math.max(0, gap);
}

/**
 * How far (px) row `i` slides to make room while row `from` sits at `to`:
 * the rows it passed shift one dragged-row height the other way.
 */
export function rowShift(
  i: number,
  from: number,
  to: number,
  draggedHeight: number,
): number {
  if (from < to && i > from && i <= to) return -draggedHeight;
  if (from > to && i >= to && i < from) return draggedHeight;
  return 0;
}

/**
 * The priority to send for "row `from` now sits at index `to`": the priority
 * of the task currently at `to`. The server shifts the neighbours, so moving
 * up lands just above that task and moving down just below it.
 */
export function targetPriority(
  priorities: readonly number[],
  to: number,
): number {
  return priorities[to];
}

/* ── Grid lists ──
   A list laid out in several columns (an event's short tasks) can't slide
   rows along one axis, so its drag works on whole boxes: the dragged row
   follows the pointer both ways, lands on the row of its group whose centre
   is nearest its own, and every row it passed takes its neighbour's slot. */

export interface RowRect extends RowBox {
  left: number;
  width: number;
}

/** Grid lists: where a row dragged (`dx`, `dy`) px from home lands — the row
    of its group whose centre is nearest the dragged row's centre. */
export function nearestIndex(
  rows: readonly RowRect[],
  groups: readonly unknown[],
  from: number,
  dx: number,
  dy: number,
): number {
  const [lo, hi] = moveBounds(groups, from);
  const cx = rows[from].left + rows[from].width / 2 + dx;
  const cy = rows[from].top + rows[from].height / 2 + dy;
  let best = from;
  let bestDist = Infinity;
  for (let i = lo; i <= hi; i++) {
    const x = rows[i].left + rows[i].width / 2 - cx;
    const y = rows[i].top + rows[i].height / 2 - cy;
    const dist = x * x + y * y;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/** Grid lists: how far (px, both ways) row `i` moves while row `from` sits
    at `to` — the dragged row takes `to`'s slot, the rows it passed take
    their neighbour's, the rest stay put. */
export function slotShift(
  rows: readonly RowRect[],
  i: number,
  from: number,
  to: number,
): { x: number; y: number } {
  let slot = i;
  if (i === from) slot = to;
  else if (from < to && i > from && i <= to) slot = i - 1;
  else if (from > to && i >= to && i < from) slot = i + 1;
  return { x: rows[slot].left - rows[i].left, y: rows[slot].top - rows[i].top };
}
