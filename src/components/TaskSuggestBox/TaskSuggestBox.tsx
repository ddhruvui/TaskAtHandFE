import { useEffect, useId, useRef, useState } from "react";
import { tasksApi } from "../../api";
import type { TaskSuggestion } from "../../api/tasks";
import { journalDateKey } from "../../utils/journal";
import { Icon } from "../Icon";
import "./TaskSuggestBox.css";

/** The longest description the backend accepts. */
const MAX_TEXT_LENGTH = 2000;

interface TaskSuggestBoxProps {
  /** The list or project the task goes in, sent as context */
  headerName: string;
  /** The form's name and notes as they are now, kept for Undo */
  current: TaskSuggestion;
  /** Put a name and notes in the form (a suggestion, or Undo) */
  onFill: (values: TaskSuggestion) => void;
}

/**
 * The AI box of the Add task dialogs (todo and project): describe what you want to get done, and
 * the name and notes below are filled in. Nothing is saved here — the user
 * edits the fields and adds the task as usual, or takes the suggestion back.
 */
export default function TaskSuggestBox({
  headerName,
  current,
  onFill,
}: TaskSuggestBoxProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last suggestion and what the form held before it */
  const [last, setLast] = useState<{
    before: TaskSuggestion;
    filled: TaskSuggestion;
  } | null>(null);
  // Undo is offered until the user edits a field, so it never discards an edit
  const canUndo =
    last !== null &&
    last.filled.name === current.name &&
    last.filled.notes === current.notes;

  // The fields can change while the model is thinking
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  });

  async function suggest() {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    setLast(null);
    try {
      const { name, notes } = await tasksApi.suggest({
        text: trimmed,
        headerName,
        date: journalDateKey(new Date()),
      });
      setLast({ before: latest.current, filled: { name, notes } });
      onFill({ name, notes });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="task-suggest">
      <label className="field__label task-suggest__label" htmlFor={id}>
        <Icon name="sparkles" size={14} />
        Tell AI what you want to get done
      </label>
      <textarea
        id={id}
        className="textarea task-suggest__text"
        rows={2}
        maxLength={MAX_TEXT_LENGTH}
        placeholder="Call the plumber tomorrow about the leaking tap, ask for the price first…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void suggest();
          }
        }}
      />
      <div className="task-suggest__row">
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => void suggest()}
          disabled={busy || !text.trim()}
        >
          {busy ? "Thinking…" : "Suggest name and notes"}
        </button>
        <span className="task-suggest__status" role="status">
          {canUndo && "Filled in below."}
        </span>
        {canUndo && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              onFill(last.before);
              setLast(null);
            }}
          >
            Undo
          </button>
        )}
      </div>
      {error && (
        <p className="task-suggest__error" role="alert">
          Could not get a suggestion: {error}
        </p>
      )}
    </div>
  );
}
