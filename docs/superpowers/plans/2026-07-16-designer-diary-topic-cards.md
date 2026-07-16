# Designer Diary Topic Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-narrative-per-day ritual with a day page containing an open-ended list of independent topic cards (title + Problem / Went Wrong / Learned / Next Step + own screenshots), removing the Capture → Reflect → Close ritual, draft/completed status, mood/energy, and the derived Proof of Progress card.

**Architecture:** `Entry` becomes a thin day shell (project, date, git summary). A new `Topic` entity (own Dexie table) holds one card's content and is the parent of its screenshots (`DiaryScreenshot.topicId` replaces `entryId`). A new `features/diary-day/` feature replaces `features/ritual/`, built around a single always-editable `DayPage` with a debounced-autosave pattern extended to cover an arbitrary number of topics. Diary and project timelines render topic titles/snippets directly instead of a Proof of Progress projection.

**Tech Stack:** Next.js App Router, TypeScript, Dexie/IndexedDB, Vitest + Testing Library, Playwright — all already in place, no new dependencies.

## Global Constraints

- No `status`, `mood`, `energy`, or completion gate on `Entry` — every field is optional and autosaves (per `2026-07-16-designer-diary-topic-cards-design.md`).
- A topic needs a title or other content before it is persisted (`domain/topic-rules.ts: hasSavableContent`).
- Screenshots attach to `Topic` via `topicId`, not `Entry`.
- There is no separate Proof of Progress record; the topic list is the record.
- No real diary data exists yet in this repo, so the Dexie schema can be redefined directly under `version(1)` — no migration path is required.
- Follow the existing repository-interface boundary: feature components consume `RepositoryBundle`, never Dexie directly.
- Commits use the user's configured Git identity; no `Co-authored-by` trailer.

---

## File Structure

- `domain/models.ts` — modify: `Entry` loses status/mood/energy/narrative fields; add `Topic`; `DiaryScreenshot.entryId` → `topicId`.
- `domain/topic-rules.ts` — create: `hasSavableContent(topic)`.
- `domain/topic-rules.test.ts` — create.
- `domain/entry-rules.ts`, `domain/entry-rules.test.ts` — delete.
- `domain/proof-of-progress.ts`, `domain/proof-of-progress.test.ts` — delete.
- `test/fixtures.ts` — modify: update `entry()`/`screenshot()`, add `topic()`.
- `lib/storage/db.ts` — modify: add `topics` table, re-key `screenshots` to `topicId`.
- `lib/storage/repositories.ts` — modify: add `TopicRepository`, change `ScreenshotRepository.listByEntry` → `listByTopic`, add `topics` to `RepositoryBundle`.
- `lib/storage/dexie-repositories.ts` — modify: implement `topics`, re-key screenshots, cascade deletes through topics.
- `lib/storage/dexie-repositories.test.ts` — modify.
- `lib/storage/repository-context.test.tsx` — modify: add `topics` to the test bundle.
- `features/diary-day/screenshot-input.tsx` — create (moved from `features/ritual/screenshot-input.tsx`, parameterized with `idPrefix`).
- `features/diary-day/screenshot-input.test.tsx` — create (moved from `features/ritual/screenshot-input.test.tsx`).
- `features/diary-day/topic-card.tsx` — create.
- `features/diary-day/topic-card.test.tsx` — create.
- `features/diary-day/day-page.tsx` — create (replaces `features/ritual/today-ritual.tsx`).
- `features/diary-day/day-page.test.tsx` — create.
- `features/ritual/` (`today-ritual.tsx`, `today-ritual.test.tsx`, `capture-step.tsx`, `reflect-step.tsx`, `close-step.tsx`, `proof-card.tsx`, `screenshot-input.tsx`, `screenshot-input.test.tsx`) — delete entire directory.
- `app/today/page.tsx` — modify: render `DayPage` instead of `TodayRitual`.
- `features/diary/diary-list.tsx`, `features/diary/diary-list.test.tsx` — modify.
- `features/projects/project-timeline.tsx`, `features/projects/project-timeline.test.tsx` — modify.
- `app/globals.css` — modify: remove ritual/proof-card/draft-card styles, add day-page/topic-card styles.
- `e2e/critical-flow.spec.ts` — modify.
- `e2e/visual-smoke.spec.ts` — modify (one heading string).
- `README.md` — modify.

---

### Task 1: Domain model and topic rules

**Files:**
- Modify: `domain/models.ts`
- Create: `domain/topic-rules.ts`
- Create: `domain/topic-rules.test.ts`
- Delete: `domain/entry-rules.ts`, `domain/entry-rules.test.ts`, `domain/proof-of-progress.ts`, `domain/proof-of-progress.test.ts`
- Modify: `test/fixtures.ts`

**Interfaces:**
- Produces: `Entry { id, projectId, entryDate, gitSummary, createdAt, updatedAt }`; `Topic { id, entryId, title, problem, wentWrong, learned, nextStep, sortOrder, createdAt, updatedAt }`; `DiaryScreenshot { id, topicId, blob, mimeType, caption, sortOrder, createdAt }`; `hasSavableContent(topic: Topic): boolean`; fixtures `project()`, `entry()`, `topic()`, `screenshot()`.

- [ ] **Step 1: Write the failing test for `hasSavableContent`**

Create `domain/topic-rules.test.ts`:

```ts
import type { Topic } from "./models";

import { hasSavableContent } from "./topic-rules";

function blankTopic(overrides: Partial<Topic> = {}): Topic {
  return {
    id: "topic-1",
    entryId: "entry-1",
    title: "",
    problem: "",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder: 0,
    createdAt: "2026-07-16T18:00:00.000Z",
    updatedAt: "2026-07-16T18:00:00.000Z",
    ...overrides,
  };
}

test("treats a topic with only whitespace fields as not worth saving", () => {
  expect(hasSavableContent(blankTopic({ title: "   " }))).toBe(false);
});

test("treats an entirely empty topic as not worth saving", () => {
  expect(hasSavableContent(blankTopic())).toBe(false);
});

test("treats a topic with a title as worth saving", () => {
  expect(hasSavableContent(blankTopic({ title: "Group sidebar cleanup" }))).toBe(true);
});

test("treats a topic with only a problem filled in as worth saving", () => {
  expect(
    hasSavableContent(blankTopic({ problem: "Sidebar turned into a management surface." })),
  ).toBe(true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test domain/topic-rules.test.ts`
Expected: FAIL — `Cannot find module './topic-rules'` (and `domain/models.ts` does not yet export `Topic`).

- [ ] **Step 3: Rewrite `domain/models.ts`**

Replace the entire contents of `domain/models.ts`:

```ts
export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface Entry {
  id: string;
  projectId: string;
  entryDate: string;
  gitSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  entryId: string;
  title: string;
  problem: string;
  wentWrong: string;
  learned: string;
  nextStep: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiaryScreenshot {
  id: string;
  topicId: string;
  blob: Blob;
  mimeType: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}
```

- [ ] **Step 4: Create `domain/topic-rules.ts`**

```ts
import type { Topic } from "./models";

export function hasSavableContent(topic: Topic): boolean {
  return [
    topic.title,
    topic.problem,
    topic.wentWrong,
    topic.learned,
    topic.nextStep,
  ].some((value) => value.trim().length > 0);
}
```

- [ ] **Step 5: Delete the files this design removes**

```bash
git rm domain/entry-rules.ts domain/entry-rules.test.ts domain/proof-of-progress.ts domain/proof-of-progress.test.ts
```

- [ ] **Step 6: Update `test/fixtures.ts`**

Replace the entire contents of `test/fixtures.ts`:

```ts
import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";

export const project = (overrides: Partial<Project> = {}): Project => ({
  id: "project-1",
  name: "Profile & Groups",
  description: "Identity and group management work.",
  color: "coral",
  createdAt: "2026-07-16T09:00:00.000Z",
  updatedAt: "2026-07-16T09:00:00.000Z",
  archivedAt: null,
  ...overrides,
});

export const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: "entry-1",
  projectId: "project-1",
  entryDate: "2026-07-16",
  gitSummary: "",
  createdAt: "2026-07-16T18:00:00.000Z",
  updatedAt: "2026-07-16T18:00:00.000Z",
  ...overrides,
});

export const topic = (overrides: Partial<Topic> = {}): Topic => ({
  id: "topic-1",
  entryId: "entry-1",
  title: "Group sidebar cleanup",
  problem: "The group sidebar had turned into a management surface.",
  wentWrong: "",
  learned: "",
  nextStep: "",
  sortOrder: 0,
  createdAt: "2026-07-16T18:00:00.000Z",
  updatedAt: "2026-07-16T18:00:00.000Z",
  ...overrides,
});

export const screenshot = (
  overrides: Partial<DiaryScreenshot> = {},
): DiaryScreenshot => ({
  id: "screenshot-1",
  topicId: "topic-1",
  blob: new Blob(["image"], { type: "image/png" }),
  mimeType: "image/png",
  caption: "Profile navigation",
  sortOrder: 0,
  createdAt: "2026-07-16T18:10:00.000Z",
  ...overrides,
});
```

