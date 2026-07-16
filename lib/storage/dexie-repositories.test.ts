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
