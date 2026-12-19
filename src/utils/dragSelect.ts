/**
 * Press-and-drag selection over a list of checkboxes (Events task rows and
 * the Add to todo dialog's checklist): the row pressed sets the mode — it
 * flips, and every row the pointer then passes over takes that same state.
 */

/**
 * The selection while a drag that started on `anchor` is over `current`:
 * every index from one to the other (inclusive, either direction) is
 * `checked`, and every other index keeps its state from `base` — the
 * selection when the drag began — so dragging back un-paints rows.
 */
export function paintRange(
  base: ReadonlySet<number>,
  anchor: number,
  current: number,
  checked: boolean,
): Set<number> {
  const next = new Set(base);
  const lo = Math.min(anchor, current);
  const hi = Math.max(anchor, current);
  for (let i = lo; i <= hi; i++) {
    if (checked) next.add(i);
    else next.delete(i);
  }
  return next;
}

/** Every index of a list of `count` rows, or none when all are already in. */
export function toggleAll(
  selected: ReadonlySet<number>,
  count: number,
): Set<number> {
  return selected.size === count
    ? new Set()
    : new Set(Array.from({ length: count }, (_, i) => i));
}
