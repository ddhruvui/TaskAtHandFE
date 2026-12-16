/**
 * Journal and task-notes text formatting.
 *
 * Journal lines and notes — and task / project-task `notes` (edited with
 * `components/RichNotesField`, shown with `components/FormattedText`) — are
 * stored as plain strings with inline markers —
 * `**bold**`, `__underline__`, `~~strike~~` — so the web app (contenteditable)
 * and Shleeji (TextInput) can both read and write them and the backend never
 * stores HTML. A backslash escapes a marker character (`\*`, `\_`, `\~`) and
 * itself (`\\`).
 *
 * Markers are *toggles*: each `**` flips bold, wherever it sits, so styles can
 * nest or overlap in any order and an unclosed marker just runs to the end.
 *
 * Shleeji mirrors the pure part of this file in `utils/journalMarkup.js` —
 * change both together.
 */

export interface Run {
  text: string;
  b: boolean;
  u: boolean;
  s: boolean;
}

type Style = Pick<Run, "b" | "u" | "s">;

const MARKERS: [keyof Style, string][] = [
  ["b", "**"],
  ["u", "__"],
  ["s", "~~"],
];
const MARKER_CHARS = new Set(["*", "_", "~"]);
const PLAIN: Style = { b: false, u: false, s: false };

const sameStyle = (a: Style, b: Style) => a.b === b.b && a.u === b.u && a.s === b.s;

/** Split marked-up text into styled runs. Adjacent runs never share a style. */
export function parseMarkup(markup: string): Run[] {
  const runs: Run[] = [];
  const style: Style = { ...PLAIN };
  let text = "";
  const flush = () => {
    if (text) runs.push({ text, ...style });
    text = "";
  };
  let i = 0;
  while (i < markup.length) {
    const ch = markup[i];
    if (ch === "\\" && i + 1 < markup.length) {
      text += markup[i + 1];
      i += 2;
      continue;
    }
    const marker = MARKERS.find(([, m]) => markup.startsWith(m, i));
    if (marker) {
      flush();
      style[marker[0]] = !style[marker[0]];
      i += 2;
      continue;
    }
    text += ch;
    i += 1;
  }
  flush();
  return mergeRuns(runs);
}

/** Join neighbouring runs that share a style and drop empty ones. */
export function mergeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last, r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

/**
 * Escape a run's text. `\` is always escaped; a marker character only where it
 * could be misread — next to the same character, or at the run's edge (where
 * it would touch a marker).
 */
function escapeRunText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") out += "\\\\";
    else if (
      MARKER_CHARS.has(ch) &&
      (i === 0 || i === text.length - 1 || text[i - 1] === ch || text[i + 1] === ch)
    )
      out += "\\" + ch;
    else out += ch;
  }
  return out;
}

/** Turn styled runs back into marked-up text (styles closed at the end). */
export function serializeRuns(runs: Run[]): string {
  let out = "";
  let cur: Style = { ...PLAIN };
  for (const r of mergeRuns(runs)) {
    for (const [key, m] of MARKERS) {
      if (cur[key] !== r[key]) out += m;
    }
    cur = { b: r.b, u: r.u, s: r.s };
    out += escapeRunText(r.text);
  }
  // Close innermost-first, so "**b__bu__**" round-trips.
  for (const [key, m] of [...MARKERS].reverse()) if (cur[key]) out += m;
  return out;
}

/** The text a reader sees, with the markers stripped. */
export function plainText(markup: string): string {
  return parseMarkup(markup)
    .map((r) => r.text)
    .join("");
}

/** True when a line or note has nothing but whitespace (and markers). */
export function isBlankMarkup(markup: string): boolean {
  return plainText(markup).trim() === "";
}

/* ── HTML (web only) ───────────────────────────────────────────────────── */

const escapeHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function runsToInlineHtml(runs: Run[]): string {
  return runs
    .map((r) => {
      let h = escapeHtml(r.text);
      if (r.s) h = `<s>${h}</s>`;
      if (r.u) h = `<u>${h}</u>`;
      if (r.b) h = `<b>${h}</b>`;
      return h;
    })
    .join("");
}

/**
 * Safe HTML for a contenteditable or a read-only view. All text is escaped, so
 * nothing stored can inject markup. `multiline` renders each line as a block
 * (`<div>…</div>`, `<div><br></div>` for an empty one), which is how browsers
 * lay out a multi-line contenteditable; otherwise newlines become `<br>`.
 */
export function markupToHtml(markup: string, multiline = false): string {
  const runs = parseMarkup(markup);
  if (!multiline) return runsToInlineHtml(runs).replace(/\n/g, "<br>");
  if (markup === "") return "";
  const lines: Run[][] = [[]];
  for (const r of runs) {
    r.text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ ...r, text: part });
    });
  }
  return lines.map((l) => `<div>${l.length ? runsToInlineHtml(l) : "<br>"}</div>`).join("");
}

const BLOCK_TAGS = new Set(["DIV", "P", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);

function styleOf(el: HTMLElement, parent: Style): Style {
  const next = { ...parent };
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") next.b = true;
  if (tag === "U" || tag === "INS") next.u = true;
  if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.s = true;
  const st = el.style;
  if (st) {
    const w = st.fontWeight;
    if (w === "bold" || w === "bolder" || Number(w) >= 600) next.b = true;
    else if (w === "normal" || w === "lighter" || (w !== "" && Number(w) < 600)) next.b = false;
    const deco = `${st.textDecorationLine || ""} ${st.textDecoration || ""}`;
    if (deco.includes("underline")) next.u = true;
    if (deco.includes("line-through")) next.s = true;
  }
  return next;
}

/**
 * Read a contenteditable back into marked-up text. Handles the markup browsers
 * produce for B/U/S (`<b>`, `<u>`, `<strike>`, styled `<span>`s) and the
 * `<div>`/`<br>` structure of line breaks; anything else contributes only its
 * text. With `multiline` false, line breaks become spaces.
 */
export function htmlToMarkup(root: Node, multiline = false): string {
  const runs: Run[] = [];
  let lineHasContent = false;
  const pushText = (text: string, style: Style) => {
    if (!text) return;
    runs.push({ text, ...style });
    lineHasContent = true;
    endsWithBlockClose = false;
  };
  // A block's closing newline only terminates its line; the very last one is
  // dropped at the end so "<div>a</div>" reads as "a", not "a\n".
  let endsWithBlockClose = false;
  const newline = (blockClose = false) => {
    runs.push({ text: "\n", ...PLAIN });
    lineHasContent = false;
    endsWithBlockClose = blockClose;
  };
  const hasBlockChild = (el: Element) =>
    Array.from(el.children).some((c) => BLOCK_TAGS.has(c.tagName));

  const walk = (node: Node, style: Style, isRoot: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText((node.textContent || "").replace(/\u00a0/g, " "), style);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") {
      // A <br> that ends its block is the browser's placeholder, not a break.
      const parent = el.parentNode as Element | null;
      const isLast = !el.nextSibling;
      if (!(isLast && parent && (BLOCK_TAGS.has(parent.tagName) || parent === root))) newline();
      return;
    }
    const block = !isRoot && BLOCK_TAGS.has(el.tagName);
    if (block && lineHasContent) newline();
    const st = isRoot ? style : styleOf(el, style);
    el.childNodes.forEach((c) => walk(c, st, false));
    if (block) {
      if (lineHasContent) newline(true);
      else if (!hasBlockChild(el) && (el.textContent || "") === "") newline(true);
    }
  };
  walk(root, { ...PLAIN }, true);

  if (endsWithBlockClose) runs.pop();
  let merged = mergeRuns(runs);
  if (!multiline) merged = merged.map((r) => ({ ...r, text: r.text.replace(/\n/g, " ") }));
  return serializeRuns(merged);
}
