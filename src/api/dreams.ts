/**
 * API service for Dreams: things to try one day, kept on the Dream Board until
 * one becomes a project. Ordered by a contiguous `priority`, like goals.
 * See: API_REFERENCE.md
 */
import { apiFetch } from "./client";
import type { Dream } from "../types";

export const getAll = (): Promise<Dream[]> => apiFetch<Dream[]>("/dreams");

export const create = (name: string): Promise<Dream> =>
  apiFetch<Dream>("/dreams", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const update = (
  id: string,
  body: { name?: string; priority?: number },
): Promise<Dream> =>
  apiFetch<Dream>(`/dreams/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const remove = (id: string): Promise<{ deleted: string }> =>
  apiFetch<{ deleted: string }>(`/dreams/${id}`, { method: "DELETE" });
