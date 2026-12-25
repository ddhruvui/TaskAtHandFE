/**
 * API service for reminder settings. The phone app sends the reminders; the
 * switches and times are shared, so either app can change them.
 * See: API_REFERENCE.md
 */
import { apiFetch } from "./client";
import type { ReminderKey, ReminderSettings } from "../types";

export const get = (): Promise<ReminderSettings> =>
  apiFetch<ReminderSettings>("/reminders");

/** PUT /reminders — changes only what is sent */
export const update = (
  body: Partial<Record<ReminderKey, { on?: boolean; time?: string }>>,
): Promise<ReminderSettings> =>
  apiFetch<ReminderSettings>("/reminders", {
    method: "PUT",
    body: JSON.stringify(body),
  });
