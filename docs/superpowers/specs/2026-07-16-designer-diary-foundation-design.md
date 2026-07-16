# Designer Diary Foundation Design

**Date:** 2026-07-16  
**Status:** Approved for implementation planning

## Purpose

Designer Diary is a progress translator for product designers. It turns fragmented evidence—rough notes, screenshots, Git summaries, and optional mood or energy—into an honest daily record of what moved forward and why it mattered.

The product addresses both a practical and emotional problem. Designers often work for hours while visible progress remains small, evidence is spread across tools, and reconstructing the significance of the work becomes administrative labor. Designer Diary should help users see that their work counted without exaggerating it.

The core feature is **Proof of Progress**: a compact end-of-day card containing a progress narrative, evidence, product impact, decisions, friction, and the next move.

## V1 Scope

V1 is a single-user, local-first web application. It establishes the complete manual diary loop without accounts, cloud synchronization, AI generation, or third-party integrations.

The user can:

- Create and manage named projects.
- Create one or more progress entries per day, each belonging to one project.
- Capture rough notes, a pasted Git summary, screenshots, and optional mood and energy.
- Reflect on progress, product impact, decisions made, open friction, and the next step.
- Complete an entry and view it as a Proof of Progress card.
- Edit completed entries.
- Browse a reverse-chronological diary across projects.
- View a project-specific progress timeline.

V1 deliberately excludes:

- Onboarding
- Accounts and authentication
- Team collaboration
- Cloud synchronization
- AI-generated narratives
- Automated Git ingestion
- Exa search
- Portfolio or case-study generation
- Data export and import

Exa remains a future integration option for research capture or enrichment. The supplied setup guide was checked against Exa's current official documentation; its core API guidance is current, while the canonical documentation is now published under `exa.ai/docs` rather than the supplied `docs.exa.ai` host.

## Product Experience

The app opens directly into **Today**. The experience is an intentional end-of-day ritual rather than a conventional analytics dashboard. If no project exists, the first empty state asks the user to create one.

Each entry moves through three stages:

1. **Capture** — select a project and record rough notes, a Git summary, screenshots, and optional mood or energy.
2. **Reflect** — write the progress narrative, product impact, decisions made, open friction, and next step.
3. **Close** — review and complete the Proof of Progress card.

Drafts autosave throughout the ritual. Completing an entry changes its status but does not lock it; completed entries remain editable.

Supporting areas:

- **Diary** displays drafts and completed entries in reverse chronological order across all projects.
- **Projects** lists active and archived projects.
- **Project timeline** displays all entries for one project in reverse chronological order.

## Information Architecture

Primary routes:

- `/today` — the Capture → Reflect → Close ritual
- `/diary` — chronological history across projects
- `/projects` — project list and project creation
- `/projects/[id]` — a project's progress timeline

The root route redirects to `/today`.

## Visual and Interaction Direction

The initial direction is **Focus Ritual**. It uses a calm, dark workspace to reduce distraction, a warm paper treatment for the Proof of Progress card, and one bright accent to indicate forward motion.

The persistent desktop navigation contains Today, Diary, and named projects. On smaller screens, navigation collapses without changing the ritual stages or data hierarchy.

The implementation must keep visual tokens and primitives separate from feature behavior. The current visual direction is a starting point, not a permanent design system; a later visual overhaul should not require changes to diary logic or storage.

Accessibility requirements include keyboard-operable controls, visible focus states, semantic form labels, sufficient contrast, and meaningful status announcements for autosave.

## Technical Architecture

The application uses:

- Next.js with the App Router
- TypeScript
- Tailwind CSS
- IndexedDB for local persistence
- A small IndexedDB wrapper such as Dexie, selected during implementation planning

The application has no backend in V1. It must remain deployable as a standard Next.js application without server-side data dependencies.

Feature components consume typed repositories rather than IndexedDB directly. Repository interfaces form a replacement boundary so a future cloud implementation can be introduced without changing pages or domain logic.

Suggested boundaries:

- **Domain:** record types, validation, evidence counts, entry status rules, and Proof of Progress projection
- **Repositories:** project, entry, and screenshot persistence interfaces plus IndexedDB implementations
- **Features:** project management, daily ritual, diary, and project timeline
- **UI:** reusable primitives, layout, visual tokens, and status feedback

## Data Model

### Project

- `id`
- `name`
- `description`
- `color`
- `createdAt`
- `updatedAt`
- `archivedAt` or `null`

### Entry

- `id`
- `projectId`
- `entryDate`
- `status`: `draft` or `completed`
- `roughNotes`
- `gitSummary`
- `mood` or `null`
- `energy` or `null`
- `progressNarrative`
- `productImpact`
- `decisions`
- `friction`
- `nextStep`
- `createdAt`
- `updatedAt`
- `completedAt` or `null`

### Screenshot

- `id`
- `entryId`
- `blob`
- `mimeType`
- `caption`
- `sortOrder`
- `createdAt`

The Proof of Progress card is a projection of Entry and Screenshot data, not a separate persisted record. This prevents the card from drifting out of sync with its source entry.

## Persistence and Data Flow

When a user edits a field, local form state updates immediately and a debounced autosave writes the draft through the entry repository. The interface reports Saving, Saved locally, or Couldn't save.

Screenshot uploads validate type and size, compress large images in the browser, and then save blobs through the screenshot repository. Image object URLs are created only for display and revoked when no longer needed.

Completing an entry validates the required reflection fields, sets the entry status and completion timestamp, and renders the Proof of Progress projection. Reopening and editing a completed entry updates the same source record.

Diary and project timelines query repositories by date and project, then render domain projections. Components do not perform storage queries directly.

## Validation and Error Handling

The minimum completion requirement is a selected project and non-empty progress narrative. Evidence, mood, energy, Git summary, product impact, decisions, friction, and next step remain optional so the ritual does not punish an uneven workday.

If IndexedDB is unavailable, the app clearly states that entries cannot persist. It must not display a successful save state.

Screenshot errors are recoverable and do not erase written content. Unsupported types, oversized uploads, compression failures, and storage quota failures receive specific messages.

Deleting a project or entry requires confirmation. A project containing entries cannot be silently deleted; the interface must explain the impact and require an explicit destructive action. Archiving is the normal project-removal path.

Empty states point to the next useful action. Unexpected repository failures are surfaced in context and logged for development without exposing implementation details to the user.

## Testing and Verification

Verification covers:

- Unit tests for validation, evidence counts, status transitions, and Proof of Progress projection
- Repository tests for IndexedDB create, update, query ordering, relationships, archive behavior, and deletion
- Component tests for ritual stages, validation, autosave states, and error messages
- Browser tests for the critical loop: create project → draft entry → attach evidence → complete proof → reload → revisit the entry in diary and project history
- Responsive checks for desktop and small screens
- Keyboard navigation and basic automated accessibility checks

The implementation is not complete until linting, type checking, unit/component tests, and browser tests pass.

## Repository and Delivery

The repository includes a concise README with setup, development, verification, architecture, storage limitations, and future-extension notes.

The local visual-companion directory is excluded from Git. No secrets or API keys are required in V1.

Commits and the final push use the user's configured Git identity. No commit may contain a `Co-authored-by` trailer or other co-author attribution.

The target remote is `https://github.com/martinorav-png/designer-diary.git`. The repository was confirmed empty before local initialization.

## Future Extension Boundaries

Likely future work includes cloud sync, teams, automated Git ingestion, AI-assisted reflection, Exa-backed research capture, and portfolio timelines. These are not partially implemented in V1.

The repository abstraction, named-project relationship, source evidence, and structured reflection fields are the deliberate seams that support those additions later.
