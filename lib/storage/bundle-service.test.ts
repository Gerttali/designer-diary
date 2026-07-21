import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, expect, test } from "vitest";

import { entry, screenshot } from "@/test/fixtures";

import { createDiaryBundleService } from "./bundle-service";
import { createFsStore } from "./fs-store";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function tempStore() {
  const dir = await mkdtemp(path.join(tmpdir(), "dev-diary-bundle-"));
  tempDirs.push(dir);
  return createFsStore(dir);
}

function manifest(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    formatVersion: 1,
    exportedAt: "2026-07-21T12:00:00.000Z",
    appVersion: "1.0.0",
    entryCount: 0,
    ...overrides,
  });
}

function setDeclaredExpandedSize(zip: Uint8Array, size: number): Uint8Array {
  const copy = zip.slice();
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  for (let offset = 0; offset <= copy.length - 46; offset += 1) {
    if (view.getUint32(offset, true) === 0x02014b50) {
      view.setUint32(offset + 24, size, true);
      return copy;
    }
  }
  throw new Error("Central directory not found in test ZIP.");
}

test("exports a versioned manifest, Markdown entries, and screenshot assets", async () => {
  const store = await tempStore();
  await store.saveEntry(entry({ decisions: "Keep the hierarchy calm." }));
  await store.saveScreenshot(screenshot());
  const service = createDiaryBundleService(store, {
    now: () => new Date("2026-07-21T12:00:00.000Z"),
    createToken: () => "unused-token",
  });

  const files = unzipSync(await service.exportBundle());

  expect(JSON.parse(strFromU8(files["manifest.json"]!))).toEqual({
    formatVersion: 1,
    exportedAt: "2026-07-21T12:00:00.000Z",
    appVersion: "1.0.0",
    entryCount: 1,
  });
  expect(strFromU8(files["entries/entry-1/entry.md"]!)).toContain(
    "![Profile navigation](assets/screenshot-1.png)",
  );
  expect(
    Array.from(files["entries/entry-1/assets/screenshot-1.png"]!),
  ).toEqual(Array.from(strToU8("image")));
});

test("analyzes new entries and matching entry-id conflicts without live writes", async () => {
  const source = await tempStore();
  await source.saveEntry(entry());
  await source.saveScreenshot(screenshot());
  const bundle = await createDiaryBundleService(source).exportBundle();

  const target = await tempStore();
  const targetService = createDiaryBundleService(target, {
    createToken: () => "new-plan",
  });
  const first = await targetService.analyzeImport(bundle);
  expect(first).toEqual({
    planToken: "new-plan",
    newEntryCount: 1,
    screenshotCount: 1,
    conflicts: [],
  });
  expect(await target.listEntries()).toEqual([]);

  await target.saveEntry(entry({ solving: "Existing local entry" }));
  const conflictService = createDiaryBundleService(target, {
    createToken: () => "conflict-plan",
  });
  const conflict = await conflictService.analyzeImport(bundle);
  expect(conflict.newEntryCount).toBe(0);
  expect(conflict.conflicts).toEqual([
    { entryId: "entry-1", entryDate: "2026-07-16" },
  ]);
});

test("rejects traversal paths and unsupported manifests", async () => {
  const store = await tempStore();
  const service = createDiaryBundleService(store);

  await expect(
    service.analyzeImport(
      zipSync({
        "manifest.json": strToU8(manifest()),
        "../escape.txt": strToU8("nope"),
      }),
    ),
  ).rejects.toThrow(/unsafe zip path/i);

  await expect(
    service.analyzeImport(
      zipSync({
        "manifest.json": strToU8(manifest({ formatVersion: 99 })),
      }),
    ),
  ).rejects.toThrow(/unsupported bundle format/i);
});

test("rejects declared expansion limits before calling unzipSync", async () => {
  const store = await tempStore();
  let unzipCalls = 0;
  const service = createDiaryBundleService(store, {
    unzip: (bytes, options) => {
      unzipCalls += 1;
      return unzipSync(bytes, options);
    },
  });
  const zip = zipSync({ "manifest.json": strToU8(manifest()) });
  const oversized = setDeclaredExpandedSize(zip, 25 * 1024 * 1024 + 1);

  await expect(service.analyzeImport(oversized)).rejects.toThrow(
    /expanded size limit/i,
  );
  expect(unzipCalls).toBe(0);
});

test("rejects bundles with missing declared screenshot assets", async () => {
  const source = await tempStore();
  await source.saveEntry(entry());
  await source.saveScreenshot(screenshot());
  const valid = unzipSync(await createDiaryBundleService(source).exportBundle());
  delete valid["entries/entry-1/assets/screenshot-1.png"];

  await expect(
    createDiaryBundleService(await tempStore()).analyzeImport(zipSync(valid)),
  ).rejects.toThrow(/missing screenshot asset/i);
});

test("stages only validated bundle files beneath the generated plan token", async () => {
  const source = await tempStore();
  await source.saveEntry(entry());
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();

  await createDiaryBundleService(target, {
    createToken: () => "safe-token",
  }).analyzeImport(bundle);

  const staged = await readFile(
    path.join(
      target.dataRoot,
      ".imports",
      "safe-token",
      "entries",
      "entry-1",
      "entry.md",
    ),
    "utf8",
  );
  expect(staged).toContain("id: entry-1");
});
