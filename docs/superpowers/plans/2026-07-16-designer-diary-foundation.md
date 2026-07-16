# Designer Diary Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and publish a single-user, local-first Designer Diary web app that turns manual project evidence and reflection into durable Proof of Progress entries.

**Architecture:** A Next.js App Router client application keeps domain rules independent from UI and stores projects, entries, and screenshot blobs in IndexedDB through typed repository interfaces. Feature modules consume a repository provider, allowing future cloud persistence to replace Dexie without changing pages or domain logic.

**Tech Stack:** Next.js, React, TypeScript, Tailwind CSS, Dexie, Vitest, Testing Library, fake-indexeddb, Playwright, pnpm

## Global Constraints

- V1 is single-user and local-first; it has no backend, authentication, onboarding, cloud sync, AI, Exa, or automated Git ingestion.
- Every entry belongs to exactly one named project; multiple entries may share the same date.
- Only `projectId` and `progressNarrative` are required to complete an entry.
- Proof of Progress is derived from entry and screenshot data and is never stored as a separate record.
- Screenshots are validated, compressed in the browser, and persisted as IndexedDB blobs.
- The visual system must remain separate from feature and persistence logic.
- The critical workflow must be keyboard operable and responsive.
- `.superpowers/`, secrets, generated output, and test artifacts must remain untracked.
- Commits use the user's configured identity and contain no `Co-authored-by` trailers.
- Use Node.js 20 or newer and pnpm 11 or newer.

---

## File Structure

```text
app/
  layout.tsx                 Global metadata, providers, and application shell
  page.tsx                   Redirect to /today
  globals.css                Tailwind import, tokens, and base styles
  today/page.tsx             Daily ritual route
  diary/page.tsx             Cross-project diary route
  projects/page.tsx          Project list route
  projects/[id]/page.tsx     Project timeline route
components/
  app-shell.tsx              Responsive navigation and content frame
  ui/                        Button, Field, EmptyState, StatusMessage primitives
domain/
  models.ts                  Project, Entry, Screenshot, and draft types
  entry-rules.ts             Validation, status transitions, evidence counts
  proof-of-progress.ts       Derived card projection
features/projects/
  project-list.tsx           Project creation, list, and archive behavior
  project-timeline.tsx       One project's entries
features/ritual/
  today-ritual.tsx           Three-stage Capture → Reflect → Close controller
  capture-step.tsx           Notes, Git summary, screenshots, mood, energy
  reflect-step.tsx           Narrative, impact, decisions, friction, next step
  close-step.tsx             Completion validation and proof preview
  proof-card.tsx             Shared Proof of Progress presentation
  screenshot-input.tsx       Image validation, compression, and ordering
features/diary/
  diary-list.tsx             Reverse-chronological entry history
lib/storage/
  repositories.ts            Repository interfaces and repository bundle
  db.ts                      Dexie schema and IndexedDB records
  dexie-repositories.ts      Repository implementations
  repository-context.tsx     React provider, storage guard, and consumer hook
  image-processing.ts        Screenshot validation and compression
test/
  setup.ts                   DOM, IndexedDB, and matcher setup
  fixtures.ts                Focused record factories
e2e/
  critical-flow.spec.ts      Complete persistent user journey
```

---

### Task 1: Application and Test Foundation

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `app/layout.tsx`
- Create: `app/page.tsx`
- Create: `app/globals.css`
- Create: `test/setup.ts`
- Create: `app/layout.test.tsx`

**Interfaces:**
- Produces: `RootLayout({ children }: { children: React.ReactNode })` and the shared test/tooling baseline.

- [ ] **Step 1: Install runtime and test dependencies**

Run:

```bash
pnpm add next@latest react@latest react-dom@latest dexie use-debounce lucide-react
pnpm add -D typescript @types/node @types/react @types/react-dom tailwindcss @tailwindcss/postcss vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event fake-indexeddb @playwright/test eslint eslint-config-next
```

Expected: dependencies resolve and `pnpm-lock.yaml` is created.

- [ ] **Step 2: Write the failing application-shell smoke test**

Create `app/layout.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import RootLayout from "./layout";

test("renders the Designer Diary identity", () => {
  render(<RootLayout><main>Today</main></RootLayout>);
  expect(screen.getByText("Designer Diary")).toBeInTheDocument();
});
```

- [ ] **Step 3: Run the smoke test and verify failure**

Run: `pnpm vitest run app/layout.test.tsx`

Expected: FAIL because the layout and test configuration do not exist yet.

- [ ] **Step 4: Add scripts and configuration**

