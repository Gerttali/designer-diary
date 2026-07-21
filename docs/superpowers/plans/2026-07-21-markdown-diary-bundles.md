# Markdown Diary Bundles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store diary entries and screenshots in portable per-entry Markdown directories and provide secure, transactional ZIP export/import with explicit conflict resolution.

**Architecture:** A Markdown codec owns the stable document format, while the filesystem store owns atomic per-entry persistence and conservative legacy migration. A separate bundle service stages and validates archives, an import planner produces immutable conflict plans, and a transaction executor applies confirmed choices with recovery metadata. Existing feature components keep using typed repositories; a new transfer repository powers accessible controls on the Diary page.

**Tech Stack:** Next.js 16 App Router, TypeScript 6, React 19, Node filesystem APIs, `yaml`, `fflate`, Vitest, Testing Library, Playwright.

## Delivery Milestones

- **Milestone 1 — Portable workflow:** Tasks 1–3, Task 4's usable conflict application, Tasks 5–7. This milestone delivers Markdown storage, legacy migration, ZIP transfer, conflict choices, UI, and end-to-end restoration. Import uses server-owned opaque plan tokens, validates the archive before writes, and performs coordinated directory swaps with same-process rollback, but does not yet promise expiry/digest binding, durable journals, or crash recovery.
- **Milestone 2 — Hardened reliability and security:** Task 8. This milestone preserves bundle format version `1` while adding digest-bound expiring tokens, durable transaction journals, interrupted-import recovery, rename-boundary failure injection, and expanded hostile-archive checks.

Before implementing ZIP extraction in Milestone 1, inspect `fflate`'s official documentation and source to determine whether `unzipSync()` can enforce aggregate and per-entry expanded-size limits before allocating/decompressing output. If it cannot, use central-directory preflight parsing or a bounded streaming reader; never call `unzipSync()` on an untrusted archive before this preflight passes.

## Global Constraints

- Bundle format version is exactly `1`.
- Entry Markdown format version is exactly `1`.
- Every entry directory contains `entry.md` and may contain `assets/`.
- Screenshot references exist both in YAML metadata and as ordinary relative Markdown image links.
- Unknown YAML front-matter fields survive application reads and writes semantically unchanged.
- Markdown entries are authoritative; legacy JSON files remain untouched as backup.
- Import supports Replace, Keep existing, and Import as copy, plus Apply to all conflicts.
- Import validation rejects absolute paths, traversal, symbolic links, duplicates, missing assets, unsupported versions, and defensive-limit violations before live writes.
- Failed or interrupted imports restore the pre-import diary state.
- Do not add encryption, cloud sync, selective export, or arbitrary standalone Markdown import.

---

## File Map

- Create `lib/storage/markdown-entry.ts`: YAML/front-matter and body-section codec.
- Create `lib/storage/markdown-entry.test.ts`: codec round-trip and validation tests.
- Create `lib/storage/diary-lock.ts`: shared in-process diary write coordination.
- Modify `lib/storage/fs-store.ts`: Markdown directories, atomic entry snapshots, migration, and transaction recovery hook.
- Modify `lib/storage/fs-store.test.ts`: Markdown persistence and migration tests.
- Create `lib/storage/bundle-types.ts`: manifest, analysis, conflict, resolution, and result contracts.
- Create `lib/storage/bundle-service.ts`: ZIP export, safe staging, validation, planning, execution, rollback, and recovery.
- Create `lib/storage/bundle-service.test.ts`: archive, security, conflict, and rollback tests.
- Modify `lib/storage/repositories.ts`: add the transfer repository boundary.
- Modify `lib/storage/http-repositories.ts`: implement bundle download/analyze/apply calls.
- Create `app/api/diary/export/route.ts`: ZIP download endpoint.
- Create `app/api/diary/import/analyze/route.ts`: multipart archive analysis endpoint.
- Create `app/api/diary/import/apply/route.ts`: confirmed import endpoint.
- Create `features/diary/diary-transfer.tsx`: export and import review UI.
- Create `features/diary/diary-transfer.test.tsx`: accessible interaction tests.
- Modify `features/diary/diary-list.tsx`: place transfer controls in the archive.
- Modify `features/diary/diary-list.test.tsx`: account for the transfer repository.
- Modify `lib/storage/repository-context.test.tsx`, `features/home/home-page.test.tsx`, `features/diary/entry-view.test.tsx`, `components/app-shell.test.tsx`, and related repository fixtures: provide the new transfer member.
- Modify `app/globals.css`: transfer toolbar, review panel, and conflict control styles.
- Modify `e2e/critical-flow.spec.ts`: export/import restoration journey.
- Modify `README.md`: document Markdown storage, bundles, migration backup, and direct editing.
- Modify `package.json` and `pnpm-lock.yaml`: add `yaml` and `fflate`.

