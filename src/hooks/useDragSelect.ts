import { useEffect, useId, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { paintRange } from "../utils/dragSelect";

interface DragSelectOptions {
  /** Indices of the rows currently selected. */
  selected: ReadonlySet<number>;
  onChange: (next: Set<number>) => void;
}

interface DragState {
  anchor: number;
  checked: boolean;
  base: Set<number>;
  last: number;
}

/** A row's grip drags the row itself, and its own buttons (marked
    `data-no-select`, e.g. a delete) do their own thing — neither selects. */
const fromGrip = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest("[data-reorder-handle], [data-no-select]");

/**
 * Checkbox rows that select by click and by press-and-drag: with a mouse or
 * pen, pressing a row flips it and every row the pointer passes over (up or
 * down) takes the same state until the button is released. Touch taps and
 * keyboard activation (Space/Enter on the row's checkbox button) toggle one
 * row through the click, so a finger can still scroll the list.
 *
 * Spread `itemProps(index)` on each row element (the whole row is the hit
 * area; put a `<button role="checkbox">` inside it for keyboard users). Mark
 * any other control in the row `data-no-select` so it doesn't toggle it.
 */
export function useDragSelect({ selected, onChange }: DragSelectOptions) {
  const group = useId();
  const drag = useRef<DragState | null>(null);
  // Set while a pointer press already toggled the row, so the click that
  // follows it doesn't toggle it back.
  const pointerHandled = useRef(false);
  const onChangeRef = useRef(onChange);
  const detach = useRef<(() => void) | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  // A drag in progress when the list unmounts stops listening
  useEffect(() => () => detach.current?.(), []);

  function startDrag(index: number, e: PointerEvent<HTMLElement>) {
    if (e.pointerType === "touch" || e.button !== 0 || fromGrip(e.target))
      return;
    // No text selection while painting rows
    e.preventDefault();
    const checked = !selected.has(index);
    drag.current = {
      anchor: index,
      checked,
      base: new Set(selected),
      last: index,
    };
    pointerHandled.current = true;
    onChange(paintRange(selected, index, index, checked));

    const move = (ev: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const row = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>("[data-select-index]");
      if (!row || row.dataset.selectGroup !== group) return;
      const i = Number(row.dataset.selectIndex);
      if (i === d.last) return;
      d.last = i;
      onChangeRef.current(paintRange(d.base, d.anchor, i, d.checked));
    };
    const end = () => {
      drag.current = null;
      detach.current?.();
      // The click (if any) fires right after pointerup, before this timer
      setTimeout(() => {
        pointerHandled.current = false;
      }, 0);
    };
    detach.current?.();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    detach.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      detach.current = null;
    };
  }

  function click(index: number, e: MouseEvent<HTMLElement>) {
    if (fromGrip(e.target)) return;
    if (pointerHandled.current) return;
    const next = new Set(selected);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    onChange(next);
  }

  return {
    itemProps: (index: number) => ({
      "data-select-group": group,
      "data-select-index": index,
      onPointerDown: (e: PointerEvent<HTMLElement>) => startDrag(index, e),
      onClick: (e: MouseEvent<HTMLElement>) => click(index, e),
    }),
  };
}