- [ ] **Step 7: Run the test to verify it passes**

Run: `pnpm test domain/topic-rules.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 8: Commit**

```bash
git add domain/models.ts domain/topic-rules.ts domain/topic-rules.test.ts test/fixtures.ts
git add -u domain
git commit -m "feat: replace entry ritual fields with topic domain model"
```

---

### Task 2: Storage layer — Topic table, repositories, cascading deletes

**Files:**
- Modify: `lib/storage/db.ts`
- Modify: `lib/storage/repositories.ts`
- Modify: `lib/storage/dexie-repositories.ts`
- Modify: `lib/storage/dexie-repositories.test.ts`
- Modify: `lib/storage/repository-context.test.tsx`

**Interfaces:**
- Consumes: `Entry`, `Topic`, `DiaryScreenshot`, `Project` from Task 1.
- Produces: `TopicRepository { save(topic): Promise<void>; get(id): Promise<Topic | undefined>; listByEntry(entryId): Promise<Topic[]>; remove(id): Promise<void> }`; `ScreenshotRepository.listByTopic(topicId): Promise<DiaryScreenshot[]>` (replaces `listByEntry`); `RepositoryBundle.topics: TopicRepository`; `createDexieRepositories(dbName?): RepositoryBundle`.

- [ ] **Step 1: Write the failing repository tests**

Replace the entire contents of `lib/storage/dexie-repositories.test.ts`:

```ts
import { entry, project, screenshot, topic } from "@/test/fixtures";

import { createDexieRepositories } from "./dexie-repositories";

test("stores projects and returns active projects by most recent update", async () => {
  const repositories = createDexieRepositories(`projects-${crypto.randomUUID()}`);
  const older = project({ id: "older", name: "Older", updatedAt: "2026-07-15T09:00:00.000Z" });
  const newer = project({ id: "newer", name: "Newer", updatedAt: "2026-07-16T09:00:00.000Z" });

  await repositories.projects.save(older);
  await repositories.projects.save(newer);

  expect(await repositories.projects.get(older.id)).toEqual(older);
  expect((await repositories.projects.list()).map(({ id }) => id)).toEqual([
    newer.id,
    older.id,
  ]);

  repositories.close();
});

test("orders entries newest first and filters by project", async () => {
  const repositories = createDexieRepositories(`entries-${crypto.randomUUID()}`);
  const older = entry({ id: "older", entryDate: "2026-07-15", updatedAt: "2026-07-15T18:00:00.000Z" });
  const newer = entry({ id: "newer", entryDate: "2026-07-16", updatedAt: "2026-07-16T18:00:00.000Z" });
  const otherProject = entry({ id: "other", projectId: "project-2", entryDate: "2026-07-17" });

  await repositories.entries.save(older);
  await repositories.entries.save(newer);
  await repositories.entries.save(otherProject);

  expect((await repositories.entries.listAll()).map(({ id }) => id)).toEqual([
    otherProject.id,
    newer.id,
    older.id,
  ]);
  expect(
    (await repositories.entries.listByProject("project-1")).map(({ id }) => id),
  ).toEqual([newer.id, older.id]);

  repositories.close();
});

test("archives a project without deleting its history", async () => {
  const repositories = createDexieRepositories(`archive-${crypto.randomUUID()}`);
  await repositories.projects.save(project());

  await repositories.projects.archive("project-1", "2026-07-16T19:00:00.000Z");

  expect(await repositories.projects.list()).toEqual([]);
  expect(await repositories.projects.list({ includeArchived: true })).toHaveLength(1);

  repositories.close();
});

test("orders topics for an entry and reflects saved edits", async () => {
  const repositories = createDexieRepositories(`topics-${crypto.randomUUID()}`);
  const first = topic({ id: "first", sortOrder: 0, title: "Group sidebar cleanup" });
  const second = topic({ id: "second", sortOrder: 1, title: "4K scaling" });

  await repositories.topics.save(first);
  await repositories.topics.save(second);
  await repositories.topics.save({ ...first, title: "Group sidebar cleanup, revisited" });

  const stored = await repositories.topics.listByEntry("entry-1");
  expect(stored.map(({ id }) => id)).toEqual(["first", "second"]);
  expect(stored[0].title).toBe("Group sidebar cleanup, revisited");

  repositories.close();
});

test("deleting a topic also deletes its screenshots", async () => {
  const repositories = createDexieRepositories(`topic-delete-${crypto.randomUUID()}`);
  await repositories.topics.save(topic());
  await repositories.screenshots.save(screenshot());

  await repositories.topics.remove("topic-1");

  expect(await repositories.topics.get("topic-1")).toBeUndefined();
  expect(await repositories.screenshots.listByTopic("topic-1")).toEqual([]);

  repositories.close();
});

test("deleting an entry cascades through its topics and screenshots", async () => {
  const repositories = createDexieRepositories(`entry-delete-${crypto.randomUUID()}`);
  await repositories.entries.save(entry());
  await repositories.topics.save(topic());
  await repositories.screenshots.save(screenshot());

  await repositories.entries.remove("entry-1");

  expect(await repositories.entries.get("entry-1")).toBeUndefined();
  expect(await repositories.topics.listByEntry("entry-1")).toEqual([]);
  expect(await repositories.screenshots.listByTopic("topic-1")).toEqual([]);

  repositories.close();
});

test("explicit project deletion cascades through entries, topics, and screenshots", async () => {
  const repositories = createDexieRepositories(`project-delete-${crypto.randomUUID()}`);
  await repositories.projects.save(project());
  await repositories.entries.save(entry());
  await repositories.topics.save(topic());
  await repositories.screenshots.save(screenshot());

  await repositories.deleteProject("project-1");

  expect(await repositories.projects.get("project-1")).toBeUndefined();
  expect(await repositories.entries.listByProject("project-1")).toEqual([]);
  expect(await repositories.topics.listByEntry("entry-1")).toEqual([]);
  expect(await repositories.screenshots.listByTopic("topic-1")).toEqual([]);

  repositories.close();
});