---

### Task 1: Markdown Entry Codec

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `lib/storage/markdown-entry.ts`
- Test: `lib/storage/markdown-entry.test.ts`

**Interfaces:**
- Consumes: `Entry`, `ScreenshotMeta`, and `normalizeEntry`.
- Produces: `parseEntryMarkdown(source: string): ParsedMarkdownEntry`, `serializeEntryMarkdown(document: MarkdownEntryDocument): string`, `validateStorageId(id: string): void`, `assetExtension(mimeType: string): string`.

- [ ] **Step 1: Install the format dependencies**

Run: `pnpm add yaml fflate`

Expected: `package.json` lists both dependencies and the lockfile resolves them.

- [ ] **Step 2: Write failing codec tests**

Create tests that exercise the public contract directly:

```ts
test("round-trips entry fields, visible empty sections, screenshots, and unknown YAML", () => {
  const source = `---\nformatVersion: 1\nid: entry-1\nentryDate: 2026-07-16\ncreatedAt: 2026-07-16T18:00:00.000Z\nupdatedAt: 2026-07-16T18:00:00.000Z\noptionalSections:\n  decisions: true\n  wentWrong: false\n  learned: true\nscreenshots:\n  - id: screenshot-1\n    file: assets/screenshot-1.png\n    mimeType: image/png\n    caption: "Nav: revised"\n    sortOrder: 0\n    createdAt: 2026-07-16T18:10:00.000Z\npluginData:\n  nested: [one, two]\n---\n\n## What I worked on\n\nLine one\n\nLine two\n\n## Screenshots\n\n![Nav: revised](assets/screenshot-1.png)\n\n## Decision made\n\n\n## What I learned\n\nKeep it small\n\n## Next step\n\nShip it\n`;
  const parsed = parseEntryMarkdown(source);
  expect(parsed.entry.decisions).toBe("");
  expect(parsed.entry.wentWrong).toBeNull();
  expect(parsed.unknownFrontMatter).toEqual({ pluginData: { nested: ["one", "two"] } });
  const reparsed = parseEntryMarkdown(serializeEntryMarkdown(parsed));
  expect(reparsed).toEqual(parsed);
});

test("rejects unsafe IDs and asset paths", () => {
  expect(() => validateStorageId("../entry")).toThrow(/invalid id/i);
  expect(() => parseEntryMarkdown(sourceWithAsset("../secret.png"))).toThrow(/asset path/i);
});
```

- [ ] **Step 3: Run the codec tests and confirm RED**

Run: `pnpm test -- lib/storage/markdown-entry.test.ts`

Expected: FAIL because `markdown-entry.ts` and its exported functions do not exist.

- [ ] **Step 4: Implement the minimal codec**

Use `YAML.parseDocument`/`document.toJS()` and explicit reserved keys:

```ts
export type UnknownFrontMatter = Record<string, unknown>;
export interface MarkdownEntryDocument {
  entry: Entry;
  screenshots: ScreenshotMeta[];
  unknownFrontMatter: UnknownFrontMatter;
}
export type ParsedMarkdownEntry = MarkdownEntryDocument;

const RESERVED = new Set([
  "formatVersion", "id", "entryDate", "createdAt", "updatedAt",
  "optionalSections", "screenshots",
]);
const STORAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function validateStorageId(id: string): void {
  if (!STORAGE_ID.test(id) || id === "." || id === "..") {
    throw new Error("Invalid storage id.");
  }
}

export function assetExtension(mimeType: string): string {
  const supported: Record<string, string> = {
    "image/png": ".png", "image/jpeg": ".jpg",
    "image/webp": ".webp", "image/gif": ".gif",
  };
  const extension = supported[mimeType];
  if (!extension) throw new Error(`Unsupported screenshot type: ${mimeType}`);
  return extension;
}
```

Parse front matter only between the opening and closing `---`, require format version `1`, validate known values, split body content only on exact level-two headings, and derive optional visibility from `optionalSections`. Serialize headings in the fixed order from the design, use YAML's document serializer for safe quoting, and render image alt text with `]` and newlines escaped.

- [ ] **Step 5: Run codec tests and the existing domain suite**

Run: `pnpm test -- lib/storage/markdown-entry.test.ts domain/entry-rules.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit the codec**

