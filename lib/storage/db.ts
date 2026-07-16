import Dexie, { type EntityTable } from "dexie";

import type { DiaryScreenshot, Entry, Project } from "@/domain/models";

export class DiaryDatabase extends Dexie {
  projects!: EntityTable<Project, "id">;
  entries!: EntityTable<Entry, "id">;
  screenshots!: EntityTable<DiaryScreenshot, "id">;

  constructor(name = "designer-diary") {
    super(name);

    this.version(1).stores({
      projects: "id, name, archivedAt, updatedAt",
      entries: "id, projectId, entryDate, status, updatedAt",
      screenshots: "id, entryId, sortOrder, createdAt",
    });
  }
}
