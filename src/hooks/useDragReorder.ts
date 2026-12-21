import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import {
  clampMove,
  dropIndex,
  moveBounds,
  nearestIndex,
  rowPitch,
  rowShift,
  slotShift,
  travel,
  type RowRect,
} from "../utils/reorder";

/* Drag-to-reorder for one list of rows, by a grip handle on each row.

   Pointer: press the grip, drag, let go — the other rows slide out of the
   way once its leading edge reaches their midpoints. Keyboard: focus the grip, Space/Enter to
   pick the row up, ↑/↓ to move it, Space/Enter to drop, Escape to cancel;
   each step is announced through `message` (render it in a live region).

   Rows never leave their group (`utils/reorder.ts` — for a header's tasks,
   the done/undone line). Nothing is
   saved until the drop, and then once: `onMove(from, to)`. App refetches
   after a move (no optimistic updates), so the rows are held where they were
   dropped until the list re-renders in its new order, then the transforms
   are cleared before paint — no flash back to the old order.

   Rows are the list's direct children marked `data-reorder-row`; the list
   element must be `position: relative` so `offsetTop` measures inside it.

   `layout: "grid"` is for a list laid out in several columns (an event's
   short tasks): the row follows the pointer both ways, lands on the nearest
   row of its group, and the rows it passed move into each other's slots
   (`nearestIndex` / `slotShift`). The keys stay ↑/↓ = earlier/later. */

export interface ReorderHandle {
  /** Spread on the row's root element. */
  rowProps: { "data-reorder-row": ""; "data-reorder-lifted"?: "" };
  /** Spread on the grip button. */
  handleProps: {
    "data-reorder-handle": string;
    "aria-pressed": boolean;
    "aria-describedby"?: string;
    onPointerDown: (e: PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLElement>) => void;
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
    onBlur: () => void;
  };
  /** True while this row is the one being moved. */
  lifted: boolean;
}

interface DragReorderOptions {
  ids: readonly string[];
  /** Each row's group key; a row moves only within its run of equal keys. */
  groups: readonly unknown[];
  labels: readonly string[];
  onMove: (from: number, to: number) => void | Promise<void>;
  /** Announced when a keyboard move would leave the row's group. */
  barrierMessage?: (index: number) => string;
  /** "grid" for rows laid out in several columns; one column by default. */
  layout?: "list" | "grid";
}

interface Session {
  mode: "pointer" | "keyboard";
  from: number;
  to: number;
  rows: HTMLElement[];
  boxes: RowRect[];
  startX: number;
  startY: number;
}

function rowsOf(list: HTMLElement | null): HTMLElement[] {
  return Array.from(
    list?.querySelectorAll<HTMLElement>(":scope > [data-reorder-row]") ?? [],
  );
}

