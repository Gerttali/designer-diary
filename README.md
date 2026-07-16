# Designer Diary

Designer Diary is a local-first progress translator for product designers. It turns rough notes, screenshots, Git summaries, and reflection into durable day pages of independent topic cards.

The first version is intentionally manual and single-user. It establishes projects, the day page, and diary history before adding accounts, teams, cloud sync, or AI.

## What works

- Named projects with archive and explicit cascading deletion
- A single, always-editable day page — no ritual stages, no draft/completed status
- An open-ended list of topic cards per day, each with its own title, problem, went-wrong, learned, and next-step fields
- Screenshot validation, compression, captioning, ordering, and removal, scoped per topic
- Debounced local autosave with clear save and failure states
- Cross-project diary history and project-specific timelines, rendered as topic-card summaries
- Responsive navigation and keyboard-operable form controls

## Important local-storage note

All projects, entries, and screenshots live in IndexedDB in the current browser profile. There is no server copy.

Clearing site data, using a different browser profile, or moving to another device will not preserve the diary. Export, import, accounts, and cloud synchronization are intentionally deferred from this version.

## Requirements

- Node.js 20 or newer
- pnpm 11 or newer

## Run locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The root route redirects to `/today`; when the diary is empty, create a project first.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

The browser suite verifies the critical journey: create a project, add several topic cards with screenshot evidence, reload the same day, and revisit those topics from Diary.

## Architecture

```text
app/                 Next.js routes and global layout
components/          Application shell and reusable UI primitives
domain/              Framework-independent records and topic validation
features/projects/   Project management and project timelines
features/diary-day/  The day page, topic cards, and screenshot input
features/diary/      Cross-project chronological history
lib/storage/         Repository interfaces and Dexie/IndexedDB implementation
e2e/                 Persistent browser journeys and visual smoke checks
```

Feature components consume typed repository interfaces rather than IndexedDB directly. `createDexieRepositories()` is the current implementation; a future cloud-backed repository can replace it without rewriting domain rules or feature components.

A day's record is its ordered list of topic cards — there is no separate derived summary, so nothing can drift out of sync with its source topics.

## Screenshot handling

JPEG, PNG, and WebP files up to 15 MB are accepted. Small files remain unchanged; larger images are scaled to a maximum 2000-pixel edge and encoded as WebP at 82% quality before being stored locally.

## Intentionally deferred

- Onboarding
- Authentication and accounts
- Team collaboration
- Cloud synchronization
- Automated Git ingestion
- AI-assisted reflection
- Exa-backed research capture
- Portfolio and case-study timelines
- Data export and import

The approved product design and implementation plan live under `docs/superpowers/`.
