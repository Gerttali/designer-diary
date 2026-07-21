import type { DiaryScreenshot, Entry } from "@/domain/models";

import type {
  ApplyImportRequest,
  ImportAnalysis,
  ImportResult,
} from "./bundle-types";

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
