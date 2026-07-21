import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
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

test("applies new entries and consumes the import plan", async () => {
  const source = await tempStore();
  await source.saveEntry(entry());
  await source.saveScreenshot(screenshot());
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();
  const analysisService = createDiaryBundleService(target, {
    createToken: () => "apply-new",
  });
  const analysis = await analysisService.analyzeImport(bundle);
  // API analysis and application are separate requests with fresh services.
  const applyService = createDiaryBundleService(createFsStore(target.dataRoot));

  await expect(
    applyService.applyImport({ planToken: analysis.planToken, resolutions: {} }),
  ).resolves.toEqual({
    imported: 1,
    replaced: 0,
    kept: 0,
    copied: 0,
  });
  expect((await target.getEntry("entry-1"))?.solving).toBe(entry().solving);
  expect((await target.readScreenshotFile("screenshot-1"))?.buffer.toString()).toBe(
    "image",
  );

  await expect(
    applyService.applyImport({ planToken: analysis.planToken, resolutions: {} }),
  ).rejects.toThrow(/already been used/i);
});

test("applies replace and keep choices independently", async () => {
  const source = await tempStore();
  await source.saveEntry(entry({ id: "replace-me", solving: "Imported replacement" }));
  await source.saveEntry(entry({ id: "keep-me", solving: "Imported but skipped" }));
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();
  await target.saveEntry(entry({ id: "replace-me", solving: "Old replacement" }));
  await target.saveEntry(entry({ id: "keep-me", solving: "Keep this local text" }));
  const service = createDiaryBundleService(target, {
    createToken: () => "mixed-conflicts",
  });
  const analysis = await service.analyzeImport(bundle);

  const result = await service.applyImport({
    planToken: analysis.planToken,
    resolutions: { "replace-me": "replace", "keep-me": "keep" },
  });

  expect(result).toEqual({ imported: 0, replaced: 1, kept: 1, copied: 0 });
  expect((await target.getEntry("replace-me"))?.solving).toBe(
    "Imported replacement",
  );
  expect((await target.getEntry("keep-me"))?.solving).toBe(
    "Keep this local text",
  );
});

test("imports a conflict as a copy with rewritten entry and screenshot IDs", async () => {
  const source = await tempStore();
  await source.saveEntry(entry({ solving: "Imported copy text" }));
  await source.saveScreenshot(screenshot());
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();
  await target.saveEntry(entry({ solving: "Existing text" }));
  await target.saveScreenshot(screenshot({ id: "existing-shot" }));
  const ids = ["entry-copy", "existing-shot", "screenshot-copy"];
  const service = createDiaryBundleService(target, {
    createToken: () => "copy-conflict",
    createId: () => ids.shift()!,
  });
  const analysis = await service.analyzeImport(bundle);

  await service.applyImport({
    planToken: analysis.planToken,
    resolutions: { "entry-1": "copy" },
  });

  expect((await target.getEntry("entry-1"))?.solving).toBe("Existing text");
  expect((await target.getEntry("entry-copy"))?.solving).toBe("Imported copy text");
  expect(await target.listScreenshotMetaByEntry("entry-copy")).toMatchObject([
    { id: "screenshot-copy", entryId: "entry-copy" },
  ]);
  expect(
    (await target.readScreenshotFile("screenshot-copy"))?.buffer.toString(),
  ).toBe("image");
});

test("rejects missing conflict choices and changed conflict assumptions", async () => {
  const source = await tempStore();
  await source.saveEntry(entry());
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();
  await target.saveEntry(entry({ solving: "Existing" }));
  const service = createDiaryBundleService(target, {
    createToken: () => "changed-conflict",
  });
  const analysis = await service.analyzeImport(bundle);

  await expect(
    service.applyImport({ planToken: analysis.planToken, resolutions: {} }),
  ).rejects.toThrow(/resolution is required/i);

  await target.removeEntry("entry-1");
  await expect(
    service.applyImport({
      planToken: analysis.planToken,
      resolutions: { "entry-1": "replace" },
    }),
  ).rejects.toThrow(/conflicts changed/i);
});

test("rolls back newly installed entries when a later swap fails", async () => {
  const source = await tempStore();
  await source.saveEntry(entry({ id: "first" }));
  await source.saveEntry(entry({ id: "second" }));
  const bundle = await createDiaryBundleService(source).exportBundle();
  const target = await tempStore();
  let renameCalls = 0;
  const service = createDiaryBundleService(target, {
    createToken: () => "rollback-plan",
    rename: async (from, to) => {
      renameCalls += 1;
      if (renameCalls === 2) throw new Error("injected swap failure");
      await rename(from, to);
    },
  });
  const analysis = await service.analyzeImport(bundle);

  await expect(
    service.applyImport({ planToken: analysis.planToken, resolutions: {} }),
  ).rejects.toThrow(/rolled back/i);
  expect(await target.listEntries()).toEqual([]);
});
