import { useEffect, useState } from "react";
import type { ReminderKey, ReminderSettings } from "../../types";
import * as remindersApi from "../../api/reminders";
import { Icon } from "../Icon";
import "./RemindersPanel.css";

const REMINDERS: { key: ReminderKey; name: string; text: string }[] = [
  {
    key: "morning",
    name: "Morning",
    text: "“5 small wins today.” Names what you picked last night to start with.",
  },
  {
    key: "afternoon",
    name: "Afternoon",
    text: "“2 left, and the sun is up.” Quiet when everything is done.",
  },
  {
    key: "evening",
    name: "Evening",
    text: "“One page keeps your 12-day streak.” Only when a streak is still open.",
  },
];

/**
 * When the phone reminds the user. The phone sends them; the switches and
 * times are shared by both apps.
 */
export default function RemindersPanel() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    remindersApi.get().then(setSettings, (err: Error) => setError(err.message));
  }, []);

  const change = async (
    key: ReminderKey,
    value: { on?: boolean; time?: string },
  ) => {
    if (!settings) return;
    const before = settings;
    setSettings({ ...settings, [key]: { ...settings[key], ...value } });
    try {
      setSettings(await remindersApi.update({ [key]: value }));
      setError(null);
    } catch (err) {
      setSettings(before);
      setError((err as Error).message);
    }
  };

  return (
    <div className="reminders-panel">
      <p className="reminders-panel__lead">
        These arrive on your phone. Each one says what you would gain, and goes
        quiet once there is nothing left to do.
      </p>
      {error && (
        <p className="alert alert--danger" role="alert">
          <Icon name="alert" />
          <span>Action failed: {error}</span>
        </p>
      )}
      {!settings && !error && (
        <p className="empty-message">Loading reminders…</p>
      )}
      {settings && (
        <div className="card">
          {REMINDERS.map(({ key, name, text }) => (
            <div key={key} className="list-row reminders-panel__row">
              <button
                type="button"
                role="switch"
                className="switch"
                aria-checked={settings[key].on}
                aria-label={`${name} reminder`}
                onClick={() => void change(key, { on: !settings[key].on })}
              />
              <span className="list-row__text">
                <span className="list-row__name">{name}</span>
                <span className="list-row__detail">{text}</span>
              </span>
              <input
                type="time"
                className="input reminders-panel__time"
                aria-label={`${name} reminder time`}
                value={settings[key].time}
                disabled={!settings[key].on}
                onChange={(e) =>
                  e.target.value && void change(key, { time: e.target.value })
                }
              />
            </div>
          ))}
        </div>
      )}
      <p className="block__note">
        Reminders stop by themselves while you are away.
      </p>
    </div>
  );
}