test("healthcheck resolves while browser storage is available", async () => {
  const repositories = createDexieRepositories(`health-${crypto.randomUUID()}`);

  await expect(repositories.healthcheck()).resolves.toBeUndefined();

  repositories.close();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test lib/storage/dexie-repositories.test.ts`
Expected: FAIL — `repositories.topics` is undefined and `listByTopic` does not exist.

- [ ] **Step 3: Update `lib/storage/db.ts`**

Replace the entire contents:

```ts
import Dexie, { type EntityTable } from "dexie";

import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";

export class DiaryDatabase extends Dexie {
  projects!: EntityTable<Project, "id">;
  entries!: EntityTable<Entry, "id">;
  topics!: EntityTable<Topic, "id">;
  screenshots!: EntityTable<DiaryScreenshot, "id">;

  constructor(name = "designer-diary") {
    super(name);

    this.version(1).stores({
      projects: "id, name, archivedAt, updatedAt",
      entries: "id, projectId, entryDate, updatedAt",
      topics: "id, entryId, sortOrder, updatedAt",
      screenshots: "id, topicId, sortOrder, createdAt",
    });
  }
}
```

- [ ] **Step 4: Update `lib/storage/repositories.ts`**

Replace the entire contents:

```ts
import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";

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

export interface TopicRepository {
  save(topic: Topic): Promise<void>;
  get(id: string): Promise<Topic | undefined>;
  listByEntry(entryId: string): Promise<Topic[]>;
  remove(id: string): Promise<void>;
}

export interface ScreenshotRepository {
  save(screenshot: DiaryScreenshot): Promise<void>;
  listByTopic(topicId: string): Promise<DiaryScreenshot[]>;
  remove(id: string): Promise<void>;
}

export interface RepositoryBundle {
  projects: ProjectRepository;
  entries: EntryRepository;
  topics: TopicRepository;
  screenshots: ScreenshotRepository;
  healthcheck(): Promise<void>;
  deleteProject(id: string): Promise<void>;
  close(): void;
}
```

- [ ] **Step 5: Update `lib/storage/dexie-repositories.ts`**

Replace the entire contents:

```ts
import type { Entry, Project } from "@/domain/models";

import { DiaryDatabase } from "./db";
import type {
  EntryRepository,
  ProjectRepository,
  RepositoryBundle,
  ScreenshotRepository,
  TopicRepository,
} from "./repositories";

function newestEntryFirst(a: Entry, b: Entry) {
  return (
    b.entryDate.localeCompare(a.entryDate) ||
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

function newestProjectFirst(a: Project, b: Project) {
  return b.updatedAt.localeCompare(a.updatedAt);
}

export function createDexieRepositories(
  dbName = "designer-diary",
): RepositoryBundle {
  const db = new DiaryDatabase(dbName);

  const projects: ProjectRepository = {
    async save(project) {
      await db.projects.put(project);
    },
    async get(id) {
      return db.projects.get(id);
    },
    async list(options) {
      const records = await db.projects.toArray();
      return records
        .filter((project) => options?.includeArchived || !project.archivedAt)
        .sort(newestProjectFirst);
    },
    async archive(id, archivedAt) {
      await db.projects.update(id, { archivedAt, updatedAt: archivedAt });
    },
    async remove(id) {
      await db.projects.delete(id);
    },
  };

  const screenshots: ScreenshotRepository = {
    async save(screenshot) {
      await db.screenshots.put(screenshot);
    },
    async listByTopic(topicId) {
      const records = await db.screenshots.where("topicId").equals(topicId).toArray();
      return records.sort((a, b) => a.sortOrder - b.sortOrder);
    },
    async remove(id) {
      await db.screenshots.delete(id);
    },
  };

  const topics: TopicRepository = {
    async save(topic) {
      await db.topics.put(topic);
    },
    async get(id) {
      return db.topics.get(id);
    },
    async listByEntry(entryId) {
      const records = await db.topics.where("entryId").equals(entryId).toArray();
      return records.sort((a, b) => a.sortOrder - b.sortOrder);
    },
    async remove(id) {
      await db.transaction("rw", db.topics, db.screenshots, async () => {
        await db.screenshots.where("topicId").equals(id).delete();
        await db.topics.delete(id);
      });
    },
  };

  const entries: EntryRepository = {
    async save(entry) {
      await db.entries.put(entry);
    },
    async get(id) {
      return db.entries.get(id);
    },
    async listAll() {
      return (await db.entries.toArray()).sort(newestEntryFirst);
    },
    async listByProject(projectId) {
      const records = await db.entries.where("projectId").equals(projectId).toArray();
      return records.sort(newestEntryFirst);
    },
    async remove(id) {
      await db.transaction(
        "rw",
        db.entries,
        db.topics,
        db.screenshots,
        async () => {
          const relatedTopics = await db.topics.where("entryId").equals(id).toArray();
          const topicIds = relatedTopics.map((topic) => topic.id);

          if (topicIds.length > 0) {
            await db.screenshots.where("topicId").anyOf(topicIds).delete();
          }

          await db.topics.where("entryId").equals(id).delete();
          await db.entries.delete(id);
        },
      );
    },
  };

  return {
    projects,
    entries,
    topics,
    screenshots,
    async healthcheck() {
      await db.open();
      await db.projects.limit(1).primaryKeys();
    },
    async deleteProject(id) {
      await db.transaction(
        "rw",
        db.projects,
        db.entries,
        db.topics,
        db.screenshots,
        async () => {
          const relatedEntries = await db.entries
            .where("projectId")
            .equals(id)
            .toArray();
          const entryIds = relatedEntries.map((entry) => entry.id);

          if (entryIds.length > 0) {
            const relatedTopics = await db.topics
              .where("entryId")
              .anyOf(entryIds)
              .toArray();
            const topicIds = relatedTopics.map((topic) => topic.id);

            if (topicIds.length > 0) {
              await db.screenshots.where("topicId").anyOf(topicIds).delete();
            }

            await db.topics.where("entryId").anyOf(entryIds).delete();
          }

          await db.entries.where("projectId").equals(id).delete();
          await db.projects.delete(id);
        },
      );
    },
    close() {
      db.close();
    },
  };
}
```

- [ ] **Step 6: Update `lib/storage/repository-context.test.tsx`**

In `lib/storage/repository-context.test.tsx`, update the `repositoryBundle` helper to include `topics`:

```ts
const repositoryBundle = (
  healthcheck: RepositoryBundle["healthcheck"] = async () => undefined,
): RepositoryBundle => ({
  projects: {} as RepositoryBundle["projects"],
  entries: {} as RepositoryBundle["entries"],
  topics: {} as RepositoryBundle["topics"],
  screenshots: {} as RepositoryBundle["screenshots"],
  healthcheck,
  deleteProject: async () => undefined,
  close: () => undefined,
});
```

Leave the rest of the file unchanged.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `pnpm test lib/storage`
Expected: PASS (all tests in `dexie-repositories.test.ts` and `repository-context.test.tsx`)

- [ ] **Step 8: Typecheck**

Run: `pnpm typecheck`
Expected: Errors only in files not yet updated in this task list (`features/ritual/*`, `features/diary/diary-list.tsx`, `features/projects/project-timeline.tsx`, `app/today/page.tsx`) — confirm no errors under `lib/storage/` or `domain/`.

- [ ] **Step 9: Commit**

```bash
git add lib/storage
git commit -m "feat: add Topic repository and re-key screenshots to topics"
```

---

### Task 3: Move and parameterize the screenshot input for multiple topics per page

**Files:**
- Create: `features/diary-day/screenshot-input.tsx`
- Create: `features/diary-day/screenshot-input.test.tsx`
- Delete: `features/ritual/screenshot-input.tsx`, `features/ritual/screenshot-input.test.tsx`

**Interfaces:**
- Consumes: `DiaryScreenshot` from Task 1; `compressImage` from `@/lib/storage/image-processing` (unchanged); `Field`, `Button` from `@/components/ui` (unchanged).
- Produces: `ScreenshotInput({ idPrefix, onAdd, onCaption, onMove, onRemove, screenshots })` — same behavior as before, but every element id is namespaced with `idPrefix` so multiple instances can render on one page without id collisions.

- [ ] **Step 1: Write the failing test**

Create `features/diary-day/screenshot-input.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { screenshot } from "@/test/fixtures";

import { ScreenshotInput } from "./screenshot-input";

test("reports unsupported screenshot formats without calling persistence", async () => {
  const user = userEvent.setup({ applyAccept: false });
  const onAdd = vi.fn();
  render(
    <ScreenshotInput
      idPrefix="topic-1"
      onAdd={onAdd}
      onCaption={vi.fn()}
      onMove={vi.fn()}
      onRemove={vi.fn()}
      screenshots={[]}
    />,
  );

  await user.upload(
    screen.getByLabelText("Screenshots"),
    new File(["gif"], "evidence.gif", { type: "image/gif" }),
  );

  expect(
    await screen.findByText("Choose a JPEG, PNG, or WebP image."),
  ).toBeInTheDocument();
  expect(onAdd).not.toHaveBeenCalled();
});

test("passes prepared screenshot evidence to persistence", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn(async () => undefined);
  render(
    <ScreenshotInput
      idPrefix="topic-1"
      onAdd={onAdd}
      onCaption={vi.fn()}
      onMove={vi.fn()}
      onRemove={vi.fn()}
      screenshots={[]}
    />,
  );
  const file = new File(["png"], "evidence.png", { type: "image/png" });

  await user.upload(screen.getByLabelText("Screenshots"), file);

  expect(onAdd).toHaveBeenCalledWith(file);
});

test("edits, reorders, and removes persisted screenshot evidence", async () => {
  const user = userEvent.setup();
  const onCaption = vi.fn();
  const onMove = vi.fn();
  const onRemove = vi.fn();
  render(
    <ScreenshotInput
      idPrefix="topic-1"
      onAdd={vi.fn()}
      onCaption={onCaption}
      onMove={onMove}
      onRemove={onRemove}
      screenshots={[
        screenshot({ caption: "Profile screen" }),
        screenshot({ id: "screenshot-2", caption: "Groups screen", sortOrder: 1 }),
      ]}
    />,
  );

  const caption = screen.getByLabelText("Caption for screenshot 1");
  fireEvent.change(caption, { target: { value: "Updated profile screen" } });
  await user.click(screen.getByRole("button", { name: "Move screenshot 1 down" }));
  await user.click(screen.getByRole("button", { name: "Remove screenshot 1" }));

  expect(onCaption).toHaveBeenLastCalledWith("screenshot-1", "Updated profile screen");
  expect(onMove).toHaveBeenCalledWith("screenshot-1", "down");
  expect(onRemove).toHaveBeenCalledWith("screenshot-1");
});

test("namespaces input ids so two instances can render on the same page", () => {
  render(
    <>
      <ScreenshotInput
        idPrefix="topic-1"
        onAdd={vi.fn()}
        onCaption={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
        screenshots={[]}
      />
      <ScreenshotInput
        idPrefix="topic-2"
        onAdd={vi.fn()}
        onCaption={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
        screenshots={[]}
      />
    </>,
  );

  const inputs = screen.getAllByLabelText("Screenshots");
  expect(inputs).toHaveLength(2);
  expect(inputs[0].id).toBe("topic-1-screenshots");
  expect(inputs[1].id).toBe("topic-2-screenshots");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test features/diary-day/screenshot-input.test.tsx`
Expected: FAIL — `Cannot find module './screenshot-input'`

- [ ] **Step 3: Create `features/diary-day/screenshot-input.tsx`**

```tsx
"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { DiaryScreenshot } from "@/domain/models";
import { compressImage } from "@/lib/storage/image-processing";

interface ScreenshotInputProps {
  idPrefix: string;
  onAdd(file: File): Promise<void>;
  onCaption(id: string, caption: string): void;
  onMove(id: string, direction: "up" | "down"): void;
  onRemove(id: string): void;
  screenshots: DiaryScreenshot[];
}

export function ScreenshotInput({
  idPrefix,
  onAdd,
  onCaption,
  onMove,
  onRemove,
  screenshots,
}: ScreenshotInputProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = `${idPrefix}-screenshots`;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");

    try {
      await onAdd(await compressImage(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This screenshot could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screenshot-field">
      <Field id={inputId} label="Screenshots" optional error={error}>
        <input
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          id={inputId}
          onChange={(event) => void handleFile(event.target.files?.[0])}
          type="file"
        />
      </Field>
      {screenshots.length > 0 ? (
        <ol className="screenshot-list">
          {screenshots.map((screenshot, index) => (
            <li key={screenshot.id}>
              <Field
                id={`${idPrefix}-screenshot-caption-${screenshot.id}`}
                label={`Caption for screenshot ${index + 1}`}
                optional
              >
                <input
                  id={`${idPrefix}-screenshot-caption-${screenshot.id}`}
                  onChange={(event) => onCaption(screenshot.id, event.target.value)}
                  value={screenshot.caption}
                />
              </Field>
              <div className="button-row">
                <Button
                  aria-label={`Move screenshot ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => onMove(screenshot.id, "up")}
                  type="button"
                  variant="secondary"
                >
                  ↑
                </Button>
                <Button
                  aria-label={`Move screenshot ${index + 1} down`}
                  disabled={index === screenshots.length - 1}
                  onClick={() => onMove(screenshot.id, "down")}
                  type="button"
                  variant="secondary"
                >
                  ↓
                </Button>
                <Button
                  aria-label={`Remove screenshot ${index + 1}`}
                  onClick={() => onRemove(screenshot.id)}
                  type="button"
                  variant="danger"
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 4: Delete the old ritual screenshot input**

```bash
git rm features/ritual/screenshot-input.tsx features/ritual/screenshot-input.test.tsx
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test features/diary-day/screenshot-input.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add features/diary-day/screenshot-input.tsx features/diary-day/screenshot-input.test.tsx
git add -u features/ritual
git commit -m "feat: move screenshot input into diary-day and namespace its ids"
```

---

### Task 4: TopicCard component

**Files:**
- Create: `features/diary-day/topic-card.tsx`
- Create: `features/diary-day/topic-card.test.tsx`

**Interfaces:**
- Consumes: `Topic`, `DiaryScreenshot` from Task 1; `ScreenshotInput` from Task 3; `Field`, `Button` from `@/components/ui`.
- Produces: `TopicCard({ index, topic, screenshots, onUpdate, onRemove, onAddScreenshot, onCaptionScreenshot, onMoveScreenshot, onRemoveScreenshot })`, where `onUpdate<K extends keyof Topic>(field: K, value: Topic[K]): void`.

- [ ] **Step 1: Write the failing test**

Create `features/diary-day/topic-card.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { screenshot, topic } from "@/test/fixtures";

import { TopicCard } from "./topic-card";

test("edits every topic field independently", async () => {
  const user = userEvent.setup();
  const onUpdate = vi.fn();
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={vi.fn()}
      onRemoveScreenshot={vi.fn()}
      onUpdate={onUpdate}
      screenshots={[]}
      topic={topic({ title: "", problem: "", wentWrong: "", learned: "", nextStep: "" })}
    />,
  );

  await user.type(screen.getByLabelText("Topic 1 title"), "G");
  expect(onUpdate).toHaveBeenCalledWith("title", "G");

  await user.type(screen.getByLabelText("What problem was I solving?"), "P");
  expect(onUpdate).toHaveBeenCalledWith("problem", "P");

  await user.type(screen.getByLabelText("What went wrong / feels off?"), "W");
  expect(onUpdate).toHaveBeenCalledWith("wentWrong", "W");

  await user.type(screen.getByLabelText("What I learned"), "L");
  expect(onUpdate).toHaveBeenCalledWith("learned", "L");

  await user.type(screen.getByLabelText("Next step"), "N");
  expect(onUpdate).toHaveBeenCalledWith("nextStep", "N");
});

test("removes a topic immediately when it has no screenshots", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[]}
      topic={topic()}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(onRemove).toHaveBeenCalled();
});

test("confirms before removing a topic that has screenshots", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[screenshot()]}
      topic={topic()}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(window.confirm).toHaveBeenCalledWith(
    "Delete this topic and its screenshots? This cannot be undone.",
  );
  expect(onRemove).toHaveBeenCalled();
});

test("does not remove a topic with screenshots when the confirmation is declined", async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(false);
  render(
    <TopicCard
      index={0}
      onAddScreenshot={vi.fn()}
      onCaptionScreenshot={vi.fn()}
      onMoveScreenshot={vi.fn()}
      onRemove={onRemove}
      onRemoveScreenshot={vi.fn()}
      onUpdate={vi.fn()}
      screenshots={[screenshot()]}
      topic={topic()}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(onRemove).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test features/diary-day/topic-card.test.tsx`
Expected: FAIL — `Cannot find module './topic-card'`

- [ ] **Step 3: Create `features/diary-day/topic-card.tsx`**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { DiaryScreenshot, Topic } from "@/domain/models";

import { ScreenshotInput } from "./screenshot-input";

type UpdateTopic = <K extends keyof Topic>(field: K, value: Topic[K]) => void;

export function TopicCard({
  index,
  onAddScreenshot,
  onCaptionScreenshot,
  onMoveScreenshot,
  onRemove,
  onRemoveScreenshot,
  onUpdate,
  screenshots,
  topic,
}: {
  index: number;
  onAddScreenshot(file: File): Promise<void>;
  onCaptionScreenshot(id: string, caption: string): void;
  onMoveScreenshot(id: string, direction: "up" | "down"): void;
  onRemove(): void;
  onRemoveScreenshot(id: string): void;
  onUpdate: UpdateTopic;
  screenshots: DiaryScreenshot[];
  topic: Topic;
}) {
  function removeTopic() {
    if (
      screenshots.length > 0 &&
      !window.confirm(
        "Delete this topic and its screenshots? This cannot be undone.",
      )
    ) {
      return;
    }
    onRemove();
  }

  return (
    <article className="topic-card">
      <div className="topic-card__header">
        <Field id={`topic-title-${topic.id}`} label={`Topic ${index + 1} title`}>
          <input
            id={`topic-title-${topic.id}`}
            onChange={(event) => onUpdate("title", event.target.value)}
            placeholder="What were you working on?"
            value={topic.title}
          />
        </Field>
        <Button
          aria-label={`Remove topic ${index + 1}`}
          onClick={removeTopic}
          type="button"
          variant="danger"
        >
          Remove
        </Button>
      </div>
      <Field id={`topic-problem-${topic.id}`} label="What problem was I solving?" optional>
        <textarea
          id={`topic-problem-${topic.id}`}
          onChange={(event) => onUpdate("problem", event.target.value)}
          value={topic.problem}
        />
      </Field>
      <Field id={`topic-went-wrong-${topic.id}`} label="What went wrong / feels off?" optional>
        <textarea
          id={`topic-went-wrong-${topic.id}`}
          onChange={(event) => onUpdate("wentWrong", event.target.value)}
          value={topic.wentWrong}
        />
      </Field>
      <Field id={`topic-learned-${topic.id}`} label="What I learned" optional>
        <textarea
          id={`topic-learned-${topic.id}`}
          onChange={(event) => onUpdate("learned", event.target.value)}
          value={topic.learned}
        />
      </Field>
      <Field id={`topic-next-step-${topic.id}`} label="Next step" optional>
        <textarea
          id={`topic-next-step-${topic.id}`}
          onChange={(event) => onUpdate("nextStep", event.target.value)}
          value={topic.nextStep}
        />
      </Field>
      <ScreenshotInput
        idPrefix={`topic-${topic.id}`}
        onAdd={onAddScreenshot}
        onCaption={onCaptionScreenshot}
        onMove={onMoveScreenshot}
        onRemove={onRemoveScreenshot}
        screenshots={screenshots}
      />
    </article>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test features/diary-day/topic-card.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add features/diary-day/topic-card.tsx features/diary-day/topic-card.test.tsx
git commit -m "feat: add TopicCard component"
```

---

### Task 5: DayPage — replaces the ritual, wire up `/today`

**Files:**
- Create: `features/diary-day/day-page.tsx`
- Create: `features/diary-day/day-page.test.tsx`
- Modify: `app/today/page.tsx`

**Interfaces:**
- Consumes: `TopicCard` from Task 4; `hasSavableContent` from Task 1; `RepositoryBundle`, `useRepositories` from Task 2.
- Produces: `DayPage({ entryId }: { entryId?: string })`.

- [ ] **Step 1: Write the failing tests**

Create `features/diary-day/day-page.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { project } from "@/test/fixtures";

import { DayPage } from "./day-page";

function createRepositories(
  initialEntries: Entry[] = [],
  initialTopics: Topic[] = [],
) {
  const entries = [...initialEntries];
  const topics = [...initialTopics];
  const screenshots: DiaryScreenshot[] = [];
  const projects: Project[] = [project()];

  const repositories: RepositoryBundle = {
    projects: {
      save: async () => undefined,
      get: async (id) => projects.find((item) => item.id === id),
      list: async () => projects,
      archive: async () => undefined,
      remove: async () => undefined,
    },
    entries: {
      save: async (value) => {
        const index = entries.findIndex((item) => item.id === value.id);
        if (index >= 0) entries[index] = value;
        else entries.push(value);
      },
      get: async (id) => entries.find((item) => item.id === id),
      listAll: async () => entries,
      listByProject: async (projectId) =>
        entries.filter((item) => item.projectId === projectId),
      remove: async () => undefined,
    },
    topics: {
      save: async (value) => {
        const index = topics.findIndex((item) => item.id === value.id);
        if (index >= 0) topics[index] = value;
        else topics.push(value);
      },
      get: async (id) => topics.find((item) => item.id === id),
      listByEntry: async (entryId) =>
        topics.filter((item) => item.entryId === entryId),
      remove: async (id) => {
        const index = topics.findIndex((item) => item.id === id);
        if (index >= 0) topics.splice(index, 1);
      },
    },
    screenshots: {
      save: async (value) => {
        screenshots.push(value);
      },
      listByTopic: async (topicId) =>
        screenshots.filter((item) => item.topicId === topicId),
      remove: async () => undefined,
    },
    healthcheck: async () => undefined,
    deleteProject: async () => undefined,
    close: () => undefined,
  };

  return { entries, topics, repositories };
}

test("adds two topics with independent fields and persists them after autosave", async () => {
  const user = userEvent.setup();
  const { entries, topics, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await user.selectOptions(await screen.findByLabelText("Project"), "project-1");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.click(screen.getByRole("button", { name: "Add topic" }));

  await user.type(screen.getByLabelText("Topic 1 title"), "Group sidebar cleanup");
  const problemFields = screen.getAllByLabelText("What problem was I solving?");
  await user.type(problemFields[0], "Sidebar turned into a management surface.");
  await user.type(screen.getByLabelText("Topic 2 title"), "4K scaling");

  await waitFor(() => expect(topics).toHaveLength(2));
  expect(
    topics.find((topic) => topic.title === "Group sidebar cleanup")?.problem,
  ).toBe("Sidebar turned into a management surface.");
  expect(topics.find((topic) => topic.title === "4K scaling")?.problem).toBe("");
  expect(entries).toHaveLength(1);
  expect(entries[0].projectId).toBe("project-1");
});

test("removes a topic immediately when it has no screenshots", async () => {
  const user = userEvent.setup();
  const { topics, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  await screen.findByLabelText("Project");
  await user.click(screen.getByRole("button", { name: "Add topic" }));
  await user.type(screen.getByLabelText("Topic 1 title"), "Group sidebar cleanup");
  await waitFor(() => expect(topics).toHaveLength(1));

  await user.click(screen.getByRole("button", { name: "Remove topic 1" }));

  expect(screen.queryByLabelText("Topic 1 title")).not.toBeInTheDocument();
});

test("asks for a project before showing the day", async () => {
  const { repositories } = createRepositories();
  repositories.projects.list = async () => [];
  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("heading", {
      name: "Create a project before starting today’s entry",
    }),
  ).toBeInTheDocument();
});

test("loads an existing day's topics without replacing their identity", async () => {
  const existingEntry: Entry = {
    id: "existing-entry",
    projectId: "project-1",
    entryDate: "2026-07-15",
    gitSummary: "",
    createdAt: "2026-07-15T18:00:00.000Z",
    updatedAt: "2026-07-15T18:00:00.000Z",
  };
  const existingTopic: Topic = {
    id: "existing-topic",
    entryId: "existing-entry",
    title: "Calendar sync flow",
    problem: "Needs proper confirmation states.",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder: 0,
    createdAt: "2026-07-15T18:05:00.000Z",
    updatedAt: "2026-07-15T18:05:00.000Z",
  };
  const { topics, repositories } = createRepositories([existingEntry], [existingTopic]);

  render(
    <RepositoryProvider repositories={repositories}>
      <DayPage entryId="existing-entry" />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Calendar sync flow")).toBeInTheDocument();
  await userEvent.setup().type(screen.getByLabelText("Topic 1 title"), " updates");

  await waitFor(() =>
    expect(topics.find((topic) => topic.id === "existing-topic")?.title).toBe(
      "Calendar sync flow updates",
    ),
  );
  expect(topics).toHaveLength(1);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test features/diary-day/day-page.test.tsx`
Expected: FAIL — `Cannot find module './day-page'`

- [ ] **Step 3: Create `features/diary-day/day-page.tsx`**

```tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";
import { hasSavableContent } from "@/domain/topic-rules";
import { useRepositories } from "@/lib/storage/repository-context";

import { TopicCard } from "./topic-card";

type SaveState = "idle" | "saving" | "saved" | "failed";

function createEntry(): Entry {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    projectId: "",
    entryDate: now.slice(0, 10),
    gitSummary: "",
    createdAt: now,
    updatedAt: now,
  };
}

function createTopic(entryId: string, sortOrder: number): Topic {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    entryId,
    title: "",
    problem: "",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder,
    createdAt: now,
    updatedAt: now,
  };
}

export function DayPage({ entryId }: { entryId?: string }) {
  const repositories = useRepositories();
  const [entry, setEntry] = useState(createEntry);
  const [projects, setProjects] = useState<Project[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [screenshotsByTopic, setScreenshotsByTopic] = useState<
    Record<string, DiaryScreenshot[]>
  >({});
  const [loaded, setLoaded] = useState(false);
  const [entryDirty, setEntryDirty] = useState(false);
  const [dirtyTopicIds, setDirtyTopicIds] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");

  useEffect(() => {
    let active = true;
    Promise.all([
      repositories.projects.list(),
      entryId ? repositories.entries.get(entryId) : Promise.resolve(undefined),
      entryId ? repositories.topics.listByEntry(entryId) : Promise.resolve([]),
    ]).then(async ([availableProjects, existingEntry, existingTopics]) => {
      const screenshotEntries = await Promise.all(
        existingTopics.map(
          async (topic) =>
            [topic.id, await repositories.screenshots.listByTopic(topic.id)] as const,
        ),
      );
      if (!active) return;
      setProjects(availableProjects);
      if (existingEntry) setEntry(existingEntry);
      setTopics(existingTopics);
      setScreenshotsByTopic(Object.fromEntries(screenshotEntries));
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [entryId, repositories]);

  useEffect(() => {
    if (!loaded || (!entryDirty && dirtyTopicIds.size === 0)) return;
    const timeout = window.setTimeout(() => {
      const now = new Date().toISOString();
      const savableTopics = topics.filter(
        (topic) => dirtyTopicIds.has(topic.id) && hasSavableContent(topic),
      );
      const writes: Promise<unknown>[] = [];

      if (entryDirty) {
        const updatedEntry = { ...entry, updatedAt: now };
        writes.push(
          repositories.entries.save(updatedEntry).then(() => setEntry(updatedEntry)),
        );
      }
      writes.push(
        ...savableTopics.map((topic) =>
          repositories.topics.save({ ...topic, updatedAt: now }),
        ),
      );

      Promise.all(writes).then(
        () => {
          setEntryDirty(false);
          setDirtyTopicIds(new Set());
          setSaveState("saved");
        },
        () => setSaveState("failed"),
      );
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [dirtyTopicIds, entry, entryDirty, loaded, repositories, topics]);

  function updateEntry<K extends keyof Entry>(field: K, value: Entry[K]) {
    setEntry((current) => ({ ...current, [field]: value }));
    setEntryDirty(true);
    setSaveState("saving");
  }

  function addTopic() {
    const newTopic = createTopic(entry.id, topics.length);
    setTopics((current) => [...current, newTopic]);
    setScreenshotsByTopic((current) => ({ ...current, [newTopic.id]: [] }));
  }

  function updateTopic<K extends keyof Topic>(topicId: string, field: K, value: Topic[K]) {
    setTopics((current) =>
      current.map((topic) => (topic.id === topicId ? { ...topic, [field]: value } : topic)),
    );
    setDirtyTopicIds((current) => new Set(current).add(topicId));
    setEntryDirty(true);
    setSaveState("saving");
  }

  async function removeTopic(topicId: string) {
    await repositories.topics.remove(topicId);
    setTopics((current) => current.filter((topic) => topic.id !== topicId));
    setScreenshotsByTopic((current) => {
      const next = { ...current };
      delete next[topicId];
      return next;
    });
  }

  async function addScreenshot(topicId: string, file: File) {
    const evidence: DiaryScreenshot = {
      id: crypto.randomUUID(),
      topicId,
      blob: file,
      mimeType: file.type,
      caption: file.name,
      sortOrder: screenshotsByTopic[topicId]?.length ?? 0,
      createdAt: new Date().toISOString(),
    };
    await repositories.screenshots.save(evidence);
    setScreenshotsByTopic((current) => ({
      ...current,
      [topicId]: [...(current[topicId] ?? []), evidence],
    }));
  }

  function captionScreenshot(topicId: string, id: string, caption: string) {
    setScreenshotsByTopic((current) => ({
      ...current,
      [topicId]: (current[topicId] ?? []).map((screenshot) => {
        if (screenshot.id !== id) return screenshot;
        const updated = { ...screenshot, caption };
        void repositories.screenshots.save(updated);
        return updated;
      }),
    }));
  }

  function moveScreenshot(topicId: string, id: string, direction: "up" | "down") {
    setScreenshotsByTopic((current) => {
      const list = current[topicId] ?? [];
      const index = list.findIndex((screenshot) => screenshot.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= list.length) return current;

      const reordered = [...list];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      const updated = reordered.map((screenshot, sortOrder) => ({ ...screenshot, sortOrder }));
      void Promise.all(updated.map(repositories.screenshots.save));
      return { ...current, [topicId]: updated };
    });
  }

  function removeScreenshot(topicId: string, id: string) {
    void repositories.screenshots.remove(id).then(() => {
      setScreenshotsByTopic((current) => {
        const list = (current[topicId] ?? [])
          .filter((screenshot) => screenshot.id !== id)
          .map((screenshot, sortOrder) => ({ ...screenshot, sortOrder }));
        return { ...current, [topicId]: list };
      });
    });
  }

  if (!loaded) return <p role="status">Opening today…</p>;

  if (projects.length === 0) {
    return (
      <main className="page">
        <EmptyState
          title="Create a project before starting today’s entry"
          description="A project gives today’s topics somewhere to accumulate."
          action={<Link className="button button--primary" href="/projects">Create a project</Link>}
        />
      </main>
    );
  }

  return (
    <main className="day-page">
      <div className="day-page__topbar">
        <span>{entry.entryDate}</span>
        <StatusMessage>
          {saveState === "saving" ? "Saving…" : null}
          {saveState === "saved" ? "Saved locally" : null}
          {saveState === "failed" ? "Couldn’t save — your latest changes are still on this screen." : null}
        </StatusMessage>
      </div>
      <div className="day-page__body">
        <Field id="entry-project" label="Project">
          <select
            id="entry-project"
            onChange={(event) => updateEntry("projectId", event.target.value)}
            value={entry.projectId}
          >
            <option value="">Choose a project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
        </Field>
        <Field id="entry-git-summary" label="Git summary" optional>
          <textarea
            id="entry-git-summary"
            onChange={(event) => updateEntry("gitSummary", event.target.value)}
            placeholder="Paste commits or a short change summary."
            value={entry.gitSummary}
          />
        </Field>
        <div className="day-page__topics">
          {topics.map((topic, index) => (
            <TopicCard
              index={index}
              key={topic.id}
              onAddScreenshot={(file) => addScreenshot(topic.id, file)}
              onCaptionScreenshot={(id, caption) => captionScreenshot(topic.id, id, caption)}
              onMoveScreenshot={(id, direction) => moveScreenshot(topic.id, id, direction)}
              onRemove={() => void removeTopic(topic.id)}
              onRemoveScreenshot={(id) => removeScreenshot(topic.id, id)}
              onUpdate={(field, value) => updateTopic(topic.id, field, value)}
              screenshots={screenshotsByTopic[topic.id] ?? []}
              topic={topic}
            />
          ))}
        </div>
        <Button type="button" onClick={addTopic}>Add topic</Button>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Update `app/today/page.tsx`**

Replace the entire contents:

```tsx
import { DayPage } from "@/features/diary-day/day-page";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  const { entry } = await searchParams;
  return <DayPage entryId={entry} />;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test features/diary-day/day-page.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add features/diary-day/day-page.tsx features/diary-day/day-page.test.tsx app/today/page.tsx
git commit -m "feat: add DayPage and wire it up as the /today route"
```

---

### Task 6: Delete the old ritual feature and its remaining files

**Files:**
- Delete: `features/ritual/today-ritual.tsx`, `features/ritual/today-ritual.test.tsx`, `features/ritual/capture-step.tsx`, `features/ritual/reflect-step.tsx`, `features/ritual/close-step.tsx`, `features/ritual/proof-card.tsx`

**Interfaces:** None — this task only removes files no longer referenced after Task 5.

- [ ] **Step 1: Confirm nothing still imports the ritual feature**

Run: `rg "features/ritual" --type ts --type tsx`
Expected: No matches (Task 5 already retargeted `app/today/page.tsx`; `features/ritual/screenshot-input.*` was already removed in Task 3).

- [ ] **Step 2: Delete the remaining ritual files**

```bash
git rm features/ritual/today-ritual.tsx features/ritual/today-ritual.test.tsx features/ritual/capture-step.tsx features/ritual/reflect-step.tsx features/ritual/close-step.tsx features/ritual/proof-card.tsx
```

- [ ] **Step 3: Run the full unit/component suite to verify nothing else depended on these files**

Run: `pnpm test`
Expected: PASS — no failures, no lingering imports from `features/ritual`.

- [ ] **Step 4: Commit**

```bash
git commit -m "chore: remove the Capture/Reflect/Close ritual feature"
```

---

### Task 7: Diary — render topic titles/snippets instead of Proof of Progress

**Files:**
- Modify: `features/diary/diary-list.tsx`
- Modify: `features/diary/diary-list.test.tsx`

**Interfaces:**
- Consumes: `Entry`, `Project`, `Topic` from Task 1; `RepositoryBundle.topics.listByEntry` from Task 2.

- [ ] **Step 1: Write the failing tests**

Replace the entire contents of `features/diary/diary-list.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Entry, Project } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project, topic } from "@/test/fixtures";

import { DiaryList } from "./diary-list";

function repositoriesFor(
  projects: Project[],
  entries: Entry[],
  topicsByEntry: Record<string, ReturnType<typeof topic>[]> = {},
) {
  const remove = vi.fn(async () => undefined);
  return {
    remove,
    repositories: {
      projects: {
        list: async () => projects,
        get: async (id: string) => projects.find((item) => item.id === id),
      },
      entries: { listAll: async () => entries, remove },
      topics: {
        listByEntry: async (entryId: string) => topicsByEntry[entryId] ?? [],
      },
    } as unknown as RepositoryBundle,
  };
}

test("shows newest entries first with project and topic titles", async () => {
  const older = entry({ id: "older", entryDate: "2026-07-15" });
  const newer = entry({ id: "newer", projectId: "project-2", entryDate: "2026-07-16" });
  const { repositories } = repositoriesFor(
    [project(), project({ id: "project-2", name: "Design System" })],
    [older, newer],
    {
      older: [topic({ id: "older-topic", entryId: "older", title: "Older topic" })],
      newer: [topic({ id: "newer-topic", entryId: "newer", title: "Newer topic" })],
    },
  );
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("Newer topic")).toBeInTheDocument();
  expect(screen.getByText("Design System")).toBeInTheDocument();
  expect(document.body.textContent?.indexOf("Newer topic")).toBeLessThan(
    document.body.textContent?.indexOf("Older topic") ?? 0,
  );
});

test("confirms before deleting a day and its topics", async () => {
  const user = userEvent.setup();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const { repositories, remove } = repositoriesFor([project()], [entry()], {
    "entry-1": [topic()],
  });
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  await user.click(await screen.findByRole("button", { name: "Delete entry" }));

  expect(window.confirm).toHaveBeenCalledWith(
    "Delete this day and its topics? This cannot be undone.",
  );
  await waitFor(() => expect(remove).toHaveBeenCalledWith("entry-1"));
});

test("points an empty diary toward today's entry", async () => {
  const { repositories } = repositoriesFor([], []);
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("link", { name: "Start today’s entry" }),
  ).toHaveAttribute("href", "/today");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test features/diary/diary-list.test.tsx`
Expected: FAIL — current component still imports `toProofOfProgress` (deleted in Task 1) and renders `status`/`progressNarrative`.

- [ ] **Step 3: Replace `features/diary/diary-list.tsx`**

```tsx
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Entry, Project, Topic } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

interface DiaryItem {
  entry: Entry;
  project: Project;
  topics: Topic[];
}

export function DiaryList() {
  const repositories = useRepositories();
  const [items, setItems] = useState<DiaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadItems = useCallback(async () => {
    const [projects, entries] = await Promise.all([
      repositories.projects.list({ includeArchived: true }),
      repositories.entries.listAll(),
    ]);
    const projectsById = new Map(projects.map((project) => [project.id, project]));
    const sortedEntries = [...entries].sort(
      (a, b) =>
        b.entryDate.localeCompare(a.entryDate) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
    const hydrated = await Promise.all(
      sortedEntries.map(async (entry) => ({
        entry,
        project: projectsById.get(entry.projectId),
        topics: await repositories.topics.listByEntry(entry.id),
      })),
    );

    return hydrated.filter(
      (item): item is DiaryItem => item.project !== undefined,
    );
  }, [repositories]);

  const refresh = useCallback(async () => {
    setItems(await loadItems());
    setLoading(false);
  }, [loadItems]);

  useEffect(() => {
    let active = true;
    loadItems().then((nextItems) => {
      if (active) {
        setItems(nextItems);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [loadItems]);

  async function removeEntry(id: string) {
    if (
      !window.confirm(
        "Delete this day and its topics? This cannot be undone.",
      )
    ) {
      return;
    }
    await repositories.entries.remove(id);
    await refresh();
  }

  if (loading) return <p role="status">Loading your diary…</p>;

  if (items.length === 0) {
    return (
      <main className="page">
        <EmptyState
          title="Your days will collect here"
          description="Start today’s entry and the diary will start telling the longer story."
          action={<Link className="button button--primary" href="/today">Start today’s entry</Link>}
        />
      </main>
    );
  }

  return (
    <main className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Proof, not busywork</p>
          <h1>Diary</h1>
          <p>A chronological record of what moved and why it mattered.</p>
        </div>
      </header>
      <div className="timeline">
        {items.map(({ entry, project, topics }) => (
          <section className="timeline-entry" key={entry.id}>
            <div className="timeline-entry__meta">
              <time dateTime={entry.entryDate}>{entry.entryDate}</time>
              <span>{project.name}</span>
            </div>
            <div className="timeline-entry__topics">
              {entry.gitSummary ? (
                <p className="timeline-entry__git-summary">{entry.gitSummary}</p>
              ) : null}
              {topics.length > 0 ? (
                topics.map((topic) => (
                  <article className="day-topic-summary" key={topic.id}>
                    <h2>{topic.title || "Untitled topic"}</h2>
                    {topic.problem ? <p>{topic.problem}</p> : null}
                  </article>
                ))
              ) : (
                <p className="day-topic-summary--empty">No topics recorded yet.</p>
              )}
              <div className="timeline-entry__actions">
                <Link href={`/today?entry=${entry.id}`}>Edit day</Link>
                <Button
                  aria-label="Delete entry"
                  type="button"
                  variant="danger"
                  onClick={() => void removeEntry(entry.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test features/diary/diary-list.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add features/diary/diary-list.tsx features/diary/diary-list.test.tsx
git commit -m "feat: render diary days as topic-card summaries"
```

---

### Task 8: Project timeline — same topic-card rendering, scoped to one project

**Files:**
- Modify: `features/projects/project-timeline.tsx`
- Modify: `features/projects/project-timeline.test.tsx`

**Interfaces:**
- Consumes: same as Task 7, scoped by `projectId`.

- [ ] **Step 1: Write the failing tests**

Replace the entire contents of `features/projects/project-timeline.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project, topic } from "@/test/fixtures";

import { ProjectTimeline } from "./project-timeline";

test("shows only topics belonging to the selected project's entries", async () => {
  const repositories = {
    projects: { get: async () => project() },
    entries: { listByProject: async () => [entry()] },
    topics: { listByEntry: async () => [topic({ title: "Profile progress" })] },
  } as unknown as RepositoryBundle;
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectTimeline projectId="project-1" />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("heading", { name: "Profile & Groups" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Profile progress")).toBeInTheDocument();
  expect(screen.getByText("1 progress entry")).toBeInTheDocument();
});

test("renders a not-found state for an unknown project", async () => {
  const repositories = {
    projects: { get: async () => undefined },
    entries: { listByProject: async () => [] },
    topics: { listByEntry: async () => [] },
  } as unknown as RepositoryBundle;
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectTimeline projectId="missing" />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("This project could not be found.")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test features/projects/project-timeline.test.tsx`
Expected: FAIL — current component still imports `toProofOfProgress` (deleted in Task 1).

- [ ] **Step 3: Replace `features/projects/project-timeline.tsx`**

```tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import type { Entry, Project, Topic } from "@/domain/models";
import { useRepositories } from "@/lib/storage/repository-context";

interface ProjectEntry {
  entry: Entry;
  topics: Topic[];
}

export function ProjectTimeline({ projectId }: { projectId: string }) {
  const repositories = useRepositories();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [items, setItems] = useState<ProjectEntry[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      repositories.projects.get(projectId),
      repositories.entries.listByProject(projectId),
    ]).then(async ([project, entries]) => {
      const hydrated = await Promise.all(
        entries.map(async (entry) => ({
          entry,
          topics: await repositories.topics.listByEntry(entry.id),
        })),
      );
      if (active) {
        setProject(project ?? null);
        setItems(hydrated);
      }
    });
    return () => {
      active = false;
    };
  }, [projectId, repositories]);

  if (project === undefined) return <p role="status">Loading project…</p>;

  if (project === null) {
    return (
      <main className="page">
        <EmptyState
          title="This project could not be found."
          description="It may have been deleted from this browser."
          action={<Link className="button button--secondary" href="/projects">View projects</Link>}
        />
      </main>
    );
  }

  const countLabel = `${items.length} progress ${items.length === 1 ? "entry" : "entries"}`;

  return (
    <main className="page">
      <header className="project-hero">
        <span className="project-card__color" style={{ background: project.color }} />
        <p className="eyebrow">Project timeline</p>
        <h1>{project.name}</h1>
        <p>{project.description}</p>
        <p>{countLabel}{project.archivedAt ? " · Archived" : ""}</p>
      </header>
      {items.length === 0 ? (
        <EmptyState
          title="No proof here yet"
          description="Start today’s entry and choose this project."
          action={<Link className="button button--primary" href="/today">Start today’s entry</Link>}
        />
      ) : (
        <div className="timeline">
          {items.map(({ entry, topics }) => (
            <section className="timeline-entry" key={entry.id}>
              <div className="timeline-entry__meta">
                <time dateTime={entry.entryDate}>{entry.entryDate}</time>
              </div>
              <div className="timeline-entry__topics">
                {entry.gitSummary ? (
                  <p className="timeline-entry__git-summary">{entry.gitSummary}</p>
                ) : null}
                {topics.length > 0 ? (
                  topics.map((topic) => (
                    <article className="day-topic-summary" key={topic.id}>
                      <h2>{topic.title || "Untitled topic"}</h2>
                      {topic.problem ? <p>{topic.problem}</p> : null}
                    </article>
                  ))
                ) : (
                  <p className="day-topic-summary--empty">No topics recorded yet.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test features/projects/project-timeline.test.tsx`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add features/projects/project-timeline.tsx features/projects/project-timeline.test.tsx
git commit -m "feat: render project timeline as topic-card summaries"
```

---

### Task 9: Styles — remove ritual/proof-card CSS, add day-page/topic-card CSS

**Files:**
- Modify: `app/globals.css`

**Interfaces:** None — visual only.

- [ ] **Step 1: Remove the ritual, proof-card, and draft-card blocks**

In `app/globals.css`, delete everything from `.ritual-page {` through the end of the `@media (max-width: 560px) { ... }` block that follows `.completion-message`, and delete the `.draft-card` rules. Concretely, remove these blocks in full:

```css
.ritual-page { ... }
.ritual-topbar { ... }
.ritual-layout { ... }
.ritual-workspace { ... }
.ritual-workspace > h1 { ... }
.ritual-lede,
.ritual-preview > p,
.evidence-count { ... }
.screenshot-list { ... }
.screenshot-list li { ... }
.screenshot-list .button { ... }
.ritual-fields { ... }
.field-grid { ... }
.ritual-actions { ... }
.ritual-actions .button--primary { ... }
.ritual-preview { ... }
.proof-card { ... }
.proof-card__label,
.proof-card__section h3 { ... }
.proof-card h2 { ... }
.proof-card__narrative { ... }
.proof-card__evidence { ... }
.proof-card__evidence span { ... }
.proof-card__section { ... }
.proof-card__section p,
.proof-card__section h3 { ... }
.completion-errors { ... }
.completion-message { ... }
@media (max-width: 980px) {
  .ritual-layout { ... }
  .ritual-preview { ... }
}
@media (max-width: 560px) {
  .ritual-topbar { ... }
  .ritual-layout { ... }
  .field-grid { ... }
}
```

Keep `.screenshot-list`, `.screenshot-list li`, `.screenshot-list .button`, and the `.field-grid` rule bodies — re-add them below as standalone rules, since `ScreenshotInput` and any future two-column field layout still use those class names:

```css
.screenshot-list {
  display: grid;
  gap: 10px;
  list-style: none;
  padding: 0;
}

.screenshot-list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
}

.screenshot-list .button {
  padding: 9px 11px;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

@media (max-width: 560px) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}
```

Also delete the `.draft-card`, `.draft-card h2`, and `.draft-card a` rules — they are no longer used.

- [ ] **Step 2: Add day-page and topic-card styles**

Add these rules to `app/globals.css`, near the `.timeline-entry` rules:

```css
.day-page {
  min-height: 100vh;
  background: var(--canvas);
}

.day-page__topbar {
  min-height: 64px;
  padding: 0 5vw;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--muted-strong);
  font-size: 0.8rem;
}

.day-page__body {
  width: min(760px, calc(100% - 64px));
  margin: 0 auto;
  padding: 40px 0 80px;
  display: grid;
  gap: 24px;
}

.day-page__topics {
  display: grid;
  gap: 24px;
}

.topic-card {
  display: grid;
  gap: 18px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
}

.topic-card__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 12px;
}

.timeline-entry__topics {
  display: grid;
  gap: 12px;
}

.timeline-entry__git-summary {
  color: var(--muted-strong);
  font-size: 0.85rem;
  white-space: pre-wrap;
}

.day-topic-summary {
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
}

.day-topic-summary h2 {
  margin: 0 0 4px;
  font-weight: 600;
  font-size: 1rem;
  color: var(--ink);
}

.day-topic-summary p {
  margin: 0;
  color: var(--muted-strong);
}

.day-topic-summary--empty {
  color: var(--muted);
  font-size: 0.85rem;
}

@media (max-width: 560px) {
  .day-page__topbar {
    align-items: flex-start;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
  }

  .day-page__body {
    padding-inline: 18px;
    width: 100%;
  }

  .topic-card__header {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 3: Run the full test suite and start the dev server to visually confirm no broken layout**

Run: `pnpm test`
Expected: PASS (styles do not affect Vitest/Testing Library assertions, but this confirms nothing else regressed while editing the shared file)

Run: `pnpm dev` (in the background), then visit `http://localhost:3000/today` after creating a project, add two topics, and confirm the page renders without visual breakage. Stop the dev server afterward.

- [ ] **Step 4: Commit**

```bash
git add app/globals.css
git commit -m "style: replace ritual/proof-card styles with day-page/topic-card styles"
```

---

### Task 10: End-to-end and visual-smoke tests

**Files:**
- Modify: `e2e/critical-flow.spec.ts`
- Modify: `e2e/visual-smoke.spec.ts`

**Interfaces:** None — browser-level assertions only.

- [ ] **Step 1: Replace `e2e/critical-flow.spec.ts`**

```ts
import { expect, test } from "@playwright/test";

test("creates a durable diary day from several topics", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Profile & Groups");
  await page
    .getByLabel("Description")
    .fill("Identity and group management work.");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("link", { name: "Today", exact: true }).click();
  await page.getByLabel("Project").selectOption({ label: "Profile & Groups" });
  await page.getByLabel("Git summary").fill("feat: improve profile and groups");

  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByLabel("Topic 1 title").fill("Group sidebar cleanup");
  await page
    .getByLabel("What problem was I solving?")
    .fill("The group sidebar had turned into a management surface.");
  await page.getByLabel("Screenshots").setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByLabel("Caption for screenshot 1")).toBeVisible();

  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByLabel("Topic 2 title").fill("4K scaling");

  await page.reload();
  await expect(page.getByLabel("Topic 1 title")).toHaveValue("Group sidebar cleanup");
  await expect(page.getByLabel("Topic 2 title")).toHaveValue("4K scaling");

  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(page.getByText("Group sidebar cleanup")).toBeVisible();
  await expect(page.getByText("4K scaling")).toBeVisible();
  await expect(
    page.getByText("The group sidebar had turned into a management surface."),
  ).toBeVisible();
});
```

- [ ] **Step 2: Update `e2e/visual-smoke.spec.ts`**

In `e2e/visual-smoke.spec.ts`, replace the heading assertion inside the small-screen test:

```ts
  await expect(
    page.getByRole("heading", {
      name: "Create a project before starting today’s entry",
    }),
  ).toBeVisible();
```

- [ ] **Step 3: Run the Playwright suite**

Run: `pnpm exec playwright install chromium` (if not already installed), then `pnpm test:e2e`
Expected: PASS (both specs)

- [ ] **Step 4: Commit**

```bash
git add e2e/critical-flow.spec.ts e2e/visual-smoke.spec.ts
git commit -m "test: cover the topic-card day flow in Playwright"
```

---

### Task 11: README

**Files:**
- Modify: `README.md`

**Interfaces:** None — documentation only.

- [ ] **Step 1: Update the "What works" and "Architecture" sections**

In `README.md`, replace the `## What works` list:

```markdown
## What works

- Named projects with archive and explicit cascading deletion
- A single, always-editable day page — no ritual stages, no draft/completed status
- An open-ended list of topic cards per day, each with its own title, problem, went-wrong, learned, and next-step fields
- Screenshot validation, compression, captioning, ordering, and removal, scoped per topic
- Debounced local autosave with clear save and failure states
- Cross-project diary history and project-specific timelines, rendered as topic-card summaries
- Responsive navigation and keyboard-operable form controls
```

Replace the `## Architecture` code block's `features/` line and the paragraph below the block:

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: describe the topic-card day model"
```

---

### Task 12: Full verification

**Files:** None — verification only.

- [ ] **Step 1: Lint**

Run: `pnpm lint`
Expected: No errors.

- [ ] **Step 2: Typecheck**

Run: `pnpm typecheck`
Expected: No errors.

- [ ] **Step 3: Unit and component tests**

Run: `pnpm test`
Expected: All tests pass.

- [ ] **Step 4: Browser tests**

Run: `pnpm test:e2e`
Expected: All tests pass.

- [ ] **Step 5: Build**

Run: `pnpm build`
Expected: Production build succeeds.

- [ ] **Step 6: Final commit if any verification step required fixes**

```bash
git add -A
git commit -m "chore: fix verification failures from topic-card rollout"
```

If no fixes were needed, skip this step — the work is already committed task-by-task.
