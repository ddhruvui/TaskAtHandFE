import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { Goal, Photo } from "../../types";
import { sized, type UpdatePhotoBody } from "../../api/photos";
import { Icon } from "../Icon";
import { Modal } from "../Modal";

/** Which way each arrow key turns. */
const TURNS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

interface PhotoViewerProps {
  photos: Photo[];
  index: number;
  goals: Goal[];
  onIndex: (index: number) => void;
  onUpdate: (photo: Photo, body: UpdatePhotoBody) => Promise<void>;
  onClose: () => void;
}

/**
 * One picture at full size, and the goal it belongs to. A click on the picture
 * closes it, as Escape and a click outside do. Moving and deleting pictures is
 * the board's edit mode.
 */
export default function PhotoViewer({
  photos,
  index,
  goals,
  onIndex,
  onUpdate,
  onClose,
}: PhotoViewerProps) {
  const photo = photos[index];
  const many = photos.length > 1;
  const go = (step: number) =>
    onIndex((index + step + photos.length) % photos.length);

  // The arrow keys turn too; with the goal list focused, ↑ and ↓ are its own
  useEffect(() => {
    if (!many) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const step = TURNS[e.key];
      if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const upOrDown = e.key === "ArrowUp" || e.key === "ArrowDown";
      if (upOrDown && e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      go(step);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // A swipe across the picture turns to the next one on a touch screen
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onPointerUp = (e: ReactPointerEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || !many) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.clientY - start.y)) return;
    go(dx < 0 ? 1 : -1);
  };

  return (
    <Modal
      onClose={onClose}
      className="photo-viewer"
      ariaLabel="Dream Board picture"
      wide
    >
      <div
        className="photo-viewer__stage"
        onPointerDown={(e) => {
          if (e.pointerType === "touch") touch.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (touch.current = null)}
      >
        <img
          key={photo._id}
          src={sized(photo.url, 1600)}
          alt={photo.caption || "Dream"}
          title="Close"
          onClick={onClose}
        />
        {many && (
          <>
            <button
              type="button"
              className="photo-viewer__turn photo-viewer__turn--back"
              aria-label="Previous picture"
              onClick={() => go(-1)}
            >
              <Icon name="chevron-left" size={24} />
            </button>
            <button
              type="button"
              className="photo-viewer__turn photo-viewer__turn--on"
              aria-label="Next picture"
              onClick={() => go(1)}
            >
              <Icon name="chevron-right" size={24} />
            </button>
          </>
        )}
      </div>
      <label className="field">
        <span className="field__label">Goal it belongs to</span>
        <select
          className="input"
          value={photo.goalId ?? ""}
          onChange={(e) =>
            void onUpdate(photo, { goalId: e.target.value || null })
          }
        >
          <option value="">No goal</option>
          {goals.map((g) => (
            <option key={g._id} value={g._id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
    </Modal>
  );
}