```bash
git add package.json pnpm-lock.yaml lib/storage/markdown-entry.ts lib/storage/markdown-entry.test.ts
git commit -m "feat: add markdown entry codec"
```

---

### Task 2: Markdown Filesystem Store and Legacy Migration

**Files:**
- Create: `lib/storage/diary-lock.ts`
- Modify: `lib/storage/fs-store.ts`
- Test: `lib/storage/fs-store.test.ts`

**Interfaces:**
- Consumes: codec functions from Task 1.
- Produces: existing `FsStore` methods with Markdown-backed behavior plus `entryDirectory(id)`, `ensureReady()`, `withDiaryWriteLock(task)`, and `replaceEntrySnapshot(...)` for bundle transactions.

- [ ] **Step 1: Write failing Markdown-store tests**

Add focused tests using temporary roots:

```ts
test("stores each entry and its screenshots as a readable Markdown directory", async () => {
  const store = await tempStore();
  await store.saveEntry(entry({ decisions: "Use a calmer hierarchy" }));
  await store.saveScreenshot(screenshot());
  const markdown = await readFile(path.join(store.dataRoot, "entries", "entry-1", "entry.md"), "utf8");
  expect(markdown).toContain("## What I worked on");
  expect(markdown).toContain("![Profile navigation](assets/screenshot-1.png)");
  await expect(readFile(path.join(store.dataRoot, "entries", "entry-1", "assets", "screenshot-1.png"))).resolves.toBeTruthy();
});

test("preserves unknown front matter when application fields change", async () => {
  // Seed entry.md with pluginData, load and save the entry, then parse and assert pluginData remains.
});

test("migrates missing legacy entries once and retains legacy files", async () => {
  // Seed entries.json/screenshots.json/files, call healthcheck twice, and assert one Markdown directory plus untouched legacy bytes.
});
```

Update the existing ordering, deletion cascade, healthcheck, legacy optional-field, and sticky-section tests to assert the same public behaviors against Markdown storage.

- [ ] **Step 2: Run store tests and confirm RED**

Run: `pnpm test -- lib/storage/fs-store.test.ts`

Expected: FAIL because the store still writes `entries.json` and global screenshot metadata.

- [ ] **Step 3: Add diary coordination and atomic directory helpers**

Implement one queue per canonical data root:

```ts
const locks = new Map<string, ReturnType<typeof createWriteQueue>>();
export function withDiaryWriteLock<T>(root: string, task: () => Promise<T>): Promise<T> {
  let lock = locks.get(root);
  if (!lock) {
    lock = createWriteQueue();
    locks.set(root, lock);
  }
  return lock(task);
}
```

Keep the helper process-local and document that the supported application topology is one local server process.

- [ ] **Step 4: Replace aggregate entry persistence with entry snapshots**

Refactor `createFsStore` so:

```ts
const entriesDir = path.join(dataRoot, "entries");
const entryDirectory = (id: string) => path.join(entriesDir, id);

async function saveEntry(entry: Entry): Promise<void> {
  await ensureReady();
  await withDiaryWriteLock(dataRoot, async () => {
    const current = await readEntryDocument(entry.id);
    await writeEntrySnapshotAtomic({
      entry: normalizeEntry(entry),
      screenshots: current?.screenshots ?? [],
      unknownFrontMatter: current?.unknownFrontMatter ?? {},
    });
  });
}
```

`writeEntrySnapshotAtomic` writes a sibling temporary directory, copies existing assets needed by metadata, writes `entry.md`, parses it back, then swaps it into place with rename and restores the prior directory if the swap fails. Screenshot save/remove rewrites the complete entry snapshot so YAML metadata and Markdown links never diverge. `listEntries` enumerates valid directories and sorts with the existing comparator. `removeEntry` atomically renames the directory out of the live tree before deleting it.

- [ ] **Step 5: Implement conservative migration and readiness**

Add a memoized `ensureReady()` that creates directories, calls interrupted-transaction recovery, and under the diary lock migrates only legacy IDs absent from Markdown. Normalize legacy schema version behavior, copy assets, write and parse each snapshot, compare normalized entry/screenshot metadata, and never change the legacy files.

