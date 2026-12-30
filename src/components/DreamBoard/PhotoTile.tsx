import type { Photo } from "../../types";
import { sized } from "../../api/photos";
import "./DreamBoard.css";

interface PhotoTileProps {
  photo: Photo;
  /** The picture's alt text; empty where the tile's button names it. */
  alt?: string;
  /** The goal's name, where the page doesn't already say it. */
  goalName?: string;
}

/**
 * What a square of the picture grid shows (the Dream Board, and each goal's
 * own pictures in Goals). Render it inside a `.dream-board__tile`.
 */
export default function PhotoTile({ photo, alt = "", goalName }: PhotoTileProps) {
  return (
    <>
      <img src={sized(photo.url, 500)} alt={alt} loading="lazy" draggable={false} />
      {(photo.caption || goalName) && (
        <span className="dream-board__words">
          <span className="hand">{photo.caption}</span>
          <small>{goalName}</small>
        </span>
      )}
    </>
  );
}
