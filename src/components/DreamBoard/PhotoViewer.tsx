import { useEffect, useRef, useState } from "react";
import type { Goal, Photo } from "../../types";
import { sized, type UpdatePhotoBody } from "../../api/photos";
import { Icon } from "../Icon";
import { Modal } from "../Modal";

interface PhotoViewerProps {
  photos: Photo[];
  index: number;
  goals: Goal[];
  onIndex: (index: number) => void;
  onUpdate: (photo: Photo, body: UpdatePhotoBody) => Promise<void>;
  onDelete: (photo: Photo) => void;
  onClose: () => void;
}

/** One picture at full size, with its words, its goal and its place. */
export default function PhotoViewer({
  photos,
  index,
  goals,
  onIndex,
  onUpdate,
  onDelete,
  onClose,
}: PhotoViewerProps) {
  const photo = photos[index];
  const [caption, setCaption] = useState(photo.caption);
  const closeRef = useRef<HTMLButtonElement>(null);
  const many = photos.length > 1;
  const go = (step: number) =>
    onIndex((index + step + photos.length) % photos.length);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const saveCaption = () => {
    if (caption.trim() !== photo.caption) {
      void onUpdate(photo, { caption: caption.trim() });
    }
  };

  return (
    <Modal
      onClose={() => {
        saveCaption();
        onClose();
      }}
      className="photo-viewer"
      ariaLabel="Dream Board picture"
      wide
    >
      <div className="photo-viewer__stage">
        <img src={sized(photo.url, 1600)} alt={photo.caption || "Dream"} />
        {many && (
          <>
            <button
              type="button"
              className="photo-viewer__turn photo-viewer__turn--back"
              aria-label="Previous picture"
              onClick={() => {
                saveCaption();
                go(-1);
              }}
            >
              <Icon name="chevron-left" size={24} />
            </button>
            <button
              type="button"
              className="photo-viewer__turn photo-viewer__turn--on"
              aria-label="Next picture"
              onClick={() => {
                saveCaption();
                go(1);
              }}
            >
              <Icon name="chevron-right" size={24} />
            </button>
          </>
        )}
      </div>
      <div className="photo-viewer__fields">
        <label className="field">
          <span className="field__label">What it stands for</span>
          <input
            className="input"
            value={caption}
            maxLength={200}
            onChange={(e) => setCaption(e.target.value)}
            onBlur={saveCaption}
          />
        </label>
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
      </div>
      <div className="ui-modal__actions photo-viewer__actions">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => onDelete(photo)}
        >
          Take it off
        </button>
        {many && (
          <>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={index === 0}
              onClick={() => void onUpdate(photo, { priority: index - 1 })}
            >
              Move earlier
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={index === photos.length - 1}
              onClick={() => void onUpdate(photo, { priority: index + 1 })}
            >
              Move later
            </button>
          </>
        )}
        <button
          ref={closeRef}
          type="button"
          className="btn btn--primary"
          onClick={() => {
            saveCaption();
            onClose();
          }}
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