- [ ] **Step 6: Run store and repository tests**

Run: `pnpm test -- lib/storage/fs-store.test.ts lib/storage/repository-context.test.tsx`

Expected: PASS with no JSON-based assertion remaining except migration fixtures.

- [ ] **Step 7: Commit Markdown persistence**

```bash
git add lib/storage/diary-lock.ts lib/storage/fs-store.ts lib/storage/fs-store.test.ts
git commit -m "feat: store diary entries as markdown"
```

---

### Task 3 (Milestone 1): ZIP Export and Validated Import Analysis

**Files:**
- Create: `lib/storage/bundle-types.ts`
- Create: `lib/storage/bundle-service.ts`
- Test: `lib/storage/bundle-service.test.ts`

**Interfaces:**
- Consumes: `FsStore`, Markdown codec, `zipSync`/`unzipSync` from `fflate`.
- Produces: `DiaryBundleService`, `ImportAnalysis`, `ImportConflict`, `ConflictResolution`, and `ImportResult`.

- [ ] **Step 1: Define contracts and write failing export/validation tests**

Use these exact public types:

```ts
export type ConflictResolution = "replace" | "keep" | "copy";
export interface ImportConflict { entryId: string; entryDate: string; }
export interface ImportAnalysis {
  planToken: string;
  newEntryCount: number;
  screenshotCount: number;
  conflicts: ImportConflict[];
}
export interface ApplyImportRequest {
  planToken: string;
  resolutions: Record<string, ConflictResolution>;
}
export interface ImportResult { imported: number; replaced: number; kept: number; copied: number; }
```

Tests must unzip an export and assert the exact manifest and file tree. Create invalid ZIP fixtures for `../escape`, `/absolute`, duplicate normalized paths, declared per-file/aggregate expanded sizes above the Milestone 1 limits, unsupported versions, duplicate IDs, malformed Markdown, and missing screenshots. Additional compression-ratio, header inconsistency, symbolic-link, and parser-adversarial cases belong to Milestone 2.

- [ ] **Step 2: Run bundle tests and confirm RED**

Run: `pnpm test -- lib/storage/bundle-service.test.ts`

Expected: FAIL because the service is missing.

- [ ] **Step 3: Implement deterministic export**

Expose:

```ts
export interface DiaryBundleService {
  exportBundle(): Promise<Uint8Array>;
  analyzeImport(bytes: Uint8Array): Promise<ImportAnalysis>;
  applyImport(request: ApplyImportRequest): Promise<ImportResult>;
  recoverInterruptedImport(): Promise<void>;
}
export function createDiaryBundleService(store: FsStore): DiaryBundleService;
```

Build a `Record<string, Uint8Array>` for `fflate.zipSync`, placing UTF-8 `manifest.json` and stable sorted `entries/...` paths. Read the snapshot while holding the shared diary lock. Set `appVersion` from `package.json`, `exportedAt` from an injectable clock in tests, and `entryCount` from discovered Markdown entries.

- [ ] **Step 4: Verify extraction safety, then implement guarded staging and analysis**

Record the finding from official `fflate` documentation/source in a code comment and the task commit. If `unzipSync()` cannot enforce limits before allocation, preflight the ZIP central directory before calling it. Reject excessive upload size, file count, declared per-file expanded size, declared total expanded size, NUL bytes, backslashes, absolute paths, traversal segments, and normalized collisions. Use constants with tests: 2,000 files, 25 MiB per file, 250 MiB expanded total, 100 MiB upload.

Write validated bytes to `data/.imports/<token>/`, calculate a SHA-256 digest, parse all entry documents, validate every declared asset and count, and save a server-owned `plan.json` containing digest, creation time, staged IDs, and the live conflicting IDs. Generate the token with `crypto.randomUUID()`; never accept client paths.

- [ ] **Step 5: Run export and analysis tests**

Run: `pnpm test -- lib/storage/bundle-service.test.ts`

Expected: export and validation cases PASS; apply cases remain failing or skipped until Task 4.

- [ ] **Step 6: Commit bundle export and analysis**

```bash
git add lib/storage/bundle-types.ts lib/storage/bundle-service.ts lib/storage/bundle-service.test.ts
git commit -m "feat: export and analyze diary bundles"
```

---

### Task 4 (Milestone 1): Conflict Application with Coordinated Rollback

