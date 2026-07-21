import { randomUUID } from "node:crypto";
import {
  cp,
  mkdir,
  readFile,
  readdir,
  rename as renameFs,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
  type UnzipOptions,
} from "fflate";

import packageJson from "../../package.json";
import { withDiaryWriteLock } from "./diary-lock";
import type { FsStore } from "./fs-store";
import {
  parseEntryMarkdown,
  screenshotAssetPath,
  serializeEntryMarkdown,
  validateStorageId,
  type MarkdownEntryDocument,
} from "./markdown-entry";
import {
  BundleError,
  type ApplyImportRequest,
  type ImportAnalysis,
  type ImportConflict,
  type ImportResult,
} from "./bundle-types";

const BUNDLE_FORMAT_VERSION = 1;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_FILE_COUNT = 2_000;
const MAX_FILE_EXPANDED_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_EXPANDED_BYTES = 250 * 1024 * 1024;

type UnzippedFiles = Record<string, Uint8Array>;

interface BundleManifest {
  formatVersion: number;
  exportedAt: string;
  appVersion: string;
  entryCount: number;
}

interface StoredImportPlan {
  planToken: string;
  entryIds: string[];
  newEntryIds: string[];
  conflicts: ImportConflict[];
  screenshotCount: number;
  consumed: boolean;
}

export interface BundleServiceOptions {
  now?: () => Date;
  createToken?: () => string;
  createId?: () => string;
  unzip?: (bytes: Uint8Array, options?: UnzipOptions) => UnzippedFiles;
  rename?: typeof renameFs;
}

export interface DiaryBundleService {
  exportBundle(): Promise<Uint8Array>;
  analyzeImport(bytes: Uint8Array): Promise<ImportAnalysis>;
  applyImport(request: ApplyImportRequest): Promise<ImportResult>;
}

interface CentralEntry {
  name: string;
  compressedSize: number;
  expandedSize: number;
}

interface PreparedOperation {
  sourceEntryId: string;
  finalEntryId: string;
  preparedPath: string;
  resolution: "new" | "replace" | "copy";
}

interface AppliedOperation extends PreparedOperation {
  livePath: string;
  backupPath: string;
  hadOriginal: boolean;
  installed: boolean;
}

function invalid(message: string): BundleError {
  return new BundleError("invalid_bundle", message);
}

function readU16(view: DataView, offset: number): number {
  if (offset < 0 || offset + 2 > view.byteLength) throw invalid("Truncated ZIP archive.");
  return view.getUint16(offset, true);
}

function readU32(view: DataView, offset: number): number {
  if (offset < 0 || offset + 4 > view.byteLength) throw invalid("Truncated ZIP archive.");
  return view.getUint32(offset, true);
}

function safeZipPath(name: string): void {
  if (
    !name ||
    name.includes("\0") ||
    name.includes("\\") ||
    name.startsWith("/") ||
    /^[A-Za-z]:/.test(name) ||
    name.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new BundleError("unsafe_archive", `Unsafe ZIP path: ${name || "(empty)"}.`);
  }
}

/**
 * fflate 0.8.3 calls unzipSync's filter before allocating each entry's output,
 * but it does not expose a whole-archive preflight. Parse the central directory
 * first so aggregate declared expansion is bounded before any decompression.
 * Source: https://github.com/101arrowz/fflate/blob/v0.8.3/src/index.ts#L3823-L3855
 */
