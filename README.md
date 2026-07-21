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
- Export the complete diary as a portable ZIP bundle
- Import a bundle with Replace, Keep existing, or Import as copy conflict choices

## Local Markdown storage

Entries and screenshots are written to a `data/` folder in this project. Each entry is a readable Markdown document stored together with its image assets:

```text
data/
  entries/
    <entry-id>/
      entry.md
      assets/
        <screenshot-id>.png
```

`entry.md` uses YAML front matter for dates, IDs, optional-section visibility, and screenshot metadata. Its body contains ordinary Markdown sections and relative image links, so the document remains useful in standard Markdown editors. PNG, JPEG, WebP, and GIF assets are supported by the storage format; the current upload interface accepts PNG, JPEG, and WebP.

Valid direct edits to `entry.md` appear on the next application read. Keep the known front-matter fields, section headings, and asset paths intact. Front-matter fields unknown to this application are preserved when the entry is subsequently edited in the UI.

Any browser hitting the same local server sees the same diary. `data/` is gitignored by default. Deleting the folder, or running the app from a different checkout, will not preserve those entries unless you export or copy them first.

### Legacy data

On startup, the application migrates entries from the previous `entries.json`, `screenshots.json`, and `files/` layout when no Markdown entry with the same ID exists. It verifies each converted entry and leaves the legacy files untouched as a backup. Markdown entries are authoritative after migration.

## Export and import

The Diary page can export the complete local diary as `designer-diary-YYYY-MM-DD.zip`. A bundle contains:

```text
manifest.json
entries/<entry-id>/entry.md
entries/<entry-id>/assets/<screenshot-id>.<extension>
```

`manifest.json` records bundle format version `1`, the application version, export time, and entry count. Export includes all persisted entries and screenshots, including untouched drafts.

Import checks the complete ZIP before writing live diary data. When an entry ID already exists, choose one outcome per conflict:

- **Replace** removes the existing entry and its screenshots, then installs the bundled version.
- **Keep existing** skips that bundled entry.
- **Import as copy** preserves both versions by creating new entry and screenshot IDs.

Apply to all conflicts repeats one selected outcome across the remaining conflicts. Import rejects malformed manifests, unsafe paths, unsupported versions, duplicate paths, missing assets, and bundles over the configured file-count or size limits.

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
data/             Per-entry Markdown documents and screenshot assets
e2e/              Browser journeys
```

Feature components talk to typed repositories. The browser uses `createHttpRepositories()` against `/api/*`; the server writes through `createFsStore()`.

## Intentionally deferred

- AI / LLM assistance
- GitHub, Linear, or other integrations
- Authentication, teams, analytics
- Cloud sync
- Mood tracking, timers, and project portfolios
