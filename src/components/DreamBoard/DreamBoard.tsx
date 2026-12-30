import { useCallback, useEffect, useRef, useState } from "react";
import type { Dream, Goal, Photo } from "../../types";
import * as dreamsApi from "../../api/dreams";
import * as photosApi from "../../api/photos";
import * as projectsApi from "../../api/projects";
import { plural } from "../../utils/sunrise";
import { AffirmationsPanel } from "../AffirmationsPanel";
import { AddButton } from "../AddButton";
import { ConfirmModal } from "../ConfirmModal";
import { GripButton } from "../GripButton";
import { Icon } from "../Icon";
import { NameModal } from "../NameModal";
import { ReorderableList } from "../ReorderableList";
import PhotoTile from "./PhotoTile";
import PhotoViewer from "./PhotoViewer";
import "./DreamBoard.css";

interface DreamBoardProps {
  goals: Goal[];
  /** Where a dream goes once it is a project */
  onOpenProjects: () => void;
}

/**
 * Dream Board: pictures of where the goals lead (stored on and served by
 * ImageKit, the same board as on the phone), the lines to read every day, and
 * things to try that can become a project. The pencil starts and stops edit
 * mode, where each picture has a grip to move it and a button to delete it.
 */
export default function DreamBoard({ goals, onOpenProjects }: DreamBoardProps) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [dreams, setDreams] = useState<Dream[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [deleting, setDeleting] = useState<
    { photo: Photo } | { dream: Dream } | null
  >(null);
  const [naming, setNaming] = useState<{ dream?: Dream } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [board, wishes] = await Promise.all([
        photosApi.getAll(),
        dreamsApi.getAll(),
      ]);
      setPhotos(board);
      setDreams(wishes);
    } catch (err) {
      setError((err as Error).message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  /** Run a change, then show the board as the server now has it. */
  const change = async (work: () => Promise<unknown>) => {
    try {
      await work();
      setError(null);
      await load();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };

  const handleFiles = async (files: File[]) => {
    setUploading(files.length);
    // One at a time keeps them in the order they were chosen
    for (const file of files) {
      const saved = await change(() =>
        photosApi.upload(file, file.name, { caption: "", goalId: null }),
      );
      setUploading((left) => left - 1);
      if (!saved) break;
    }
    setUploading(0);
  };

  const goalName = (id: string | null) => goals.find((g) => g._id === id)?.name;
  const editing = editMode && photos.length > 0;
  const openIndex = photos.findIndex((p) => p._id === open);

  const nameOf = (photo: Photo) =>
    photo.caption || `picture ${photos.indexOf(photo) + 1}`;

  return (
    <div className="dream-board">
      <div className="page-actions">
        {photos.length > 0 && (
          <button
            type="button"
            className={`icon-btn dream-board__edit${editing ? " dream-board__edit--on" : ""}`}
            aria-label="Edit pictures"
            aria-pressed={editing}
            title={editing ? "Done editing" : "Edit pictures"}
            onClick={() => setEditMode(!editing)}
          >
            <Icon name="pencil" size={17} />
          </button>
        )}
        <AddButton
          ariaLabel="Add pictures"
          onClick={() => fileRef.current?.click()}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length > 0) void handleFiles(files);
          }}
        />
      </div>

      {error && (
        <p className="alert alert--danger" role="alert">
          <Icon name="alert" />
          <span>Action failed: {error}</span>
        </p>
      )}
      {uploading > 0 && (
        <p className="alert" role="status">
          <Icon name="photo" />
          <span>Adding {plural(uploading, "picture")}…</span>
        </p>
      )}

      {loading ? (
        <p className="empty-message">Loading your board…</p>
      ) : photos.length === 0 ? (
        <div className="app-empty-state">
          <span className="app-empty-state__icon" aria-hidden="true">
            <Icon name="photo" size={22} />
          </span>
          <p className="empty-message">No pictures yet.</p>
          <p className="app-empty-state__hint">
            Add one of where a goal leads. It shows beside that goal, here and
            on your phone.
          </p>
        </div>
      ) : (
        <>
          <ReorderableList
            as="ul"
            layout="grid"
            className="dream-board__tiles"
            items={photos}
            getId={(photo) => photo._id}
            getLabel={nameOf}
            onMove={async (photo, to) => {
              await change(() =>
                photosApi.update(photo._id, { priority: photos[to].priority }),
              );
            }}
          >
            {(photo, _index, handle) => (
              <li key={photo._id} {...handle.rowProps}>
                {editing ? (
                  <div className="dream-board__tile dream-board__tile--editing">
                    <PhotoTile photo={photo} goalName={goalName(photo.goalId)} />
                    <GripButton
                      handle={handle}
                      label={`Reorder ${nameOf(photo)}`}
                      className="dream-board__grip"
                    />
                    <button
                      type="button"
                      className="dream-board__delete"
                      aria-label={`Delete ${nameOf(photo)}`}
                      title="Delete picture"
                      onClick={() => setDeleting({ photo })}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="dream-board__tile"
                    onClick={() => setOpen(photo._id)}
                    aria-label={`Open ${photo.caption || "picture"}`}
                  >
                    <PhotoTile photo={photo} goalName={goalName(photo.goalId)} />
                  </button>
                )}
              </li>
            )}
          </ReorderableList>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setOpen(photos[0]._id)}
          >
            Look at them full size
          </button>
        </>
      )}

      <div className="columns dream-board__more">
        <section className="block" aria-label="Affirmations">
          <div className="block__head">
            <h3 className="block__title">Affirmations</h3>
          </div>
          <AffirmationsPanel />
        </section>
        <section className="block" aria-label="Dreams to try">
          <div className="block__head">
            <h3 className="block__title">Dreams to try</h3>
            <AddButton ariaLabel="Add dream" onClick={() => setNaming({})} />
          </div>
          <div className="card">
            {dreams.map((dream) => (
              <div key={dream._id} className="list-row dream-board__dream">
                <span className="list-row__text list-row__name">
                  {dream.name}
                </span>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  aria-label={`Make ${dream.name} a project`}
                  onClick={async () => {
                    const made = await change(async () => {
                      await projectsApi.create({ name: dream.name });
                      await dreamsApi.remove(dream._id);
                    });
                    if (made) onOpenProjects();
                  }}
                >
                  Make it a project
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit dream ${dream.name}`}
                  onClick={() => setNaming({ dream })}
                >
                  <Icon name="pencil" size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  aria-label={`Delete dream ${dream.name}`}
                  onClick={() => setDeleting({ dream })}
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
            ))}
            {dreams.length === 0 && (
              <p className="empty-message">
                Nothing waiting. Add one whenever it comes to you.
              </p>
            )}
          </div>
        </section>
      </div>

      {openIndex >= 0 && (
        <PhotoViewer
          key={open}
          photos={photos}
          index={openIndex}
          goals={goals}
          onIndex={(i) => setOpen(photos[i]._id)}
          onUpdate={async (photo, body) => {
            await change(() => photosApi.update(photo._id, body));
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {naming && (
        <NameModal
          title={naming.dream ? "Edit dream" : "Add dream"}
          label="What would you love to try?"
          value={naming.dream?.name}
          confirmLabel={naming.dream ? "Save" : "Add"}
          onConfirm={async (name) => {
            const { dream } = naming;
            const saved = await change(() =>
              dream
                ? dreamsApi.update(dream._id, { name })
                : dreamsApi.create(name),
            );
            if (saved) setNaming(null);
          }}
          onCancel={() => setNaming(null)}
        />
      )}
      {deleting && (
        <ConfirmModal
          message={
            "photo" in deleting
              ? "Delete this picture?"
              : `Delete the dream "${deleting.dream.name}"?`
          }
          note={
            "photo" in deleting
              ? "It comes off the board here and on your phone. This can't be undone."
              : undefined
          }
          onConfirm={async () => {
            const target = deleting;
            setDeleting(null);
            await change(() =>
              "photo" in target
                ? photosApi.remove(target.photo._id)
                : dreamsApi.remove(target.dream._id),
            );
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