function preflightZip(bytes: Uint8Array): Map<string, CentralEntry> {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw invalid("Bundle exceeds the upload size limit.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = bytes.byteLength - 22;
  const earliest = Math.max(0, bytes.byteLength - 65_558);
  while (eocd >= earliest && readU32(view, eocd) !== 0x06054b50) eocd -= 1;
  if (eocd < earliest) throw invalid("ZIP end record was not found.");

  const entryCount = readU16(view, eocd + 10);
  const centralSize = readU32(view, eocd + 12);
  const centralOffset = readU32(view, eocd + 16);
  if (entryCount === 0xffff || centralOffset === 0xffffffff) {
    throw invalid("ZIP64 bundles are not supported.");
  }
  if (entryCount > MAX_FILE_COUNT) throw invalid("Bundle exceeds the file count limit.");
  if (centralOffset + centralSize > eocd) throw invalid("Invalid ZIP central directory.");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const entries = new Map<string, CentralEntry>();
  let offset = centralOffset;
  let expandedTotal = 0;

  for (let index = 0; index < entryCount; index += 1) {
    if (readU32(view, offset) !== 0x02014b50) {
      throw invalid("Invalid ZIP central directory entry.");
    }
    const flags = readU16(view, offset + 8);
    const compression = readU16(view, offset + 10);
    const compressedSize = readU32(view, offset + 20);
    const expandedSize = readU32(view, offset + 24);
    const nameLength = readU16(view, offset + 28);
    const extraLength = readU16(view, offset + 30);
    const commentLength = readU16(view, offset + 32);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > eocd) throw invalid("Truncated ZIP central directory entry.");
    if (flags & 1) throw new BundleError("unsafe_archive", "Encrypted ZIP entries are not supported.");
    if (compression !== 0 && compression !== 8) {
      throw invalid(`Unsupported ZIP compression method: ${compression}.`);
    }
    if (expandedSize > MAX_FILE_EXPANDED_BYTES) {
      throw invalid("A file exceeds the expanded size limit.");
    }
    expandedTotal += expandedSize;
    if (expandedTotal > MAX_TOTAL_EXPANDED_BYTES) {
      throw invalid("Bundle exceeds the total expanded size limit.");
    }

    let name: string;
    try {
      name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    } catch {
      throw invalid("ZIP paths must use valid UTF-8.");
    }
    safeZipPath(name);
    if (entries.has(name)) throw new BundleError("unsafe_archive", `Duplicate ZIP path: ${name}.`);
    entries.set(name, { name, compressedSize, expandedSize });
    offset = end;
  }

  if (offset !== centralOffset + centralSize) {
    throw invalid("ZIP central directory size does not match its entries.");
  }
  return entries;
}

function unzipValidated(
  bytes: Uint8Array,
  unzip: NonNullable<BundleServiceOptions["unzip"]>,
): UnzippedFiles {
  const entries = preflightZip(bytes);
  const files = unzip(bytes, {
    filter(file) {
      const expected = entries.get(file.name);
      return Boolean(
        expected &&
          expected.compressedSize === file.size &&
          expected.expandedSize === file.originalSize,
      );
    },
  });
  if (Object.keys(files).length !== entries.size) {
    throw invalid("ZIP entries did not match the validated directory.");
  }
  for (const [name, entry] of entries) {
    if (!files[name] || files[name]!.byteLength !== entry.expandedSize) {
      throw invalid(`ZIP entry size did not match: ${name}.`);
    }
  }
  return files;
}

