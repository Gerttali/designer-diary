import {
  cp,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import { normalizeEntry } from "@/domain/entry-rules";
import type { DiaryScreenshot, Entry } from "@/domain/models";

import { withDiaryWriteLock } from "./diary-lock";
import {
  parseEntryMarkdown,
  screenshotAssetPath,
  serializeEntryMarkdown,
  validateStorageId,
  type MarkdownEntryDocument,
  type MarkdownScreenshotMeta,
} from "./markdown-entry";

export type ScreenshotMeta = MarkdownScreenshotMeta;

const LEGACY_ENTRY_SCHEMA_VERSION = 2;

type StoredEntry = Entry & { schemaVersion?: number };

function fromStored(raw: StoredEntry): Entry {
  const legacy = raw.schemaVersion !== LEGACY_ENTRY_SCHEMA_VERSION;
  return normalizeEntry(raw, { legacy });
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

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await readFile(filePath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    if ((error as NodeJS.ErrnoException).code === "EISDIR") return true;
    throw error;
  }
}

async function directoryExists(dirPath: string): Promise<boolean> {
  try {
    await readdir(dirPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeTextAtomic(filePath: string, value: string) {
  await ensureDir(path.dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  await writeFile(tempPath, value, "utf8");
  await rename(tempPath, filePath);
}

function temporaryName(id: string, suffix: "tmp" | "bak") {
  return `.${id}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.${suffix}`;
}

export function createFsStore(dataRoot = resolveDataRoot()) {
  const entriesDir = path.join(dataRoot, "entries");
  const legacyEntriesPath = path.join(dataRoot, "entries.json");
  const legacyScreenshotsPath = path.join(dataRoot, "screenshots.json");
  const legacyFilesDir = path.join(dataRoot, "files");
  let readyPromise: Promise<void> | undefined;

  function entryDirectory(id: string) {
    validateStorageId(id);
    return path.join(entriesDir, id);
  }

  function entryMarkdownPath(id: string) {
    return path.join(entryDirectory(id), "entry.md");
  }

  async function readEntryDocumentRaw(
    id: string,
  ): Promise<MarkdownEntryDocument | undefined> {
    try {
      return parseEntryMarkdown(await readFile(entryMarkdownPath(id), "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async function listEntryIdsRaw(): Promise<string[]> {
    const items = await readdir(entriesDir, { withFileTypes: true });
    return items
      .filter((item) => item.isDirectory() && !item.name.startsWith("."))
      .map((item) => {
        validateStorageId(item.name);
        return item.name;
      })
      .sort();
  }

  async function listEntryDocumentsRaw(): Promise<MarkdownEntryDocument[]> {
    return Promise.all(
      (await listEntryIdsRaw()).map(async (id) => {
        const document = await readEntryDocumentRaw(id);
        if (!document) throw new Error(`Entry ${id} is missing entry.md.`);
        if (document.entry.id !== id) {
          throw new Error(`Entry directory ${id} does not match its Markdown id.`);
        }
        return document;
      }),
    );
  }

  async function writeEntrySnapshotAtomic(
    document: MarkdownEntryDocument,
    changedAssets: ReadonlyMap<string, Uint8Array> = new Map(),
  ): Promise<void> {
    const id = document.entry.id;
    const liveDir = entryDirectory(id);
    const tempDir = path.join(entriesDir, temporaryName(id, "tmp"));
    const backupDir = path.join(entriesDir, temporaryName(id, "bak"));
    const tempAssets = path.join(tempDir, "assets");
    let movedOriginal = false;
    let installed = false;

    await ensureDir(tempAssets);
    try {
      const liveAssets = path.join(liveDir, "assets");
      if (await directoryExists(liveAssets)) {
        await cp(liveAssets, tempAssets, { recursive: true, force: true });
      }

      for (const screenshot of document.screenshots) {
        const bytes = changedAssets.get(screenshot.id);
        if (bytes) {
          await writeFile(
            path.join(tempDir, screenshotAssetPath(screenshot)),
            bytes,
          );
        }
      }

      const expectedAssets = new Set(
        document.screenshots.map((item) => path.basename(screenshotAssetPath(item))),
      );
      for (const asset of await readdir(tempAssets, { withFileTypes: true })) {
        if (!asset.isFile() || !expectedAssets.has(asset.name)) {
          await rm(path.join(tempAssets, asset.name), { recursive: true, force: true });
        }
      }
      for (const expected of expectedAssets) {
        if (!(await pathExists(path.join(tempAssets, expected)))) {
          throw new Error(`Screenshot asset is missing: ${expected}.`);
        }
      }

      const markdown = serializeEntryMarkdown(document);
      await writeTextAtomic(path.join(tempDir, "entry.md"), markdown);
      const verified = parseEntryMarkdown(
        await readFile(path.join(tempDir, "entry.md"), "utf8"),
      );
      if (verified.entry.id !== id) throw new Error("Entry verification failed.");

      if (await directoryExists(liveDir)) {
        await rename(liveDir, backupDir);
        movedOriginal = true;
      }
      await rename(tempDir, liveDir);
      installed = true;
      if (movedOriginal) await rm(backupDir, { recursive: true, force: true });
    } catch (error) {
      if (installed) await rm(liveDir, { recursive: true, force: true });
      if (movedOriginal && (await directoryExists(backupDir))) {
        await rename(backupDir, liveDir);
      }
      throw error;
    } finally {
      await rm(tempDir, { recursive: true, force: true });
      if (!movedOriginal || installed) {
        await rm(backupDir, { recursive: true, force: true });
      }
    }
  }

  async function migrateLegacyData(): Promise<void> {
    const storedEntries = await readJsonFile<StoredEntry[]>(legacyEntriesPath, []);
    if (storedEntries.length === 0) return;
    const screenshotRecords = await readJsonFile<ScreenshotMeta[]>(
      legacyScreenshotsPath,
      [],
    );

    for (const raw of storedEntries) {
      const entry = fromStored(raw);
      validateStorageId(entry.id);
      if (await directoryExists(entryDirectory(entry.id))) continue;

      const screenshots = screenshotRecords
        .filter((item) => item.entryId === entry.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const assets = new Map<string, Uint8Array>();
      for (const screenshot of screenshots) {
        assets.set(screenshot.id, await readFile(path.join(legacyFilesDir, screenshot.id)));
      }
      const document: MarkdownEntryDocument = {
        entry,
        screenshots,
        unknownFrontMatter: {},
      };
      await writeEntrySnapshotAtomic(document, assets);

      const verified = await readEntryDocumentRaw(entry.id);
      if (!verified || JSON.stringify(verified.entry) !== JSON.stringify(entry)) {
        await rm(entryDirectory(entry.id), { recursive: true, force: true });
        throw new Error(`Legacy entry migration verification failed: ${entry.id}.`);
      }
    }
  }

  async function ensureReady(): Promise<void> {
    if (!readyPromise) {
      readyPromise = (async () => {
        await ensureDir(dataRoot);
        await ensureDir(entriesDir);
        await withDiaryWriteLock(dataRoot, migrateLegacyData);
      })();
    }
    try {
      await readyPromise;
    } catch (error) {
      readyPromise = undefined;
      throw error;
    }
  }

  async function listEntries(): Promise<Entry[]> {
    await ensureReady();
    return (await listEntryDocumentsRaw())
      .map((document) => document.entry)
      .sort(newestEntryFirst);
  }

  async function listEntryDocuments(): Promise<MarkdownEntryDocument[]> {
    await ensureReady();
    return listEntryDocumentsRaw();
  }

  async function readEntryAsset(
    entryId: string,
    screenshotId: string,
  ): Promise<Buffer> {
    await ensureReady();
    const document = await readEntryDocumentRaw(entryId);
    const screenshot = document?.screenshots.find(
      (item) => item.id === screenshotId,
    );
    if (!screenshot) throw new Error(`Screenshot not found: ${screenshotId}.`);
    return readFile(
      path.join(entryDirectory(entryId), screenshotAssetPath(screenshot)),
    );
  }

  async function getEntry(id: string): Promise<Entry | undefined> {
    await ensureReady();
    return (await readEntryDocumentRaw(id))?.entry;
  }

  async function saveEntry(entry: Entry): Promise<void> {
    await ensureReady();
    await withDiaryWriteLock(dataRoot, async () => {
      const current = await readEntryDocumentRaw(entry.id);
      await writeEntrySnapshotAtomic({
        entry: normalizeEntry(entry),
        screenshots: current?.screenshots ?? [],
        unknownFrontMatter: current?.unknownFrontMatter ?? {},
      });
    });
  }

  async function listScreenshotMeta(): Promise<ScreenshotMeta[]> {
    await ensureReady();
    return (await listEntryDocumentsRaw()).flatMap(
      (document) => document.screenshots,
    );
  }

  async function listScreenshotMetaByEntry(
    entryId: string,
  ): Promise<ScreenshotMeta[]> {
    await ensureReady();
    const document = await readEntryDocumentRaw(entryId);
    return [...(document?.screenshots ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
  }

  async function saveScreenshot(screenshot: DiaryScreenshot): Promise<void> {
    await ensureReady();
    await withDiaryWriteLock(dataRoot, async () => {
      const document = await readEntryDocumentRaw(screenshot.entryId);
      if (!document) throw new Error(`Entry not found: ${screenshot.entryId}.`);
      const meta: ScreenshotMeta = {
        id: screenshot.id,
        entryId: screenshot.entryId,
        mimeType: screenshot.mimeType,
        caption: screenshot.caption,
        sortOrder: screenshot.sortOrder,
        createdAt: screenshot.createdAt,
      };
      const index = document.screenshots.findIndex((item) => item.id === meta.id);
      if (index >= 0) document.screenshots[index] = meta;
      else document.screenshots.push(meta);
      const bytes = new Uint8Array(await screenshot.blob.arrayBuffer());
      await writeEntrySnapshotAtomic(document, new Map([[meta.id, bytes]]));
    });
  }

  async function findScreenshot(
    id: string,
  ): Promise<{ document: MarkdownEntryDocument; meta: ScreenshotMeta } | undefined> {
    for (const document of await listEntryDocumentsRaw()) {
      const meta = document.screenshots.find((item) => item.id === id);
      if (meta) return { document, meta };
    }
    return undefined;
  }

  async function readScreenshotBlob(
    id: string,
    mimeType: string,
  ): Promise<Blob | undefined> {
    await ensureReady();
    const found = await findScreenshot(id);
    if (!found) return undefined;
    try {
      const buffer = await readFile(
        path.join(entryDirectory(found.meta.entryId), screenshotAssetPath(found.meta)),
      );
      return new Blob([buffer], { type: mimeType });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async function readScreenshotFile(
    id: string,
  ): Promise<{ buffer: Buffer; mimeType: string } | undefined> {
    await ensureReady();
    const found = await findScreenshot(id);
    if (!found) return undefined;
    try {
      return {
        buffer: await readFile(
          path.join(entryDirectory(found.meta.entryId), screenshotAssetPath(found.meta)),
        ),
        mimeType: found.meta.mimeType,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async function removeScreenshot(id: string): Promise<void> {
    await ensureReady();
    await withDiaryWriteLock(dataRoot, async () => {
      const found = await findScreenshot(id);
      if (!found) return;
      found.document.screenshots = found.document.screenshots.filter(
        (item) => item.id !== id,
      );
      await writeEntrySnapshotAtomic(found.document);
    });
  }

  async function removeEntry(id: string): Promise<void> {
    await ensureReady();
    await withDiaryWriteLock(dataRoot, async () => {
      await rm(entryDirectory(id), { recursive: true, force: true });
    });
  }

  async function healthcheck(): Promise<void> {
    await ensureReady();
    await listEntryDocumentsRaw();
  }

  return {
    dataRoot,
    entriesDir,
    entryDirectory,
    ensureReady,
    listEntries,
    listEntryDocuments,
    readEntryAsset,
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
