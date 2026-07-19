import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { normalizeEntry } from "@/domain/entry-rules";
import type { DiaryScreenshot, Entry } from "@/domain/models";

export type ScreenshotMeta = Omit<DiaryScreenshot, "blob">;

const ENTRY_SCHEMA_VERSION = 2;

type StoredEntry = Entry & { schemaVersion?: number };

function fromStored(raw: StoredEntry): Entry {
  const legacy = raw.schemaVersion !== ENTRY_SCHEMA_VERSION;
  return normalizeEntry(raw, { legacy });
}

function toStored(entry: Entry): StoredEntry {
  return { ...normalizeEntry(entry), schemaVersion: ENTRY_SCHEMA_VERSION };
}

function createWriteQueue() {
  let chain: Promise<void> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

const writeQueues = new Map<string, ReturnType<typeof createWriteQueue>>();

function getWriteQueue(key: string) {
  let queue = writeQueues.get(key);
  if (!queue) {
    queue = createWriteQueue();
    writeQueues.set(key, queue);
  }
  return queue;
}

function newestEntryFirst(a: Entry, b: Entry) {
  return (
    b.entryDate.localeCompare(a.entryDate) ||
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export function resolveDataRoot(root = process.cwd()) {
  return path.join(root, "data");
}

async function ensureDir(dir: string) {
  await mkdir(dir, { recursive: true });
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeJsonAtomic(filePath: string, value: unknown) {
  await ensureDir(path.dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tempPath, filePath);
}

export function createFsStore(dataRoot = resolveDataRoot()) {
  const entriesPath = path.join(dataRoot, "entries.json");
  const screenshotsPath = path.join(dataRoot, "screenshots.json");
  const filesDir = path.join(dataRoot, "files");
  const enqueueEntriesWrite = getWriteQueue(`${dataRoot}::entries`);
  const enqueueScreenshotsWrite = getWriteQueue(`${dataRoot}::screenshots`);

  async function listStoredEntries(): Promise<StoredEntry[]> {
    return readJsonFile<StoredEntry[]>(entriesPath, []);
  }

  async function listEntries(): Promise<Entry[]> {
    const entries = (await listStoredEntries()).map(fromStored);
    return [...entries].sort(newestEntryFirst);
  }

  async function getEntry(id: string): Promise<Entry | undefined> {
    return (await listEntries()).find((entry) => entry.id === id);
  }

  async function saveEntry(entry: Entry): Promise<void> {
    await enqueueEntriesWrite(async () => {
      const entries = await listStoredEntries();
      const stored = toStored(entry);
      const index = entries.findIndex((item) => item.id === entry.id);
      if (index >= 0) entries[index] = stored;
      else entries.push(stored);
      await writeJsonAtomic(entriesPath, entries);
    });
  }

  async function listScreenshotMeta(): Promise<ScreenshotMeta[]> {
    return readJsonFile<ScreenshotMeta[]>(screenshotsPath, []);
  }

  async function listScreenshotMetaByEntry(entryId: string): Promise<ScreenshotMeta[]> {
    const records = await listScreenshotMeta();
    return records
      .filter((item) => item.entryId === entryId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async function saveScreenshot(screenshot: DiaryScreenshot): Promise<void> {
    await enqueueScreenshotsWrite(async () => {
      await ensureDir(filesDir);
      const buffer = Buffer.from(await screenshot.blob.arrayBuffer());
      await writeFile(path.join(filesDir, screenshot.id), buffer);

      const meta: ScreenshotMeta = {
        id: screenshot.id,
        entryId: screenshot.entryId,
        mimeType: screenshot.mimeType,
        caption: screenshot.caption,
        sortOrder: screenshot.sortOrder,
        createdAt: screenshot.createdAt,
      };
      const records = await listScreenshotMeta();
      const index = records.findIndex((item) => item.id === meta.id);
      if (index >= 0) records[index] = meta;
      else records.push(meta);
      await writeJsonAtomic(screenshotsPath, records);
    });
  }

  async function readScreenshotBlob(id: string, mimeType: string): Promise<Blob | undefined> {
    try {
      const buffer = await readFile(path.join(filesDir, id));
      return new Blob([buffer], { type: mimeType });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async function readScreenshotFile(
    id: string,
  ): Promise<{ buffer: Buffer; mimeType: string } | undefined> {
    const meta = (await listScreenshotMeta()).find((item) => item.id === id);
    if (!meta) return undefined;
    try {
      const buffer = await readFile(path.join(filesDir, id));
      return { buffer, mimeType: meta.mimeType };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async function removeScreenshot(id: string): Promise<void> {
    await enqueueScreenshotsWrite(async () => {
      const records = await listScreenshotMeta();
      await writeJsonAtomic(
        screenshotsPath,
        records.filter((item) => item.id !== id),
      );
      await rm(path.join(filesDir, id), { force: true });
    });
  }

  async function removeEntry(id: string): Promise<void> {
    await enqueueEntriesWrite(async () => {
      const entries = await listStoredEntries();
      await writeJsonAtomic(
        entriesPath,
        entries.filter((item) => item.id !== id),
      );
    });

    await enqueueScreenshotsWrite(async () => {
      const records = await listScreenshotMeta();
      const remaining: ScreenshotMeta[] = [];
      for (const record of records) {
        if (record.entryId === id) {
          await rm(path.join(filesDir, record.id), { force: true });
        } else {
          remaining.push(record);
        }
      }
      await writeJsonAtomic(screenshotsPath, remaining);
    });
  }

  async function healthcheck(): Promise<void> {
    await ensureDir(dataRoot);
    await ensureDir(filesDir);
    await listEntries();
    await listScreenshotMeta();
  }

  return {
    dataRoot,
    listEntries,
    getEntry,
    saveEntry,
    removeEntry,
    listScreenshotMeta,
    listScreenshotMetaByEntry,
    saveScreenshot,
    readScreenshotBlob,
    readScreenshotFile,
    removeScreenshot,
    healthcheck,
  };
}

export type FsStore = ReturnType<typeof createFsStore>;