function parseManifest(files: UnzippedFiles): BundleManifest {
  const bytes = files["manifest.json"];
  if (!bytes) throw invalid("Bundle manifest.json is missing.");
  let value: unknown;
  try {
    value = JSON.parse(strFromU8(bytes));
  } catch {
    throw invalid("Bundle manifest.json is malformed.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid("Bundle manifest.json must be an object.");
  }
  const manifest = value as Partial<BundleManifest>;
  if (manifest.formatVersion !== BUNDLE_FORMAT_VERSION) {
    throw new BundleError(
      "unsupported_version",
      `Unsupported bundle format version: ${String(manifest.formatVersion)}.`,
    );
  }
  if (
    typeof manifest.exportedAt !== "string" ||
    Number.isNaN(Date.parse(manifest.exportedAt)) ||
    typeof manifest.appVersion !== "string" ||
    !Number.isSafeInteger(manifest.entryCount) ||
    (manifest.entryCount as number) < 0
  ) {
    throw invalid("Bundle manifest metadata is invalid.");
  }
  return manifest as BundleManifest;
}

function parseBundleEntries(
  files: UnzippedFiles,
  manifest: BundleManifest,
): { documents: MarkdownEntryDocument[]; screenshotCount: number } {
  const documents: MarkdownEntryDocument[] = [];
  const allowedPaths = new Set(["manifest.json"]);

  for (const [filePath, bytes] of Object.entries(files)) {
    const match = /^entries\/([^/]+)\/entry\.md$/.exec(filePath);
    if (!match) continue;
    const directoryId = match[1]!;
    validateStorageId(directoryId);
    const document = parseEntryMarkdown(strFromU8(bytes));
    if (document.entry.id !== directoryId) {
      throw invalid(`Entry directory does not match Markdown id: ${directoryId}.`);
    }
    if (documents.some((item) => item.entry.id === directoryId)) {
      throw invalid(`Duplicate entry id: ${directoryId}.`);
    }
    documents.push(document);
    allowedPaths.add(filePath);
    for (const screenshot of document.screenshots) {
      const assetPath = `entries/${directoryId}/${screenshotAssetPath(screenshot)}`;
      if (!files[assetPath]) {
        throw invalid(`Missing screenshot asset: ${assetPath}.`);
      }
      allowedPaths.add(assetPath);
    }
  }

  if (documents.length !== manifest.entryCount) {
    throw invalid("Bundle entry count does not match its manifest.");
  }
  for (const filePath of Object.keys(files)) {
    if (!allowedPaths.has(filePath)) throw invalid(`Unexpected bundle file: ${filePath}.`);
  }

  documents.sort((a, b) => a.entry.id.localeCompare(b.entry.id));
  return {
    documents,
    screenshotCount: documents.reduce(
      (count, document) => count + document.screenshots.length,
      0,
    ),
  };
}

async function directoryExists(directory: string): Promise<boolean> {
  try {
    await readdir(directory);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function readStoredPlan(planDir: string): Promise<StoredImportPlan> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path.join(planDir, "plan.json"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw invalid("Import plan was not found.");
    }
    throw error;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid("Import plan is malformed.");
  }
  return value as StoredImportPlan;
}

async function writeStoredPlan(
  planDir: string,
  plan: StoredImportPlan,
): Promise<void> {
  await writeFile(
    path.join(planDir, "plan.json"),
    `${JSON.stringify(plan, null, 2)}\n`,
    "utf8",
  );
}

export function createDiaryBundleService(
  store: FsStore,
  options: BundleServiceOptions = {},
): DiaryBundleService {
  const now = options.now ?? (() => new Date());
  const createToken = options.createToken ?? randomUUID;
  const createId = options.createId ?? randomUUID;
  const unzip = options.unzip ?? unzipSync;
  const rename = options.rename ?? renameFs;

  async function exportBundle(): Promise<Uint8Array> {
    await store.ensureReady();
    return withDiaryWriteLock(store.dataRoot, async () => {
      const documents = await store.listEntryDocuments();
      const files: UnzippedFiles = {};
      const manifest: BundleManifest = {
        formatVersion: BUNDLE_FORMAT_VERSION,
        exportedAt: now().toISOString(),
        appVersion: packageJson.version,
        entryCount: documents.length,
      };
      files["manifest.json"] = strToU8(`${JSON.stringify(manifest, null, 2)}\n`);

      for (const document of documents.sort((a, b) => a.entry.id.localeCompare(b.entry.id))) {
        const base = `entries/${document.entry.id}`;
        files[`${base}/entry.md`] = strToU8(serializeEntryMarkdown(document));
        for (const screenshot of document.screenshots) {
          files[`${base}/${screenshotAssetPath(screenshot)}`] = new Uint8Array(
            await store.readEntryAsset(document.entry.id, screenshot.id),
          );
        }
      }
      return zipSync(files, {
        level: 6,
        mtime: new Date("1980-01-01T00:00:00.000Z"),
      });
    });
  }

  async function analyzeImport(bytes: Uint8Array): Promise<ImportAnalysis> {
    await store.ensureReady();
    const files = unzipValidated(bytes, unzip);
    const manifest = parseManifest(files);
    const { documents, screenshotCount } = parseBundleEntries(files, manifest);
    const conflicts: ImportConflict[] = [];
    const newEntryIds: string[] = [];
    for (const document of documents) {
      if (await store.getEntry(document.entry.id)) {
        conflicts.push({
          entryId: document.entry.id,
          entryDate: document.entry.entryDate,
        });
      } else {
        newEntryIds.push(document.entry.id);
      }
    }

    const planToken = createToken();
    validateStorageId(planToken);
    const planDir = path.join(store.dataRoot, ".imports", planToken);
    await rm(planDir, { recursive: true, force: true });
    try {
      for (const [filePath, fileBytes] of Object.entries(files)) {
        const destination = path.join(planDir, filePath);
        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, fileBytes);
      }
      const plan: StoredImportPlan = {
        planToken,
        entryIds: documents.map((document) => document.entry.id),
        newEntryIds,
        conflicts,
        screenshotCount,
        consumed: false,
      };
      await writeFile(
        path.join(planDir, "plan.json"),
        `${JSON.stringify(plan, null, 2)}\n`,
        "utf8",
      );
    } catch (error) {
      await rm(planDir, { recursive: true, force: true });
      throw error;
    }

    return {
      planToken,
      newEntryCount: newEntryIds.length,
      screenshotCount,
      conflicts,
    };
  }

  async function applyImport(request: ApplyImportRequest): Promise<ImportResult> {
    // API analysis and apply are separate requests, so this store may be fresh.
    // Complete migration/readiness before taking the transaction lock below.
    await store.ensureReady();
    validateStorageId(request.planToken);
    const planDir = path.join(store.dataRoot, ".imports", request.planToken);
    const plan = await readStoredPlan(planDir);
    if (plan.planToken !== request.planToken) throw invalid("Import plan token does not match.");
    if (plan.consumed) throw invalid("This import plan has already been used.");

    const conflictIds = new Set(plan.conflicts.map((item) => item.entryId));
    for (const conflict of plan.conflicts) {
      const resolution = request.resolutions[conflict.entryId];
      if (!resolution) {
        throw invalid(`A resolution is required for ${conflict.entryId}.`);
      }
      if (!(["replace", "keep", "copy"] as const).includes(resolution)) {
        throw invalid(`Invalid conflict resolution for ${conflict.entryId}.`);
      }
    }
    for (const key of Object.keys(request.resolutions)) {
      if (!conflictIds.has(key)) throw invalid(`Unexpected conflict resolution: ${key}.`);
    }

    const preparedRoot = path.join(planDir, "prepared");
    const backupRoot = path.join(planDir, "backup");
    await rm(preparedRoot, { recursive: true, force: true });
    await mkdir(preparedRoot, { recursive: true });
    const operations: PreparedOperation[] = [];
    const reservedIds = new Set(plan.entryIds);

    for (const sourceEntryId of plan.entryIds) {
      validateStorageId(sourceEntryId);
      const resolution = conflictIds.has(sourceEntryId)
        ? request.resolutions[sourceEntryId]!
        : "new";
      if (resolution === "keep") continue;

      const stagedPath = path.join(planDir, "entries", sourceEntryId);
      if (!(await directoryExists(stagedPath))) {
        throw invalid(`Staged entry is missing: ${sourceEntryId}.`);
      }

      if (resolution !== "copy") {
        const preparedPath = path.join(preparedRoot, sourceEntryId);
        await cp(stagedPath, preparedPath, { recursive: true, force: true });
        operations.push({
          sourceEntryId,
          finalEntryId: sourceEntryId,
          preparedPath,
          resolution,
        });
        continue;
      }

      const original = parseEntryMarkdown(
        await readFile(path.join(stagedPath, "entry.md"), "utf8"),
      );
      let finalEntryId = createId();
      validateStorageId(finalEntryId);
      while (reservedIds.has(finalEntryId) || (await store.getEntry(finalEntryId))) {
        finalEntryId = createId();
        validateStorageId(finalEntryId);
      }
      reservedIds.add(finalEntryId);

      const screenshotIds = new Set<string>();
      const copiedScreenshots = [];
      for (const screenshot of original.screenshots) {
        let id = createId();
        validateStorageId(id);
        while (
          reservedIds.has(id) ||
          screenshotIds.has(id) ||
          (await store.readScreenshotFile(id))
        ) {
          id = createId();
          validateStorageId(id);
        }
        screenshotIds.add(id);
        copiedScreenshots.push({ ...screenshot, id, entryId: finalEntryId });
      }
      const copiedDocument: MarkdownEntryDocument = {
        entry: { ...original.entry, id: finalEntryId },
        screenshots: copiedScreenshots,
        unknownFrontMatter: original.unknownFrontMatter,
      };
      const preparedPath = path.join(preparedRoot, finalEntryId);
      await mkdir(path.join(preparedPath, "assets"), { recursive: true });
      for (let index = 0; index < original.screenshots.length; index += 1) {
        const sourceScreenshot = original.screenshots[index]!;
        const copiedScreenshot = copiedScreenshots[index]!;
        await cp(
          path.join(stagedPath, screenshotAssetPath(sourceScreenshot)),
          path.join(preparedPath, screenshotAssetPath(copiedScreenshot)),
        );
      }
      await writeFile(
        path.join(preparedPath, "entry.md"),
        serializeEntryMarkdown(copiedDocument),
        "utf8",
      );
      operations.push({
        sourceEntryId,
        finalEntryId,
        preparedPath,
        resolution: "copy",
      });
    }

    return withDiaryWriteLock(store.dataRoot, async () => {
      const currentIds = new Set((await store.listEntries()).map((item) => item.id));
      const assumptionsChanged =
        plan.conflicts.some((item) => !currentIds.has(item.entryId)) ||
        plan.newEntryIds.some((id) => currentIds.has(id));
      if (assumptionsChanged) {
        throw new BundleError(
          "conflict_changed",
          "Diary conflicts changed after this import was reviewed.",
        );
      }

      await rm(backupRoot, { recursive: true, force: true });
      await mkdir(backupRoot, { recursive: true });
      const applied: AppliedOperation[] = [];
      try {
        for (const operation of operations) {
          const livePath = store.entryDirectory(operation.finalEntryId);
          const backupPath = path.join(backupRoot, operation.finalEntryId);
          const appliedOperation: AppliedOperation = {
            ...operation,
            livePath,
            backupPath,
            hadOriginal: await directoryExists(livePath),
            installed: false,
          };
          applied.push(appliedOperation);
          if (appliedOperation.hadOriginal) {
            await rename(livePath, backupPath);
          }
          await rename(operation.preparedPath, livePath);
          appliedOperation.installed = true;
        }

        for (const operation of operations) {
          const loaded = await store.getEntry(operation.finalEntryId);
          if (!loaded) throw new Error(`Imported entry failed read-back: ${operation.finalEntryId}.`);
          for (const screenshot of await store.listScreenshotMetaByEntry(
            operation.finalEntryId,
          )) {
            if (!(await store.readScreenshotFile(screenshot.id))) {
              throw new Error(`Imported screenshot failed read-back: ${screenshot.id}.`);
            }
          }
        }

        plan.consumed = true;
        await writeStoredPlan(planDir, plan);
      } catch (error) {
        for (const operation of [...applied].reverse()) {
          if (operation.installed) {
            await rm(operation.livePath, { recursive: true, force: true });
          }
          if (
            operation.hadOriginal &&
            (await directoryExists(operation.backupPath))
          ) {
            await rename(operation.backupPath, operation.livePath);
          }
        }
        if (applied.length === 0 && error instanceof BundleError) throw error;
        throw new BundleError(
          "transaction_failed",
          `Import failed and was rolled back: ${(error as Error).message}`,
        );
      }

      await rm(backupRoot, { recursive: true, force: true }).catch(() => undefined);
      await rm(preparedRoot, { recursive: true, force: true }).catch(() => undefined);
      return {
        imported: operations.filter((item) => item.resolution === "new").length,
        replaced: operations.filter((item) => item.resolution === "replace").length,
        kept: plan.conflicts.filter(
          (item) => request.resolutions[item.entryId] === "keep",
        ).length,
        copied: operations.filter((item) => item.resolution === "copy").length,
      };
    });
  }

  return { exportBundle, analyzeImport, applyImport };
}
