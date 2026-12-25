/**
 * API service for saved counts (Dhun in ten minutes).
 *
 *   GET    /counts      – every count, oldest day first
 *   POST   /counts      – save one
 *   PUT    /counts/:id  – correct one
 *   DELETE /counts/:id  – delete one
 *
 * Nothing else removes a count: not a fresh start, not the nightly job.
 * See: API_REFERENCE.md
 */
import { apiFetch } from "./client";
import type { Count } from "../types";

export interface CreateCountBody {
  date: string; // Required, "YYYY-MM-DD"
  count: number; // Required, whole number above zero
  habitName?: string;
  minutes?: number | null; // Defaults to 10; null for an untimed count
}

export const getAll = (): Promise<Count[]> => apiFetch<Count[]>("/counts");

export const create = (body: CreateCountBody): Promise<Count> =>
  apiFetch<Count>("/counts", { method: "POST", body: JSON.stringify(body) });

export const update = (
  id: string,
  body: Partial<CreateCountBody>,
): Promise<Count> =>
  apiFetch<Count>(`/counts/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const remove = (id: string): Promise<{ deleted: string }> =>
  apiFetch<{ deleted: string }>(`/counts/${id}`, { method: "DELETE" });