**Files:**
- Modify: `lib/storage/bundle-service.ts`
- Modify: `lib/storage/fs-store.ts`
- Test: `lib/storage/bundle-service.test.ts`
- Test: `lib/storage/fs-store.test.ts`

**Interfaces:**
- Consumes: the staged plan from Task 3 and `ConflictResolution` map.
- Produces: working `applyImport` with same-process rollback. Durable journaling and interrupted-process recovery are deferred to Task 8.

- [ ] **Step 1: Write failing conflict and rollback tests**

Cover new entries, each resolution, mixed resolutions, copied ID/reference rewrites, missing resolution rejection, changed live conflicts, consumed plan rejection, and rollback when an apply operation fails:

```ts
test("rolls back all entries when the second live swap fails", async () => {
  const before = await snapshotTree(store.dataRoot);
  const service = createDiaryBundleService(store, {
    rename: failOnCall(4, rename),
  });
  await expect(service.applyImport(request)).rejects.toThrow(/rolled back/i);
  expect(await snapshotTree(store.dataRoot)).toEqual(before);
});
```

- [ ] **Step 2: Run apply tests and confirm RED**

Run: `pnpm test -- lib/storage/bundle-service.test.ts -t "import|rollback|recover"`

Expected: FAIL because application and recovery are not implemented.

- [ ] **Step 3: Implement server-owned plan verification and copy rewriting**

Load only `data/.imports/<validated-token>/plan.json`, enforce unused state, require one valid resolution per conflict, and compare current conflicting IDs to those analyzed. For copy, generate IDs server-side, rename the entry directory and every asset, update entry/screenshot IDs, metadata paths, and Markdown links through the codec. Digest binding and expiry are added in Task 8 without changing the HTTP contract.

- [ ] **Step 4: Implement coordinated swaps with rollback**

Under the diary lock, prepare every final entry directory, move originals to a transaction-local backup directory, install staged directories, and read back all live entries/assets. Track completed moves in memory. On error, remove installed directories and restore originals in reverse order before releasing the lock. Consume the plan only after successful read-back. Task 8 makes this state durable across process interruption.

- [ ] **Step 5: Run conflict, rollback, and store suites**

Run: `pnpm test -- lib/storage/bundle-service.test.ts lib/storage/fs-store.test.ts`

Expected: PASS, including failure injection and recovery.

- [ ] **Step 6: Commit Milestone 1 import application**

```bash
git add lib/storage/bundle-service.ts lib/storage/bundle-service.test.ts lib/storage/fs-store.ts lib/storage/fs-store.test.ts
git commit -m "feat: apply diary bundle conflicts"
```

---

### Task 5 (Milestone 1): Transfer Repository and API Routes

**Files:**
- Modify: `lib/storage/repositories.ts`
- Modify: `lib/storage/http-repositories.ts`
- Create: `app/api/diary/export/route.ts`
- Create: `app/api/diary/import/analyze/route.ts`
- Create: `app/api/diary/import/apply/route.ts`
- Test: `lib/storage/http-repositories.test.ts`
- Test: `app/api/diary/transfer-routes.test.ts`

**Interfaces:**
- Consumes: `DiaryBundleService` and bundle types.
- Produces: `DiaryTransferRepository` on every `RepositoryBundle`.

- [ ] **Step 1: Write failing HTTP repository and route tests**

Define and test:

```ts
export interface DiaryTransferRepository {
  exportBundle(): Promise<Blob>;
  analyzeImport(file: File): Promise<ImportAnalysis>;
  applyImport(request: ApplyImportRequest): Promise<ImportResult>;
}
export interface RepositoryBundle {
  entries: EntryRepository;
  screenshots: ScreenshotRepository;
  transfer: DiaryTransferRepository;
  healthcheck(): Promise<void>;
  close(): void;
}
```

Assert multipart upload uses field `bundle`, export returns `application/zip` with an attachment filename, apply accepts JSON, validation errors map to 400, changed conflicts to 409, expired plans to 410, and unexpected failures to 500 without filesystem details.

- [ ] **Step 2: Run focused tests and confirm RED**

Run: `pnpm test -- lib/storage/http-repositories.test.ts app/api/diary/transfer-routes.test.ts`

Expected: FAIL because routes and `transfer` do not exist.

- [ ] **Step 3: Implement transfer HTTP client and routes**

