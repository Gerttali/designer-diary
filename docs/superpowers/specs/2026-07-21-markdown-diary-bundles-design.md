# Markdown Diary Bundles Design

**Date:** 2026-07-21  
**Status:** Approved for implementation planning

## Purpose

Designer Diary will store entries as readable Markdown files and provide a portable ZIP bundle that keeps each entry together with its screenshots. Users can inspect and edit exported entries in standard Markdown tools, move a complete diary between installations, and resolve import conflicts explicitly.

This change replaces the aggregate JSON entry store with one directory per entry while retaining the current repository boundary. It includes automatic migration of existing local data, bundle export and import, conflict review, transactional application, and validation against unsafe or malformed archives.

## Scope

This version includes:

- Markdown as the primary on-disk format for diary entries.
- One directory per entry with an `entry.md` file and an `assets` directory.
- Readable YAML front matter for structured metadata.
- Ordinary relative Markdown image links alongside structured screenshot metadata.
- Preservation of unknown front-matter fields across application reads and writes.
- A ZIP export containing all diary entries and screenshots.
- A root bundle manifest with format and export metadata.
- Review-first ZIP import with per-conflict or apply-to-all resolution.
- Atomic, idempotent migration from the existing JSON-based store.
- Transactional import with rollback on failure.

This version deliberately excludes encryption, cloud synchronization, selective-entry export, and importing arbitrary Markdown that is not part of a valid Designer Diary bundle.

## On-Disk Layout

Each entry is stored below the local data root:

```text
data/
  entries/
    <entry-id>/
      entry.md
      assets/
        <screenshot-id>.<extension>
```

The directory name is the entry ID. Screenshot filenames use the screenshot ID and an extension derived from the supported MIME type. IDs used as path segments must pass strict validation; user-controlled values cannot introduce separators or traversal components.

The Markdown document contains YAML front matter followed by consistently named content sections:

```markdown
---
formatVersion: 1
id: entry-123
entryDate: 2026-07-21
createdAt: 2026-07-21T08:00:00.000Z
updatedAt: 2026-07-21T16:30:00.000Z
optionalSections:
  decisions: true
  wentWrong: false
  learned: true
screenshots:
  - id: screenshot-456
    file: assets/screenshot-456.png
    caption: Revised navigation
    sortOrder: 0
    createdAt: 2026-07-21T15:00:00.000Z
---

## What I worked on

Entry text.

## Screenshots

![Revised navigation](assets/screenshot-456.png)

## Decision made

Decision text.

## What I learned

Learning text.

## Next step

Next action.
```

Known section headings map to the existing `Entry` fields. Optional section presence is stored explicitly in `optionalSections`, allowing the application to distinguish a hidden section from a visible but empty section. The serializer emits only optional sections marked visible.

The `screenshots` front-matter collection is the authoritative source for screenshot IDs, captions, ordering, creation timestamps, MIME-derived paths, and relationships. The `## Screenshots` body section repeats the images as ordinary relative Markdown image links in `sortOrder`, making the document useful in standard editors. On application writes, both representations are regenerated together from the current screenshot state.

The Markdown codec separates fields it understands from unknown front-matter fields. When an existing entry is saved, the store reads its current front matter and merges unknown fields unchanged into the newly serialized document. Known fields and reserved keys are controlled by the application. Nested unknown values must remain semantically equivalent after parse and serialization even if whitespace or key ordering changes.

## Bundle Format

Export produces a ZIP archive with this shape:

```text
manifest.json
entries/<entry-id>/entry.md
entries/<entry-id>/assets/<screenshot-id>.<extension>
```

`manifest.json` contains:

- `formatVersion`: the bundle format version, initially `1`.
- `exportedAt`: an ISO 8601 timestamp.
- `appVersion`: the exporting application version.
- `entryCount`: the number of exported entries.

The manifest does not duplicate entry content. Every persisted entry is exported, including untouched drafts, so the archive is a complete backup of local diary storage.

Export filenames include the export date and remain filesystem-safe. The server streams or returns the generated ZIP as a download without retaining an extra permanent copy in the data directory.

## Import Experience

The Diary page provides Export and Import actions. Import is review-first:

1. The user selects a ZIP archive.
2. The server stages and validates the complete archive without changing live diary data.
3. The UI shows counts for new entries, conflicting entries, screenshots, and invalid items.
4. For every entry whose ID already exists, the user selects Replace, Keep existing, or Import as copy.
5. The user may enable Apply to all conflicts for a selected resolution.
6. The user confirms the reviewed plan.
7. The server applies the exact confirmed plan and reports the result.

Conflict identity is determined by entry ID. The three resolutions behave as follows:

- **Replace:** replace the existing entry content, unknown front matter, and complete screenshot set with the imported version.
- **Keep existing:** make no changes for that entry.
- **Import as copy:** generate a new entry ID and new screenshot IDs while preserving entry dates, timestamps, content, captions, screenshot order, binaries, and unknown front-matter fields. All internal paths and references are rewritten to the new IDs.

Apply to all conflicts sets the same resolution for every unresolved conflict in that import plan. A user can still review the resulting plan before confirming it.

Import analysis returns an opaque plan token tied to the staged archive and its content digest. Application rejects missing, expired, altered, or already-consumed plans. This prevents the reviewed plan from diverging from the archive that is written.

## Validation and Security

Before offering conflict choices, import validates:

- The archive is a readable ZIP within configured upload and expanded-size limits.
- The root manifest exists, is well formed, and uses a supported format version.
- The declared entry count matches the entries found.
- Entry and screenshot IDs are unique within the bundle and satisfy ID rules.
- Every entry path remains inside its expected entry directory.
- Every screenshot metadata record references an existing supported image asset.
- ZIP entries contain no absolute paths, traversal segments, symbolic links, or path collisions.
- Required entry metadata, dates, known front-matter structures, and Markdown sections are valid.
- Uncompressed file count, individual file size, and total expanded size stay within defensive limits.

Invalid bundles are rejected before live data changes. Error messages identify actionable problems without exposing server filesystem paths.

## Transactional Application and Rollback

Import first materializes the complete target state in a staging directory under the same data root. New entries and replacements are fully written and read back there. The importer then acquires a diary-wide write lock, verifies that conflict assumptions still match live entry IDs, and swaps the staged entry directories into place using atomic renames.

Directories that will be replaced are renamed into a transaction backup before staged directories are installed. If any swap fails, the executor restores every moved original directory and removes newly installed directories before releasing the lock. Transaction metadata records the operations required for recovery if the process is interrupted. On startup or healthcheck, incomplete transactions are rolled back before normal reads proceed.

The importer does not partially apply a plan when validation, conflict revalidation, staging verification, or filesystem operations fail.

Normal entry and screenshot saves continue to use per-entry write queues. Export takes a stable snapshot under the diary-wide coordination mechanism so files cannot change midway through archive generation. Migration and import use the same coordination mechanism.

## Legacy Migration

The current store uses `entries.json`, `screenshots.json`, and image files under `files/`. Migration is automatic, conservative, and idempotent:

1. Acquire the diary-wide write lock.
2. Read the legacy entry and screenshot indexes.
3. Treat an existing, valid Markdown entry directory as authoritative.
4. Convert each legacy entry missing from the Markdown store into a staged entry directory.
5. Copy its screenshot binaries and generate both screenshot metadata and Markdown links.
6. Atomically move the staged directory into `data/entries/<entry-id>`.
7. Read the new entry and screenshot metadata back and compare their normalized values with the legacy source.
8. Leave `entries.json`, `screenshots.json`, and `files/` untouched as a backup.

An entry directory is never overwritten by migration. Re-running migration converts only valid legacy entries still absent from the Markdown store, so it neither duplicates nor reverses newer Markdown data. A failed entry conversion remains absent and can be retried on the next run; already verified conversions remain available.

## Module Boundaries

The implementation adds focused units behind the existing repository interfaces:

- **Markdown codec:** parse, validate, normalize, and serialize entry documents; preserve unknown front matter; render relative image links.
- **Filesystem store:** manage entry directories, per-entry atomic writes, screenshots, deletion, locking, recovery, and migration.
- **Bundle service:** create ZIP exports and stage and validate ZIP imports.
- **Import planner:** compare staged entries with live IDs and produce explicit conflict records and a stable plan token.
- **Import executor:** validate the confirmed resolutions and apply or roll back the transaction.
- **API routes and HTTP repositories:** expose export download, import analysis, and confirmed import application.
- **Diary import/export controls:** select or download a file, display import analysis, collect conflict choices, confirm application, and announce progress and results accessibly.

The entry and screenshot repository interfaces remain the primary boundary used by feature components. Bundle operations use a separate typed repository/service interface so ordinary entry views do not become coupled to archive behavior.

## Error Handling and Accessibility

Storage and API errors use stable categories for invalid bundle, unsupported version, unsafe archive, conflict changed, plan expired, storage unavailable, and transaction failed. The UI translates these into concise user-facing messages and retains the selected file or choices when retrying is safe.

Import is never reported as successful until the applied entries and screenshots pass read-back verification. Export failure does not alter local data.

Import controls are keyboard-operable and use native file selection. Conflict choices are labeled groups, Apply to all conflicts states its scope, destructive Replace choices are visible in the confirmation summary, and progress, success, and failure updates use appropriate live status semantics.

## Testing and Verification

Automated coverage includes:

- Markdown parse/serialize round trips for all fields.
- Hidden versus visible-empty optional sections.
- Multiline content and YAML-significant characters.
- Ordered relative screenshot image links and front-matter metadata.
- Preservation of scalar, collection, and nested unknown front-matter fields.
- Filesystem create, update, delete, atomic write, and screenshot behavior.
- Idempotent legacy migration, valid read-back, retry after partial failure, and legacy backup retention.
- ZIP manifest generation and inclusion of every entry asset.
- Rejection of traversal paths, absolute paths, symbolic links, duplicate paths or IDs, missing assets, oversized archives, malformed metadata, and unsupported versions.
- Import planning and execution for Replace, Keep existing, Import as copy, mixed per-entry choices, and Apply to all conflicts.
- Revalidation of changed conflicts, one-time plan tokens, rollback on each swap failure point, and interrupted-transaction recovery.
- Component behavior for file selection, analysis summary, conflict controls, confirmation, and accessible status and error feedback.
- A browser journey that exports a diary containing screenshots, imports the bundle into an isolated empty data root, and confirms equivalent entry content, optional-section visibility, captions, order, and image bytes.

Completion requires passing lint, type checking, unit and component tests, the critical browser suite, and the production build.

## Documentation

The README will describe the Markdown directory layout, the retained legacy backup, import/export usage, bundle compatibility, and the fact that direct edits to `entry.md` are picked up on subsequent reads when they retain valid known metadata and headings.
