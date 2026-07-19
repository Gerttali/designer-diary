# Dev Diary

A lightweight, local-first daily product development diary. Structured fields replace Notion template busywork — you fill in what you worked on, optional reflections, and screenshots; the app handles presentation.

## What works

- Home overview with this week’s strip, continue card, and weekly progress list
- Create a dated diary entry (defaults to today) — opens an always-editable document
- Default sections: what you worked on, screenshots, next step
- Optional reflections (decision, went wrong, learned) via **+ Add optional section**
- Drag-and-drop or upload multiple screenshots, with captions and reorder
- Debounced autosave to disk via the local app server
- Chronological diary list (hides untouched blank drafts)
- Inline edit or delete existing entries

## Important local-storage note

Entries and screenshots are written to a `data/` folder in this project (JSON + image files). Any browser hitting the same local server sees the same diary.

`data/` is gitignored by default. Deleting the folder, or running the app from a different checkout, will not preserve those entries.

## Requirements

- Node.js 20 or newer
- pnpm 11 or newer

## Run locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The root route is Home (weekly progress).

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

## Architecture

```text
app/              Next.js routes and global layout
components/       Application shell and UI primitives
domain/           Entry model, intent/content rules, normalization
features/entry/   Screenshot field
features/diary/   Chronological list and always-editable entry document
features/home/    Weekly overview (strip, continue, progress)
lib/storage/      Repository interfaces, filesystem store, HTTP client
data/             Local diary files created at runtime
e2e/              Browser journeys
```

Feature components talk to typed repositories. The browser uses `createHttpRepositories()` against `/api/*`; the server writes through `createFsStore()`.

## Intentionally deferred

- AI / LLM assistance
- GitHub, Linear, or other integrations
- Authentication, teams, analytics
- Cloud sync and export/import
- Mood tracking, timers, and project portfolios