Use `fetch` for the client, `request.formData()` for analyze, `createFsStore()` plus `createDiaryBundleService()` in Node routes, and a shared error-to-response mapper. Return `Cache-Control: no-store` on all transfer responses.

- [ ] **Step 4: Update all repository test doubles**

Add a deterministic `transfer` stub to every `RepositoryBundle` literal:

```ts
transfer: {
  exportBundle: vi.fn(async () => new Blob()),
  analyzeImport: vi.fn(),
  applyImport: vi.fn(),
},
```

- [ ] **Step 5: Run API, repository, and component suites**

Run: `pnpm test -- lib/storage/http-repositories.test.ts app/api/diary/transfer-routes.test.ts lib/storage/repository-context.test.tsx features`

Expected: PASS.

- [ ] **Step 6: Commit the API boundary**

```bash
git add lib/storage/repositories.ts lib/storage/http-repositories.ts lib/storage/http-repositories.test.ts app/api/diary lib/storage/repository-context.test.tsx features components
git commit -m "feat: expose diary bundle transfer API"
```

---

### Task 6 (Milestone 1): Diary Import and Export Controls

**Files:**
- Create: `features/diary/diary-transfer.tsx`
- Test: `features/diary/diary-transfer.test.tsx`
- Modify: `features/diary/diary-list.tsx`
- Modify: `features/diary/diary-list.test.tsx`
- Modify: `app/globals.css`

**Interfaces:**
- Consumes: `useRepositories().transfer` and bundle contracts.
- Produces: accessible `DiaryTransfer` component that refreshes the diary after successful import.

- [ ] **Step 1: Write failing UI tests**

Test download, ZIP-only selection, analysis counts, a labeled radiogroup per conflict, Apply to all conflicts, disabled confirmation until all conflicts resolve, Replace warning copy, successful apply, refresh callback, and retryable errors:

```tsx
await user.upload(screen.getByLabelText("Import diary bundle"), bundleFile);
expect(await screen.findByText("2 entries conflict with this diary")).toBeVisible();
await user.click(screen.getAllByRole("radio", { name: "Replace" })[0]!);
await user.click(screen.getByRole("checkbox", { name: "Apply to all conflicts" }));
expect(screen.getAllByRole("radio", { name: "Replace" })).toSatisfyAll((radio) => radio.checked);
```

- [ ] **Step 2: Run UI tests and confirm RED**

Run: `pnpm test -- features/diary/diary-transfer.test.tsx features/diary/diary-list.test.tsx`

Expected: FAIL because transfer controls do not exist.

- [ ] **Step 3: Implement the review-first transfer component**

Export obtains the Blob, creates an object URL, clicks a temporary download link named `designer-diary-YYYY-MM-DD.zip`, and revokes the URL. Import maintains `idle | analyzing | review | applying | success | error`, stores resolutions by ID, and never calls apply before every conflict has a choice. Render status updates with `role="status"`, failures with `role="alert"`, and make the destructive meaning of Replace explicit in the review summary.

Add `DiaryTransfer` above the first month and also in the empty archive state. After apply, call a refresh key callback so list data is fetched again without a full page reload.

- [ ] **Step 4: Add focused styles**

Use existing tokens and button primitives for a compact archive toolbar and bordered review panel. Ensure radio groups remain single-column on narrow screens and action buttons wrap.

- [ ] **Step 5: Run UI tests**

Run: `pnpm test -- features/diary/diary-transfer.test.tsx features/diary/diary-list.test.tsx`

Expected: PASS with no accessibility query warnings.

- [ ] **Step 6: Commit the UI**

```bash
git add features/diary/diary-transfer.tsx features/diary/diary-transfer.test.tsx features/diary/diary-list.tsx features/diary/diary-list.test.tsx app/globals.css
git commit -m "feat: add diary import and export controls"
```

---

### Task 7 (Milestone 1): End-to-End Portability, Documentation, and Milestone Verification

