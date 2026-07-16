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
