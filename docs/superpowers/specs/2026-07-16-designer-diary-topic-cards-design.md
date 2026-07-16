# Designer Diary Topic Cards Design

**Date:** 2026-07-16  
**Status:** Approved for implementation planning  
**Supersedes:** The ritual (Capture → Reflect → Close), Proof of Progress projection, and related data model sections of `2026-07-16-designer-diary-foundation-design.md`. Project management, screenshot handling internals, storage architecture, and repository boundaries from the foundation design remain in effect except where this document changes them.

## Purpose

The original V1 ritual assumed one flat progress narrative per day. In practice, a single workday covers several distinct, unrelated problems (e.g. "group sidebar cleanup," "4K scaling," "calendar sync flow"), each with its own context, what-went-wrong, learning, and next step, plus its own screenshots. Forcing that into one set of day-level fields loses structure and produces the wrong shape of record.

This design replaces the single-entry-per-day ritual with a day page containing an open-ended list of **topic cards** — one per distinct thing worked on — matching how the user already writes design notes, without the manual formatting overhead of a general-purpose notes tool.

## What Changes From V1

- The three-stage ritual (Capture → Reflect → Close) is removed. A day is a single, always-editable page.
- `mood`, `energy`, and the flat narrative/impact/decisions/friction/next-step fields on `Entry` are removed.
- Draft/completed entry status is removed. There is no "finish" action; a day autosaves and is whatever it is.
- The derived **Proof of Progress** card and its projection logic are removed. The list of topic cards on a day is itself the record — no separate summary is generated.
- A new `Topic` entity is introduced: the unit of "one problem worked on," with its own Problem / Went Wrong / Learned / Next Step fields.
- Screenshots attach to a `Topic` instead of an `Entry`.
- `gitSummary` remains, but moves conceptually to being the one day-level field alongside project and date.

## Product Experience

The app still opens into **Today**, now showing a single page for the current day rather than a ritual:

- A header row: date, project selector, and an optional Git summary box.
- A list of topic cards below, each independently editable.
- An "Add topic" action appends a new blank card.
- Every field autosaves independently via the existing debounce pattern; there is no required field to unlock saving beyond a topic needing *some* title before it is worth keeping.

Each topic card contains:

- **Title** (required to keep the card — e.g. "Group invite flow")
- **Problem** — what was being solved (optional)
- **Went wrong / feels off** — friction encountered (optional)
- **Learned** — the takeaway (optional)
- **Next step** (optional)
- **Screenshots** — paste/drop, auto-compress, caption, reorder, remove (same behavior as V1, now scoped per topic)

Topic cards can be reordered and deleted individually. Deleting a topic requires confirmation only if it has screenshots attached (cascading deletion of evidence), matching the existing confirm-before-destructive-action pattern used elsewhere in the app.

Supporting areas (Diary, Projects, Project timeline) keep their existing purpose but render the new shape:

- **Diary** shows a reverse-chronological stream of days; each day renders its date, project, git summary (if present), and its topics' titles with a short problem snippet.
- **Project timeline** is the same rendering scoped to one project.

## Information Architecture

Routes are unchanged:

- `/today` — the day page (topic card list, replacing the ritual)
- `/diary` — chronological history across projects
- `/projects` — project list and project creation
- `/projects/[id]` — a project's progress timeline

## Data Model

### Entry (day shell)

- `id`
- `projectId`
- `entryDate`
- `gitSummary`
- `createdAt`
- `updatedAt`

Removed from V1: `status`, `roughNotes`, `mood`, `energy`, `progressNarrative`, `productImpact`, `decisions`, `friction`, `nextStep`, `completedAt`.

### Topic

- `id`
- `entryId`
- `title`
- `problem`
- `wentWrong`
- `learned`
- `nextStep`
- `sortOrder`
- `createdAt`
- `updatedAt`

### Screenshot

- `id`
- `topicId` (was `entryId`)
- `blob`
- `mimeType`
- `caption`
- `sortOrder`
- `createdAt`

There is no Proof of Progress record or projection. Topic is the smallest durable unit; a day's record is simply its ordered list of topics.

## Persistence and Data Flow

Editing any field on the Entry (git summary, project) or a Topic updates local state immediately and triggers the existing debounced autosave through the relevant repository, reporting Saving / Saved locally / Couldn't save.

Adding a topic creates a new `Topic` row scoped to the current `Entry` with the next `sortOrder`. Reordering topics updates `sortOrder` across affected rows, mirroring the existing screenshot reorder implementation. Removing a topic deletes its row and cascades to its screenshots.

Screenshot upload, validation, compression, and captioning behavior is unchanged from V1, just re-keyed to `topicId`.

Diary and project timelines query entries and their topics by date/project, then render them directly — no domain projection step is needed since there is no derived summary to compute.

## Validation and Error Handling

There is no completion gate. The only soft rule is that a topic with an empty title and no other content is not worth persisting as a separate card — new topic cards are only written once the user provides a title or other content (matching the existing debounced-autosave behavior, not a blocking validation).

Deleting a project, entry, or topic with attached screenshots requires confirmation, consistent with the existing destructive-action pattern.

Screenshot error handling (unsupported types, oversized uploads, compression failures, storage quota failures) is unchanged from V1.

## Testing and Verification

Verification covers:

- Unit tests for Topic validation (if any) and the removal of entry-status/proof-of-progress logic
- Repository tests for Topic create/update/reorder/delete and cascading screenshot deletion, re-keyed from Entry to Topic
- Component tests for the day page: adding/editing/reordering/removing topic cards, per-topic screenshot attachment, autosave states
- Browser test for the critical loop: create a project → open today → add two topic cards with different fields filled in → attach a screenshot to one → reload → confirm both persist → revisit the day from Diary and project history
- Responsive and keyboard-navigation checks carried over from V1

The implementation is not complete until linting, type checking, unit/component tests, and browser tests pass.

## Removed Code

- `features/ritual/today-ritual.tsx`, `capture-step.tsx`, `reflect-step.tsx`, `close-step.tsx`, `proof-card.tsx`, and their tests
- `domain/proof-of-progress.ts` and its test
- Ritual-stage-specific styles and the `Stage` state machine

Replaced by a new `features/diary-day/` feature area containing a `DayPage` component and a `TopicCard` component, plus a `Topic` repository alongside the existing project/entry/screenshot repositories.

## Future Extension Boundaries

This design does not add search, tagging, or cross-topic linking. Topic as a first-class entity is the deliberate seam for that later work (e.g. filtering the diary by topic keyword, or eventually grouping topics into a portfolio case study), but none of it is implemented now.