Set scripts in `package.json` to:

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test"
}
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", globals: true, setupFiles: ["./test/setup.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
```

Create `test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
```

Configure TypeScript with strict mode, `@/*` path aliases, and Next.js defaults. Configure Tailwind through `@tailwindcss/postcss` and import it from `app/globals.css`.

- [ ] **Step 5: Implement the minimal root layout and redirect**

Create `app/layout.tsx`:

```tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Designer Diary",
  description: "Proof of progress for product designers.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><span className="sr-only">Designer Diary</span>{children}</body>
    </html>
  );
}
```

Create `app/page.tsx` with `redirect("/today")`.

- [ ] **Step 6: Verify the foundation**

Run: `pnpm test && pnpm typecheck && pnpm build`

Expected: all commands exit 0 and Next.js builds the redirect route.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts playwright.config.ts app test
git commit -m "chore: scaffold Designer Diary application"
```

### Task 2: Domain Rules and Proof Projection

**Files:**
- Create: `domain/models.ts`
- Create: `domain/entry-rules.ts`
- Create: `domain/entry-rules.test.ts`
- Create: `domain/proof-of-progress.ts`
- Create: `domain/proof-of-progress.test.ts`
- Create: `test/fixtures.ts`

**Interfaces:**
- Produces: `Project`, `Entry`, `DiaryScreenshot`, `EntryDraft`, `validateForCompletion(entry)`, `completeEntry(entry, now)`, `getEvidenceCounts(entry, screenshots)`, and `toProofOfProgress(entry, screenshots, project)`.

- [ ] **Step 1: Define failing completion and projection tests**

Test these exact behaviors:

```ts
expect(validateForCompletion(entry({ projectId: "", progressNarrative: "" }))).toEqual({
  projectId: "Choose a project.",
  progressNarrative: "Describe what moved forward.",
});

expect(completeEntry(entry({ projectId: "p1", progressNarrative: "Improved navigation" }), now)).toMatchObject({
  status: "completed",
  completedAt: now,
});

expect(toProofOfProgress(completedEntry, screenshots, project)).toEqual({
  projectName: "Profile & Groups",
  title: "Today’s progress",
  narrative: completedEntry.progressNarrative,
  productImpact: completedEntry.productImpact,
  decisions: completedEntry.decisions,
  friction: completedEntry.friction,
  nextStep: completedEntry.nextStep,
  evidence: { screenshots: 2, gitSummary: 1 },
});
```

- [ ] **Step 2: Run tests and verify failure**

Run: `pnpm vitest run domain`

Expected: FAIL because domain modules are missing.

- [ ] **Step 3: Implement exact domain types**

Use string UUIDs and ISO date strings. Define `EntryStatus = "draft" | "completed"`; `Mood = "frustrated" | "flat" | "steady" | "good" | "energized"`; and `energy: 1 | 2 | 3 | 4 | 5 | null`. Keep `blob` only on `DiaryScreenshot`, never on `Entry`.

- [ ] **Step 4: Implement pure rules and projection**

`validateForCompletion` returns a field-error object and checks only `projectId.trim()` and `progressNarrative.trim()`. `completeEntry` throws when validation fails and otherwise returns a copied record with `status`, `completedAt`, and `updatedAt` set. `getEvidenceCounts` counts screenshots plus one Git item only when `gitSummary.trim()` is non-empty.

- [ ] **Step 5: Verify domain behavior**

Run: `pnpm vitest run domain`

Expected: all domain tests pass.

- [ ] **Step 6: Commit**

```bash
git add domain test/fixtures.ts
git commit -m "feat: define diary domain and proof projection"
```

### Task 3: IndexedDB Repository Boundary

**Files:**
- Create: `lib/storage/repositories.ts`
- Create: `lib/storage/db.ts`
- Create: `lib/storage/dexie-repositories.ts`
- Create: `lib/storage/dexie-repositories.test.ts`
- Create: `lib/storage/repository-context.tsx`

**Interfaces:**
- Consumes: domain record types from Task 2.
- Produces: `ProjectRepository`, `EntryRepository`, `ScreenshotRepository`, `RepositoryBundle`, `createDexieRepositories(dbName?)`, `RepositoryProvider`, `StorageGuard`, and `useRepositories()`.

- [ ] **Step 1: Write failing repository contract tests**

Cover these operations with a unique database name per test:

```ts
const repos = createDexieRepositories(`test-${crypto.randomUUID()}`);
await repos.projects.save(project);
await repos.entries.save(olderEntry);
await repos.entries.save(newerEntry);
await repos.screenshots.save(screenshot);

expect(await repos.projects.get(project.id)).toEqual(project);
expect((await repos.entries.listAll()).map(({ id }) => id)).toEqual([newerEntry.id, olderEntry.id]);
expect(await repos.entries.listByProject(project.id)).toHaveLength(2);
expect(await repos.screenshots.listByEntry(olderEntry.id)).toEqual([screenshot]);
```

Also test project archiving, entry deletion cascading to screenshots, project deletion cascading to entries and screenshots, `healthcheck()`, and repository errors after database closure.

- [ ] **Step 2: Run the repository tests and verify failure**

Run: `pnpm vitest run lib/storage/dexie-repositories.test.ts`

Expected: FAIL because repository modules are missing.

- [ ] **Step 3: Define repository interfaces**

```ts
export interface ProjectRepository {
  save(project: Project): Promise<void>;
  get(id: string): Promise<Project | undefined>;
  list(options?: { includeArchived?: boolean }): Promise<Project[]>;
  archive(id: string, archivedAt: string): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface EntryRepository {
  save(entry: Entry): Promise<void>;
  get(id: string): Promise<Entry | undefined>;
  listAll(): Promise<Entry[]>;
  listByProject(projectId: string): Promise<Entry[]>;
  remove(id: string): Promise<void>;
}

export interface ScreenshotRepository {
  save(screenshot: DiaryScreenshot): Promise<void>;
  listByEntry(entryId: string): Promise<DiaryScreenshot[]>;
  remove(id: string): Promise<void>;
}

export interface RepositoryBundle {
  projects: ProjectRepository;
  entries: EntryRepository;
  screenshots: ScreenshotRepository;
  healthcheck(): Promise<void>;
  deleteProject(id: string): Promise<void>;
}
```

- [ ] **Step 4: Implement Dexie schema and repositories**

Use tables with indexes `projects: "id, name, archivedAt, updatedAt"`, `entries: "id, projectId, entryDate, status, updatedAt"`, and `screenshots: "id, entryId, sortOrder, createdAt"`. Sort timeline queries by `entryDate` descending and then `updatedAt` descending. Use Dexie transactions to cascade screenshot deletion when removing an entry and to cascade entries plus screenshots when `deleteProject(id)` is explicitly called. `healthcheck()` opens the database and reads one project key.

- [ ] **Step 5: Add repository provider**

Create a client provider that constructs one `RepositoryBundle` with `useState(() => createDexieRepositories())`. `useRepositories` throws `RepositoryProvider is missing.` outside the provider. `StorageGuard` calls `healthcheck()` and renders `Designer Diary needs browser storage` plus a retry button when opening IndexedDB fails; it never renders editable descendants while persistence is unavailable.

- [ ] **Step 6: Verify repositories**

Run: `pnpm vitest run lib/storage && pnpm typecheck`

Expected: repository tests pass and TypeScript exits 0.

- [ ] **Step 7: Commit**

```bash
git add lib/storage
git commit -m "feat: add local diary repositories"
```

### Task 4: App Shell and Project Management

**Files:**
- Create: `components/app-shell.tsx`
- Create: `components/ui/button.tsx`
- Create: `components/ui/field.tsx`
- Create: `components/ui/empty-state.tsx`
- Create: `components/ui/status-message.tsx`
- Create: `features/projects/project-list.tsx`
- Create: `features/projects/project-list.test.tsx`
- Create: `app/projects/page.tsx`
- Modify: `app/layout.tsx`
- Modify: `app/globals.css`

**Interfaces:**
- Consumes: `RepositoryProvider`, `useRepositories`, and `ProjectRepository`.
- Produces: responsive `AppShell`, reusable UI primitives, and project create/archive/delete UI.

- [ ] **Step 1: Write failing project workflow tests**

Render `ProjectList` with in-memory repository doubles. Assert the empty state says `Create your first project`; submit `Profile & Groups`; assert the project appears; archive it; assert it leaves the active list after confirmation. Add two entries, request deletion, and assert the confirmation says `Delete Profile & Groups and its 2 entries? This cannot be undone.` before `deleteProject(id)` is called.

- [ ] **Step 2: Run and verify failure**

Run: `pnpm vitest run features/projects/project-list.test.tsx`

Expected: FAIL because project UI is missing.

- [ ] **Step 3: Implement UI primitives and visual tokens**

Define CSS custom properties for canvas, panel, paper, ink, muted text, border, accent, danger, radius, and focus ring. Buttons support `primary`, `secondary`, and `danger`; fields bind labels with `htmlFor`; status messages use `role="status"`.

- [ ] **Step 4: Implement project creation and archive flow**

Generate IDs with `crypto.randomUUID()`, trim names, reject empty names inline, and save ISO timestamps. Archive only after a native confirmation dialog. Keep archived projects out of default navigation and active lists. Put permanent deletion behind a danger action, count related entries first, show the exact destructive impact, and call transactional `deleteProject(id)` only after confirmation.

- [ ] **Step 5: Add the responsive application shell**

Desktop navigation contains Today, Diary, Projects, and active named projects. The small-screen header exposes the same destinations through an accessible menu button. Wrap the app in `RepositoryProvider` and then `StorageGuard` inside the root layout.

- [ ] **Step 6: Verify project behavior**

Run: `pnpm vitest run features/projects && pnpm typecheck`

Expected: project workflow tests pass and TypeScript exits 0.

- [ ] **Step 7: Commit**

```bash
git add app components features/projects
git commit -m "feat: add project workspace and navigation"
```

### Task 5: Capture, Reflect, and Close Ritual

**Files:**
- Create: `lib/storage/image-processing.ts`
- Create: `lib/storage/image-processing.test.ts`
- Create: `features/ritual/today-ritual.tsx`
- Create: `features/ritual/capture-step.tsx`
- Create: `features/ritual/reflect-step.tsx`
- Create: `features/ritual/close-step.tsx`
- Create: `features/ritual/proof-card.tsx`
- Create: `features/ritual/screenshot-input.tsx`
- Create: `features/ritual/today-ritual.test.tsx`
- Create: `app/today/page.tsx`

**Interfaces:**
- Consumes: repositories and domain rules from Tasks 2–3.
- Produces: `TodayRitual({ entryId? }: { entryId?: string })`, `ProofCard`, `validateImage(file)`, and `compressImage(file, options?)`.

- [ ] **Step 1: Write failing image and ritual tests**

Assert `validateImage` accepts JPEG, PNG, and WebP up to 15 MB and rejects other types with `Choose a JPEG, PNG, or WebP image.`. In the ritual test, select a project, type capture and reflection fields, advance stages, complete the entry, and assert the saved record is `completed` and the card shows the narrative. Rerender with that entry ID, edit the narrative, save, and assert the same ID and `createdAt` remain while `updatedAt` changes.

- [ ] **Step 2: Run and verify failure**

Run: `pnpm vitest run lib/storage/image-processing.test.ts features/ritual/today-ritual.test.tsx`

Expected: FAIL because ritual and image modules are missing.

- [ ] **Step 3: Implement image validation and compression**

Decode with `createImageBitmap` when available and an `HTMLImageElement` fallback otherwise. Scale the longest edge to at most 2000 px, preserve aspect ratio, and output WebP at quality `0.82`. Revoke temporary object URLs in `finally`. Return the original file when it is already below 1 MB and within dimensions.

- [ ] **Step 4: Implement ritual state and autosave**

Use one `EntryDraft` state object and a 500 ms debounced save. Creating the first meaningful change generates a draft ID and timestamps. When `entryId` is supplied, load that draft or completed entry and preserve its ID and `createdAt`. Display `Saving…`, `Saved locally`, or `Couldn’t save — your latest changes are still on this screen.` in a live status region. Never clear local form state on a failed write.

- [ ] **Step 5: Implement the three stages**

Capture contains project, notes, Git summary, screenshot input, mood, and energy. Reflect contains narrative, product impact, decisions, friction, and next step. Close shows the derived Proof card and prevents completion when `validateForCompletion` returns errors. Back navigation preserves fields. `app/today/page.tsx` reads `searchParams.entry` and passes it as `entryId`, making `/today?entry=<id>` the edit path for drafts and completed entries.

- [ ] **Step 6: Persist screenshot evidence safely**

Validate and compress before saving. Show specific messages for unsupported format, size, decode/compression failure, and quota failure. Allow caption editing, removal, and ordering. Do not fail the entry autosave when screenshot persistence fails.

- [ ] **Step 7: Verify the ritual**

Run: `pnpm vitest run lib/storage/image-processing.test.ts features/ritual && pnpm typecheck`

Expected: image and ritual tests pass and TypeScript exits 0.

- [ ] **Step 8: Commit**

```bash
git add app/today features/ritual lib/storage/image-processing*
git commit -m "feat: build the Proof of Progress ritual"
```

### Task 6: Diary and Project Timelines

**Files:**
- Create: `features/diary/diary-list.tsx`
- Create: `features/diary/diary-list.test.tsx`
- Create: `features/projects/project-timeline.tsx`
- Create: `features/projects/project-timeline.test.tsx`
- Create: `app/diary/page.tsx`
- Create: `app/projects/[id]/page.tsx`

**Interfaces:**
- Consumes: repository queries and `ProofCard`.
- Produces: reverse-chronological global diary and project-filtered timeline.

- [ ] **Step 1: Write failing timeline tests**

Provide entries on two dates and two projects. Assert the diary shows newest first with project names and draft/completed status. Assert the project timeline excludes other projects. Assert both empty states link to `/today`.

- [ ] **Step 2: Run and verify failure**

Run: `pnpm vitest run features/diary features/projects/project-timeline.test.tsx`

Expected: FAIL because timeline components are missing.

- [ ] **Step 3: Implement diary list**

Load projects and all entries once, join them by `projectId`, and group by local calendar date. Completed entries use `ProofCard`; every card links to `/today?entry=<id>` for editing. Drafts use the label `Continue entry`. Each entry also has a danger action that confirms `Delete this entry and its screenshots? This cannot be undone.` before calling the cascading entry removal.

- [ ] **Step 4: Implement project timeline**

Load the route project and `entries.listByProject(id)`. Show archived state, project description, entry count, and timeline. Render a not-found state when the project does not exist.

- [ ] **Step 5: Verify timelines**

Run: `pnpm vitest run features/diary features/projects && pnpm typecheck`

Expected: timeline tests pass and TypeScript exits 0.

- [ ] **Step 6: Commit**

```bash
git add app/diary app/projects features/diary features/projects/project-timeline*
git commit -m "feat: add diary and project timelines"
```

### Task 7: Critical-Flow Verification and Documentation

**Files:**
- Create: `e2e/critical-flow.spec.ts`
- Create: `README.md`
- Modify: `playwright.config.ts`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: the complete application.
- Produces: release verification and contributor documentation.

- [ ] **Step 1: Write the failing browser journey**

Create a Playwright test that:

```ts
await page.goto("/projects");
await page.getByRole("button", { name: "Create your first project" }).click();
await page.getByLabel("Project name").fill("Profile & Groups");
await page.getByRole("button", { name: "Create project" }).click();
await page.getByRole("link", { name: "Today" }).click();
await page.getByLabel("Project").selectOption({ label: "Profile & Groups" });
await page.getByLabel("What moved forward?").fill("Built coherence across profile, groups, and navigation.");
await page.getByLabel("Screenshots").setInputFiles({
  name: "evidence.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
});
await page.getByRole("button", { name: "Continue to reflect" }).click();
await page.getByLabel("Progress narrative").fill("Built coherence across profile, groups, and navigation.");
await page.getByLabel("Product impact").fill("Identity and group management now feel production-ready.");
await page.getByLabel("Next step").fill("Finish responsive polish.");
await page.getByRole("button", { name: "Review proof" }).click();
await page.getByRole("button", { name: "Complete today’s proof" }).click();
await page.reload();
await expect(page.getByText("Built coherence across profile, groups, and navigation.")).toBeVisible();
await page.getByRole("link", { name: "Diary" }).click();
await expect(page.getByText("Identity and group management now feel production-ready.")).toBeVisible();
```

- [ ] **Step 2: Run and verify the browser test fails for any remaining integration gap**

Run: `pnpm exec playwright install chromium && pnpm test:e2e`

Expected after implementation: PASS. If it fails, use the first failing assertion to make the smallest correction in the responsible component, rerun `pnpm playwright test e2e/critical-flow.spec.ts`, and repeat until it passes.

- [ ] **Step 3: Complete accessibility and responsive verification**

Verify at 375×812 and 1440×900. Tab through project creation and all ritual stages. Ensure focus never disappears, every field has a label, menus announce expanded state, and save messages use a live region.

- [ ] **Step 4: Write contributor documentation**

README sections: purpose, v1 features, local-storage warning, prerequisites, `pnpm install`, `pnpm dev`, all verification commands, architecture boundaries, IndexedDB data ownership, screenshot limits, and intentionally deferred features. State that clearing browser storage deletes local diary data.

- [ ] **Step 5: Run the full release gate**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
git diff --check
```

Expected: every command exits 0 with no test failures or whitespace errors.

- [ ] **Step 6: Commit release readiness**

```bash
git add README.md e2e playwright.config.ts .gitignore
git commit -m "test: verify local-first diary workflow"
```

- [ ] **Step 7: Verify attribution and push**

Run:

```bash
git log --format='%H%n%B%n---' | rg -i 'co-authored-by' && exit 1 || true
git status --short
git push -u origin main
```

Expected: no co-author trailers, a clean worktree, and `main` tracks `origin/main`.