export function useDragReorder({
  ids,
  groups,
  labels,
  onMove,
  barrierMessage,
  layout = "list",
}: DragReorderOptions) {
  const grid = layout === "grid";
  const listRef = useRef<HTMLElement>(null);
  const session = useRef<Session | null>(null);
  const saving = useRef(false);
  const refocusId = useRef<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  // Handlers read the latest props through this ref, so a re-render mid-drag
  // never leaves them holding a stale list.
  const latest = useRef({ ids, groups, labels, onMove, barrierMessage });
  useLayoutEffect(() => {
    latest.current = { ids, groups, labels, onMove, barrierMessage };
  });

  const rowsNow = () => rowsOf(listRef.current);

  /** Put the dragged row `dy` px from home and slide the rows it passed
      (grid: `dx`, `dy` from home, and the passed rows take their
      neighbours' slots). */
  const paint = (s: Session, dy: number, dx = 0) => {
    if (grid) {
      s.rows.forEach((row, i) => {
        const { x, y } =
          i === s.from ? { x: dx, y: dy } : slotShift(s.boxes, i, s.from, s.to);
        row.style.transform = x || y ? `translate(${x}px, ${y}px)` : "";
      });
      return;
    }
    const height = rowPitch(s.boxes, s.from);
    s.rows.forEach((row, i) => {
      const shift = i === s.from ? dy : rowShift(i, s.from, s.to, height);
      row.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  };

  /** Drop every transform at once, without animating back. */
  const settle = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const rows = rowsOf(list);
    for (const row of rows) {
      row.style.transition = "none";
      row.style.transform = "";
    }
    void list.offsetHeight; // commit the jump before transitions return
    for (const row of rows) row.style.transition = "";
    const id = refocusId.current;
    if (id) {
      refocusId.current = null;
      list
        .querySelector<HTMLElement>(
          `[data-reorder-handle="${CSS.escape(id)}"]`,
        )
        ?.focus();
    }
  }, []);

  // The list re-rendered with a new order (or new rows): clear the held
  // transforms before the browser paints it.
  const orderKey = ids.join("|") + "/" + groups.map(String).join("|");
  useLayoutEffect(() => {
    if (!session.current) settle();
  }, [orderKey, settle]);

  /** Hold the dragged row at its target slot (keyboard steps, a drop). */
  const paintAtTarget = (s: Session) => {
    if (grid) {
      const { x, y } = slotShift(s.boxes, s.from, s.from, s.to);
      paint(s, y, x);
    } else paint(s, travel(s.boxes, s.from, s.to));
  };

  /** Each row's box inside the list. Rows in columns are measured on screen,
      where offsetTop/offsetLeft can't be trusted across column breaks. */
  const measure = (rows: HTMLElement[]): RowRect[] => {
    if (!grid)
      return rows.map((r) => ({
        top: r.offsetTop,
        height: r.offsetHeight,
        left: r.offsetLeft,
        width: r.offsetWidth,
      }));
    const origin = listRef.current?.getBoundingClientRect();
    return rows.map((r) => {
      const b = r.getBoundingClientRect();
      return {
        top: b.top - (origin?.top ?? 0),
        height: b.height,
        left: b.left - (origin?.left ?? 0),
        width: b.width,
      };
    });
  };

  const begin = (
    index: number,
    mode: Session["mode"],
    startY: number,
    startX = 0,
  ) => {
    const rows = rowsNow();
    session.current = {
      mode,
      from: index,
      to: index,
      rows,
      boxes: measure(rows),
      startX,
      startY,
    };
    setActive(index);
  };

  const finish = async (commit: boolean) => {
    const s = session.current;
    if (!s) return;
    session.current = null;
    setActive(null);
    if (!commit || s.to === s.from) {
      settle();
      return;
    }
    // Hold the rows in their dropped places until the refetch re-renders.
    paintAtTarget(s);
    saving.current = true;
    try {
      await latest.current.onMove(s.from, s.to);
    } finally {
      saving.current = false;
      // Fallback for a move that left the order as it was (a failed save):
      // the layout effect above handles the usual re-render.
      requestAnimationFrame(() => requestAnimationFrame(settle));
    }
  };

  const nameAt = (i: number) => latest.current.labels[i] ?? "Task";

  const handleFor = (index: number): ReorderHandle => ({
    rowProps:
      active === index
        ? { "data-reorder-row": "", "data-reorder-lifted": "" }
        : { "data-reorder-row": "" },
    lifted: active === index,
    handleProps: {
      "data-reorder-handle": ids[index],
      "aria-pressed": active === index,

      onPointerDown: (e) => {
        if (saving.current || session.current || e.button !== 0) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // No capture (an unknown pointer): moves still reach the grip
        }
        begin(index, "pointer", e.clientY, e.clientX);
      },
      onPointerMove: (e) => {
        const s = session.current;
        if (!s || s.mode !== "pointer") return;
        const { boxes, from } = s;
        const [lo, hi] = moveBounds(latest.current.groups, from);
        if (grid) {
          // Keep the row's centre within its group's boxes
          const span = boxes.slice(lo, hi + 1);
          const home = boxes[from];
          const cx = home.left + home.width / 2;
          const cy = home.top + home.height / 2;
          const minX = Math.min(...span.map((b) => b.left)) - cx + home.width / 2;
          const maxX =
            Math.max(...span.map((b) => b.left + b.width)) - cx - home.width / 2;
          const minY = Math.min(...span.map((b) => b.top)) - cy + home.height / 2;
          const maxY =
            Math.max(...span.map((b) => b.top + b.height)) - cy - home.height / 2;
          const dx = Math.max(minX, Math.min(maxX, e.clientX - s.startX));
          const dy = Math.max(minY, Math.min(maxY, e.clientY - s.startY));
          s.to = nearestIndex(boxes, latest.current.groups, from, dx, dy);
          paint(s, dy, dx);
          return;
        }
        const min = boxes[lo].top - boxes[from].top;
        const max =
          boxes[hi].top + boxes[hi].height - (boxes[from].top + boxes[from].height);
        const dy = Math.max(min, Math.min(max, e.clientY - s.startY));
        s.to = dropIndex(boxes, latest.current.groups, from, dy);
        paint(s, dy);
      },
      onPointerUp: () => {
        if (session.current?.mode === "pointer") void finish(true);
      },
      onPointerCancel: () => {
        if (session.current?.mode === "pointer") void finish(false);
      },

      onKeyDown: (e) => {
        const s = session.current;
        const count = latest.current.ids.length;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (saving.current) return;
          if (!s) {
            begin(index, "keyboard", 0);
            setMessage(
              `Picked up ${nameAt(index)}. Use the arrow keys to move it, Space to drop it, Escape to cancel.`,
            );
          } else if (s.mode === "keyboard") {
            const name = nameAt(s.from);
            refocusId.current = latest.current.ids[s.from];
            setMessage(
              s.to === s.from
                ? `${name} dropped. Order unchanged.`
                : `${name} moved to position ${s.to + 1} of ${count}.`,
            );
            void finish(true);
          }
          return;
        }
        if (s?.mode !== "keyboard") return;
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const next = s.to + (e.key === "ArrowUp" ? -1 : 1);
          if (clampMove(latest.current.groups, s.from, next) !== next) {
            const edge = next < 0 || next >= count;
            setMessage(
              edge
                ? `${nameAt(s.from)} can't move further ${e.key === "ArrowUp" ? "up" : "down"}.`
                : (latest.current.barrierMessage?.(s.from) ??
                    `${nameAt(s.from)} can't move past that point.`),
            );
            return;
          }
          s.to = next;
          paintAtTarget(s);
          setMessage(`${nameAt(s.from)}, position ${next + 1} of ${count}.`);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setMessage(`Move cancelled. ${nameAt(s.from)} is back at position ${s.from + 1}.`);
          void finish(false);
        }
      },
      onBlur: () => {
        if (session.current?.mode === "keyboard" && !saving.current) {
          setMessage("Move cancelled.");
          void finish(false);
        }
      },
    },
  });

  return { listRef, handleFor, sorting: active !== null, message };
}
