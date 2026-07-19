# Inline Entry Editing Design

**Date:** 2026-07-19  
**Status:** Approved for implementation planning

## Purpose

Replace the diary entry’s “Edit → wizard form” flow with Notion/Linear-style always-editable documents. Creating and editing share one surface. New entries start sparse; optional reflection sections are added only when the user wants them.

## Problem

Today, reading an entry and editing it are different experiences:

- `/diary/[id]` is read-only with an Edit button
- `/diary/[id]/edit` and `/new` use `EntryEditor`, a full-template form with every section always present and an explicit Save

That forces every entry into the same template and breaks the reading context when making a small change.

## Goals

- One always-editable entry document at `/diary/[id]`
- “New entry” creates a minimal blank draft and opens that same document
- Default sections only: date, what I worked on, screenshots, next step
- Optional sections (decision, went wrong, learned) appear only after the user adds them
- Sticky empty optional sections (presence is intentional); remove returns them to hidden
- Autosave with subtle status feedback
- Untouched blank drafts stay out of the diary list (no automatic deletion in V0)

## Non-goals

- Freeform / arbitrary Notion blocks
- Automatic deletion or garbage-collection of blank drafts
- Collaborative editing, offline sync, or conflict resolution beyond last-write-wins autosave
- Changing the set of reflection prompts (only changing when they appear)

## Data model

### Entry shape

```ts
interface Entry {
  id: string;
  entryDate: string; // YYYY-MM-DD
  solving: string; // always present; "" when empty
  nextStep: string; // always present; "" when empty
  decisions: string | null; // null = hidden; "" = visible empty; text = content
  wentWrong: string | null;
  learned: string | null;
  createdAt: string;
  updatedAt: string;
}
```

### Presence rules

| Value | Meaning |
| --- | --- |
| `null` | Section not on the page |
| `""` | Section visible, empty |
| non-empty string | Section visible with content |

UI and domain checks for optional section presence **must** use `value !== null`, never truthiness.

Removing an optional section sets that field to `null` (content discarded).

### New draft defaults

```ts
{
  solving: "",
  nextStep: "",
  decisions: null,
  wentWrong: null,
  learned: null,
  entryDate: <today>,
  // id, createdAt, updatedAt as usual
}
```

### Content vs intent

Domain helpers live in `entry-rules` (names may vary slightly in implementation):

- **`hasContent(entry, screenshots)`** — true if any non-null text field has trimmed length > 0, or there is at least one screenshot.
- **`hasUserIntent(entry, screenshots)`** — true if `hasContent(entry, screenshots)` **or** any optional field is `!== null` (including empty string).

Notes:

- An untouched blank draft (`solving`/`nextStep` empty, all optionals `null`, no screenshots) has neither content nor intent.
- Adding an optional section and leaving it empty **is** intent; the entry stays list-visible and the empty section remains after reload.
- Typing into `solving` or `nextStep`, or attaching a screenshot, is content (and therefore also intent).

When checking text for content, skip `null` fields; never call `.trim()` on `null`.

### Diary list

Show entries where `hasUserIntent(entry, screenshots)` is true. V0 joins screenshot presence when building the list (count or boolean per entry from the screenshots repository / store). Untouched blanks stay hidden.

## Normalization (persistence boundary)

Prefer **one-time normalization at the load/persistence boundary**, not scattered migrate-on-read checks in components.

- On read (store / repository): normalize legacy entries into the canonical shape before returning to UI.
- On write: persist the canonical shape.
- UI always receives and works with one consistent normalized `Entry`.

### Legacy migration rules

For optional fields (`decisions`, `wentWrong`, `learned`):

- Missing / undefined → `null`
- Non-empty string → keep as-is (section stays visible)
- Empty string `""` → `null` (so old full-template empties do not suddenly show every optional section)

Always-present fields (`solving`, `nextStep`): coerce missing to `""`.

Normalization belongs in the storage layer (or a single shared `normalizeEntry` used only there), not in feature components.

## Routes & navigation

| Route | Behavior |
| --- | --- |
| `/new` | Create minimal draft via repository, then redirect to `/diary/[id]` |
| `/diary/[id]` | Always-editable entry document |
| `/diary/[id]/edit` | Removed; redirect to `/diary/[id]` if a stub is needed for bookmarks |
| Diary list | Link to `/diary/[id]` only; remove Edit affordances that open the wizard |

Delete remains available on the entry page (and optionally on the list).

## Product experience

### Entry document

Same document-like reading layout as today’s entry view, but every default field is editable in place:

1. **Date** — inline date control
2. **What did you work on?** — always visible
3. **Screenshots** — always present; add / caption / reorder / remove inline
4. **Next step** — always visible
5. Optional sections — only when `!== null`
6. **+ Add section** — offers only optional sections that are currently `null`; choosing one sets `null` → `""` and focuses the field

Each optional section has a subtle overflow control: **••• → Remove section** (sets field to `null`).

No Edit button. No explicit Save button on the entry page.

### Save status

Keep status very subtle:

- Show **Saving…** while a persistence request is in flight
- Show **Saved** briefly after success, then clear it (not permanently visible)
- Keep error messaging visible until a later save succeeds or the user resolves the failure

### Autosave

- Local state updates immediately on edit
- Debounce persistence (~400–600ms) for text/date edits
- Add/remove section and screenshot mutations may use a shorter debounce or save promptly
- On failure: keep local state, show error, retry on the next successful edit cycle

Blank drafts are persisted on create so sticky optional sections and date survive reload. Untouched blanks are simply **hidden from the diary list** via `hasUserIntent`; V0 does **not** auto-delete them.

## Architecture

### Components

- Evolve `EntryView` into the always-editable entry document (single primary surface on `/diary/[id]`).
- Retire `EntryEditor` as create/edit wizard.
- `/new` becomes a thin client page/action: create draft → navigate.
- Reuse screenshot field behavior; restyle to fit the document if needed.
- Small UI pieces as needed: inline section field, add-section menu, section overflow menu.

### Data flow

1. Load normalized entry + screenshots
2. User edits → local state
3. Debounced save of entry + screenshot ops
4. Diary list filters with intent (+ screenshots)

### Error handling

- Storage/network save failure: status error remains until resolved; do not navigate away or wipe local edits
- Not-found entry: same empty/not-found treatment as today, with a path to write a new entry

## Testing

Focused coverage:

- Domain: `null` vs `""` presence; `hasContent` / `hasUserIntent`; remove → `null`; skip trim on null
- Normalization at boundary: legacy `""` optional → `null`; content preserved
- Entry page: new draft shows only default sections; add/remove optional; autosave; remove Edit/wizard chrome
- `/new` create-and-redirect
- List hides untouched blanks; shows entries with empty-but-added optional sections
- E2E critical flow updated for non-wizard create/edit

## Migration / rollout of code

1. Update `Entry` type and `entry-rules`
2. Add `normalizeEntry` at fs-store / repository boundary
3. Build always-editable entry document; wire autosave
4. Change `/new` to create-and-redirect; remove edit route and wizard usage
5. Filter diary list; update unit and e2e tests

## Open decisions (resolved)

| Topic | Decision |
| --- | --- |
| Edit interaction | Always editable (no mode toggle) |
| Creation | Immediate blank draft → same page |
| Optional sections | Opt-in via + Add section; sticky when empty |
| Presence encoding | `string \| null` (Approach 1) |
| Empty optional after reload | Keep (sticky); remove via ••• |
| Blank drafts | Hide from list only; no auto-delete in V0 |
| Save chrome | Ephemeral Saved; persistent errors |
| Migration | Normalize at load/persistence boundary only |