**Files:**
- Modify: `e2e/critical-flow.spec.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: complete storage, transfer API, and UI.
- Produces: verified portable diary workflow and user documentation.

- [ ] **Step 1: Write the failing browser portability journey**

Extend the isolated browser test setup with a test-only data root reset helper. Create an entry with visible-empty and filled optional sections plus a real PNG and caption, export it through the UI, reset the isolated store, import the downloaded ZIP, and assert content, optional visibility, caption, ordering, and screenshot pixels/load are restored.

Run: `pnpm test:e2e -- e2e/critical-flow.spec.ts`

Expected: FAIL at the first missing or incorrect portability behavior.

- [ ] **Step 2: Fix only integration defects exposed by the browser test**

Keep fixes within the owning module and add a focused unit/component regression test before changing production code for every discovered defect.

- [ ] **Step 3: Run the browser journey again**

Run: `pnpm test:e2e -- e2e/critical-flow.spec.ts`

Expected: PASS.

- [ ] **Step 4: Update the README**

Replace the JSON storage note with the exact `data/entries/<id>/entry.md` and `assets/` layout. Document Export and Import, the three conflict choices, `manifest.json`, retained legacy backup files, supported image types, and that valid direct Markdown edits appear on the next read while known headings/front matter must remain intact.

- [ ] **Step 5: Run full verification**

Run sequentially:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

Expected: every command exits `0`; tests contain no unhandled errors or warnings.

- [ ] **Step 6: Inspect the resulting storage and Git diff**

Run:

```bash
git diff --check
git status --short
```

Expected: no whitespace errors and only intentional feature files are changed.

- [ ] **Step 7: Commit documentation and integration coverage**

```bash
git add e2e/critical-flow.spec.ts README.md
git commit -m "test: verify portable markdown diary bundles"
```

---

### Task 8 (Milestone 2): Harden Import Plans, Transactions, and Archive Validation

**Files:**
- Modify: `lib/storage/bundle-service.ts`
- Modify: `lib/storage/fs-store.ts`
- Test: `lib/storage/bundle-service.test.ts`
- Test: `lib/storage/fs-store.test.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: the Milestone 1 bundle version `1`, opaque plan-token API, and coordinated swap implementation.
- Produces: digest-bound 30-minute plan tokens, durable transaction recovery, systematic rename failure coverage, and hardened ZIP preflight without changing the public bundle layout or conflict API.

- [ ] **Step 1: Write failing digest, expiry, journal, and hostile-archive tests**

Add tests proving altered staged bytes, expired tokens, reused tokens, symbolic links, encrypted records, inconsistent central/local headers, extreme compression ratios, overlapping entries, unsupported compression, excessive file counts, and deceptive declared sizes are rejected. Parameterize filesystem operations so every original-to-backup, staged-to-live, cleanup, and restore rename can fail in turn; assert exact pre-import bytes after rollback. Seed prepared, swapping, and committed journals and assert idempotent startup recovery.

- [ ] **Step 2: Run hardening tests and confirm RED**

Run: `pnpm test -- lib/storage/bundle-service.test.ts lib/storage/fs-store.test.ts`

Expected: the new digest, expiry, journal recovery, failure-injection, and hostile-archive cases FAIL for their intended missing behavior.

- [ ] **Step 3: Bind plans to content digests and expiry**

Store a SHA-256 digest, `createdAt`, `expiresAt` set to 30 minutes later, and consumed state in server-owned plan metadata. Recompute the digest immediately before apply. Reject altered, expired, or consumed plans with stable error codes while retaining the existing opaque `planToken` request shape.

- [ ] **Step 4: Add durable transaction journals and recovery**

Persist atomically after each transition:

```ts
interface TransactionJournal {
  state: "prepared" | "swapping" | "committed";
  operations: Array<{
    entryId: string;
    livePath: string;
    stagedPath: string;
    backupPath: string;
    hadOriginal: boolean;
    installed: boolean;
  }>;
}
```

Before migration or ordinary reads, restore non-committed journals in reverse order and finish cleanup for committed journals. Validate every recorded path against its expected root before acting.

- [ ] **Step 5: Harden ZIP preflight**

Extend the Milestone 1 preflight/parser so all new hostile fixtures fail before asset extraction or unbounded allocation. Cross-check local headers with central-directory metadata and enforce supported methods, encryption flags, Unix file types, compression ratio, non-overlap, CRC/read-back checks, file count, compressed upload, individual expansion, and aggregate expansion limits.

- [ ] **Step 6: Run full verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

Expected: every command exits `0` with the bundle still at format version `1`.

- [ ] **Step 7: Document and commit Milestone 2**

Document token expiry and crash recovery in `README.md`, then commit:

```bash
git add lib/storage/bundle-service.ts lib/storage/bundle-service.test.ts lib/storage/fs-store.ts lib/storage/fs-store.test.ts README.md
git commit -m "feat: harden diary bundle imports"
```
