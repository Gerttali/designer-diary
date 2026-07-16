# Designer Diary

Designer Diary is a local-first progress translator for product designers. It turns rough notes, screenshots, Git summaries, and reflection into a durable **Proof of Progress** for each workday.

The first version is intentionally manual and single-user. It establishes the project, diary, and end-of-day ritual framework before adding accounts, teams, cloud sync, or AI.

## What works

- Named projects with archive and explicit cascading deletion
- A three-stage Capture → Reflect → Close daily ritual
- Rough notes, pasted Git summaries, mood, energy, and structured reflection
- Screenshot validation, compression, captioning, ordering, and removal
- Debounced local autosave with clear save and failure states
- Editable completed entries
- Derived Proof of Progress cards with evidence counts
- Cross-project diary history and project-specific timelines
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

The browser suite verifies the critical journey: create a project, capture notes and screenshot evidence, complete a Proof of Progress, reload the same entry, and revisit it from Diary.

## Architecture

```text
app/                 Next.js routes and global layout
components/          Application shell and reusable UI primitives
domain/              Framework-independent records, validation, and proof projection
features/projects/   Project management and project timelines
features/ritual/     Capture, Reflect, Close, screenshots, and Proof card
features/diary/      Cross-project chronological history
lib/storage/         Repository interfaces and Dexie/IndexedDB implementation
e2e/                 Persistent browser journeys and visual smoke checks
```

Feature components consume typed repository interfaces rather than IndexedDB directly. `createDexieRepositories()` is the current implementation; a future cloud-backed repository can replace it without rewriting domain rules or feature components.

Proof of Progress is derived from its Entry and Screenshot records. It is not stored separately, so the card cannot drift out of sync when an entry is edited.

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
