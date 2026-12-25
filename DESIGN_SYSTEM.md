# Design system

How the TaskAtHandFE UI is put together, so new views look like they belong. The look is calm: one sunrise over every page, pale green-white surfaces, a deep teal accent, and saffron and gold kept for what the user has earned.

## Layers

| Layer | File | What lives there |
| --- | --- | --- |
| Tokens | `src/index.css` | Every colour, shadow, radius, type size, motion value. Light/dark pairs via `light-dark()`. |
| Primitives | `src/styles/ui.css` | `.btn`, `.icon-btn`, `.input`/`.textarea`/`.field`, `.chip`, `.segmented`, `.card`, `.alert`, `.empty-message`, the shared section card (`.readme-section`…), modal (`.ui-modal*`), page header (`.page-header*`). |
| Components | `src/components/*` | `Modal` (dialog behaviour), `Icon` (stroke icon set — includes `indent` / `outdent` for the Journal's nesting buttons and `grip-vertical` for the task drag handle), `AddButton` (the view's "+"), `TaskCard`. |
| Feature CSS | `src/components/<X>/<X>.css` | Only layout specific to that component. **No hex colours, no `@media (prefers-color-scheme)` blocks** — use tokens. |

## Tokens (use these names, never raw values)

- Surfaces: `--bg` (canvas), `--bg-sidebar`, `--surface` (cards), `--surface-raised` (modals), `--surface-hover`, `--surface-sunken` (tracks, chips), `--overlay`.
- Lines: `--border`, `--border-strong` (inputs, outlines).
- Text: `--text`, `--text-muted` (secondary), `--text-subtle` (meta, placeholders), `--text-on-accent`.
- Accent: `--accent`, `--accent-hover`, `--accent-soft` (tinted bg), `--accent-text` (accent-coloured text), `--focus-ring`.
- Status, each as solid / `-soft` bg / `-text`: `--success*`, `--danger*` (+ `--danger-hover`), `--warning*`, `--info*`.
- Progress: `--sun`, `--gold`, `--streak` (lit beads, the sun, flames, kept days), `--earned` (text of the same meaning), `--moment` (a celebration's card) and `--streak-unlit` (the same shapes before they are earned). Reserved for things the user has done — never for buttons or decoration. `--trip` and `--duty` mark vacation and on-call days on calendars.
- View hues (`--hue-*`): all the accent now, except `--hue-vacation` and `--hue-oncall`. The colour on a page comes from its sky, not from a hue per page.
- Journal paper (the Journal view's page only — don't reuse elsewhere): `--paper`, `--paper-edge` (pages peeking out underneath), `--paper-fold` (folded corners), `--paper-back` (the back of a turning leaf), `--paper-spine` (shadow at the binding), `--paper-rule` (ruled lines), `--paper-margin` (red margin line), `--ink`, `--ink-muted`, `--ink-subtle` (placeholders, meta), `--ink-stamp` (the Today/Yesterday stamp). The page keeps the app's handwritten face but turns `font-synthesis: weight` back on so bold formatting shows.
- Elevation: `--shadow-xs|sm|md|lg`. Radius: `--radius-xs(4) sm(6) md(8) lg(12) xl(16) full`.
- Type: `--font-sans` is **Figtree** for lists, labels and numbers; `--font-hand` is **Patrick Hand** for page titles, the Journal and quotes (`.hand`). Both load from Google Fonts in `index.html`; `--font-mono` for times. Sizes `--text-xs(13) sm(14) base(15) md(16) lg(17) xl(19) 2xl(28)`. Patrick Hand ships one weight and is never faux-bolded (`font-synthesis: none`).
- Motion: `--duration-fast` (120ms), `--duration` (180ms), `--ease`.

Theme: `:root` follows the OS (`color-scheme: light dark`); the sidebar theme button pins `html[data-theme="light|dark"]` (`src/hooks/useTheme.ts`, persisted in `localStorage["tah-theme"]`, applied pre-paint by the inline script in `index.html`). Because every token is a `light-dark()` pair, components never need their own dark-mode rules.

## Layout

- **Shell** (`App.tsx` / `App.css`, pages in `src/pages.ts`): sidebar (brand `h1`, five main pages, three quieter ones, theme) + main column. On a phone the sidebar is a **bottom bar** with the five main pages and More.
- **Sky** (`components/Sky`): the band at the top of every page, tall on Today and slim elsewhere, holding the page title, one bead per task due, the sun and, off Today, the Next bar. Its height changes at once, never animated.
- **Page tabs** (`.page-tabs`): a page's views, under its title. Views of one page are never separate menu items.
- **Blocks and columns** (`.block`, `.columns`): a page's titled sections, side by side when there is room. `.list-row` for simple rows, `.choice(s)` for pick-one buttons, `.plan-alert` for an offer the user can take or leave.
- **Mala** (108 beads), **Moment** (a celebration, shown once, closes itself or by Escape), **MonthCalendar** (trips and shifts).
- **Page header**: every view starts with `.page-header` (title `h2` + one-line description) rendered by `App.tsx`. A panel's toolbar (its `AddButton`, plus any compact controls) carries the class `page-actions` and is lifted into the header row, top right (`.app-view--panel .page-actions`). Panels must not render their own view title.
- **Section card**: `.readme-section` > `.readme-heading` (`.readme-heading__title` holding the `h2.readme-heading__text` and an optional `.readme-heading__count`, then actions) > `.readme-tasks` rows. Used by the todo, By Date, Goals, Projects, Insights. Keep the count *outside* the `h2` — e2e reads heading text exactly.
- **Rows**: `.task-card` markup (checkbox / body with `__name` over a `__meta` line / `__actions`). Secondary actions are hidden until hover/focus on pointer devices (`@media (hover: hover)`), always visible on touch. In a header's list each row also has a `.task-card__grip` drag handle before the checkbox — **always visible** (quiet `--text-subtle` at 55% at rest, `--text-subtle` on row hover, accent on its own hover/focus/drag); the dragged row is `.task-card--lifted` (raised surface, `--shadow-md`, accent ring). Reordering goes through `ReorderableList`, never per-row arrows.
- **View by** (`.view-by`): a page's grouping choice is a labelled native select in `.page-header__actions`, left of the "+". One page with a choice, not two sidebar items showing the same tasks.
- **Collapsible sections**: Tasks headers, By date groups, Goals, Projects and Events end their heading row with a `SectionToggle` — a chevron icon button (`.readme-heading__add-btn.section-toggle`, `aria-expanded`, named "Collapse/Expand <name>") at the **very right**, after every other control; the chevron points right when collapsed and turns down when open. The name stays plain `<h2 class="readme-heading__text">` text. Collapsed: `.readme-section--collapsed` drops the heading's rule, a `.readme-section__preview` line names what's inside, and the body (`.readme-tasks`) gets `hidden`. State comes from `useCollapsedSections` — every section starts open (Events keeps its own first-open accordion state).
- **Draggable rows**: every reorderable row starts with a `GripButton` (`.grip-btn`, grip-vertical; rows keep their BEM hook such as `.task-card__grip`, `.events-panel__task-grip`, `.lifeevents-panel__grip`, `.calls-panel__grip`) and sits in a `ReorderableList`; the dragged row gets the generic `[data-reorder-lifted]` lift (raised surface, `--shadow-md`, accent ring) from `ReorderableList.css`. Rows give the grip their left inset (padding-left ≈ 4px) and pull it next to their first control. Lists of very short rows (an event's tasks) may flow into CSS columns; such a `ReorderableList` takes `layout="grid"` so drags move across columns. The Events task list is the one list whose grips aren't always shown: its heading's ⇅ toggles a reorder mode where the grip takes the checkbox's place.
- **Draggable sections**: Tasks headers, goal, project and event cards sit in a `ReorderableList` (`.readme-headers`, `.goals-panel__list`, `.projects-panel__list`, `.events-panel__list`); each `.readme-section--sortable` heading starts with a `.readme-heading__grip` (same look as the task grip), and the dragged card is `.readme-section--lifted` (`--shadow-md` + accent ring). Header cards are spaced, so the passed cards slide by height + gap (`rowPitch`).

## Components & patterns

- **Buttons**: one primary action per surface (`.btn--primary`); Cancel is `.btn--secondary`; destructive confirm is `.btn--danger`; low-emphasis is `.btn--ghost`; tinted call-to-action is `.btn--soft`. Sizes: default 34px, `.btn--sm` 28px.
- **Icon buttons**: `.icon-btn` (30px, ghost). Add `.icon-btn--danger` for delete. Use `<Icon name="…" />`, never pasted SVG paths.
- **The view "+"**: always `<AddButton ariaLabel="Add …" />` (solid accent square); the aria-label is the e2e contract.
- **Modals**: wrap content in `<Modal onClose className="<block>" overlayClassName="<block>__overlay" labelledBy="<title id>">`. It provides `role="dialog"`, Escape-to-close from anywhere, drag-safe overlay close, focus in/restore and scroll lock. Inside: `h3.ui-modal__title` (+ optional `.ui-modal__subtitle` / `.ui-modal__description`), fields, then `.ui-modal__actions` with Cancel (secondary) then the primary/danger button. Keep each modal's BEM classes alongside the shared ones (e2e targets them).
- **Fields**: `.field` > `.field__label` + `.input` / `.textarea` (+ `.field__hint`).
- **Chips**: `.chip` + `--accent|success|danger|warning|info|outline` for status/meta. Dates: today = success, overdue = danger (with the word, not colour alone), recurring = info.
- **Segmented choices** (modes, frequencies, weekday pickers): `.segmented` + `.segmented__btn(--active)`, or pill buttons styled with the same tokens.
- **Empty / loading / note text**: `.empty-message`. Errors: `.alert.alert--danger` (the todo's `Action failed: …` alert is sticky and dismissible).

## Accessibility checklist

- Every icon-only button has an `aria-label` (and `title` tooltip).
- Status is never colour-only (Today/Overdue words, dashed vs solid, icons).
- Text contrast ≥ 4.5:1 on its surface for both themes (the token pairs are chosen for this).
- Visible keyboard focus (`:focus-visible` ring); hover-revealed actions also reveal on `:focus-within`.
- `prefers-reduced-motion` disables animations globally.
