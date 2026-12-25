/**
 * API service for the Dream Board's pictures.
 *
 * The backend keeps each picture's address, caption, goal and place. The file
 * goes straight from the browser to ImageKit, which also serves it: `upload`
 * asks the backend for a short-lived signature, sends the file to ImageKit,
 * then puts the result on the board.
 *
 *   GET    /photos              – the board, in order
 *   GET    /photos/upload-auth  – signature for one upload (503: not set up)
 *   POST   /photos              – put an uploaded picture on the board
 *   PUT    /photos/:id          – caption, goal, priority
 *   DELETE /photos/:id          – take it off the board and delete its file
 *
 * See: API_REFERENCE.md
 */
import { apiFetch } from "./client";
import type { Photo } from "../types";

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

interface UploadAuth {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder: string;
}

export interface UpdatePhotoBody {
  caption?: string;
  goalId?: string | null;
  priority?: number;
}

export const getAll = (): Promise<Photo[]> => apiFetch<Photo[]>("/photos");

export const update = (id: string, body: UpdatePhotoBody): Promise<Photo> =>
  apiFetch<Photo>(`/photos/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const remove = (id: string): Promise<{ deleted: string }> =>
  apiFetch<{ deleted: string }>(`/photos/${id}`, { method: "DELETE" });

/** Send a picture to ImageKit and put it on the board. */
export async function upload(
  file: Blob,
  fileName: string,
  details: { caption: string; goalId: string | null },
): Promise<Photo> {
  const auth = await apiFetch<UploadAuth>("/photos/upload-auth");

  const form = new FormData();
  form.append("file", file, fileName);
  form.append("fileName", fileName);
  form.append("publicKey", auth.publicKey);
  form.append("signature", auth.signature);
  form.append("expire", String(auth.expire));
  form.append("token", auth.token);
  form.append("folder", auth.folder);
  form.append("useUniqueFileName", "true");

  const res = await fetch(UPLOAD_URL, { method: "POST", body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.url) {
    throw new Error(data?.message ?? "The picture couldn't be uploaded");
  }
  return apiFetch<Photo>("/photos", {
    method: "POST",
    body: JSON.stringify({
      url: data.url,
      fileId: data.fileId,
      width: data.width,
      height: data.height,
      ...details,
    }),
  });
}

/** The picture's address at the size it is shown, resized by ImageKit. */
export function sized(url: string, width: number): string {
  return `${url}${url.includes("?") ? "&" : "?"}tr=w-${width},q-80`;
}
