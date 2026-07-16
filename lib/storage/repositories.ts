import type { DiaryScreenshot, Entry, Project } from "@/domain/models";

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
  close(): void;
}
