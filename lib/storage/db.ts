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
