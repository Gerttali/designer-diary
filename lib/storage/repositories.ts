import type { DiaryScreenshot, Entry } from "@/domain/models";

export interface EntryRepository {
  save(entry: Entry): Promise<void>;
  get(id: string): Promise<Entry | undefined>;
  listAll(): Promise<Entry[]>;
  remove(id: string): Promise<void>;
}

export interface ScreenshotRepository {
  save(screenshot: DiaryScreenshot): Promise<void>;
  listByEntry(entryId: string): Promise<DiaryScreenshot[]>;
  remove(id: string): Promise<void>;
}

export interface RepositoryBundle {
  entries: EntryRepository;
  screenshots: ScreenshotRepository;
  healthcheck(): Promise<void>;
  close(): void;
}
