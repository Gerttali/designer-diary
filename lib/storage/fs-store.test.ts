import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, expect, test } from "vitest";

import { entry, screenshot } from "@/test/fixtures";

import { createFsStore } from "./fs-store";
import { parseEntryMarkdown } from "./markdown-entry";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function tempStore() {
  const dir = await mkdtemp(path.join(tmpdir(), "dev-diary-"));
  tempDirs.push(dir);
  return createFsStore(dir);
}

test("orders entries newest first by date then update time", async () => {
  const store = await tempStore();
  const older = entry({
    id: "older",
    entryDate: "2026-07-15",
    updatedAt: "2026-07-15T18:00:00.000Z",
  });
  const newer = entry({
    id: "newer",
    entryDate: "2026-07-16",
    updatedAt: "2026-07-16T18:00:00.000Z",
  });
  const sameDayLater = entry({
    id: "same-day",
    entryDate: "2026-07-16",
    updatedAt: "2026-07-16T20:00:00.000Z",
  });

  await store.saveEntry(older);
  await store.saveEntry(newer);
  await store.saveEntry(sameDayLater);

  expect((await store.listEntries()).map(({ id }) => id)).toEqual([
    sameDayLater.id,
    newer.id,
    older.id,
  ]);
});

test("stores an entry and screenshots in a portable Markdown directory", async () => {
  const store = await tempStore();
  await store.saveEntry(entry({ decisions: "Use the calmer hierarchy." }));
  await store.saveScreenshot(screenshot());

  const entryDir = path.join(store.dataRoot, "entries", "entry-1");
  const markdown = await readFile(path.join(entryDir, "entry.md"), "utf8");

  expect(markdown).toContain("## What I worked on");
  expect(markdown).toContain(
    "![Profile navigation](assets/screenshot-1.png)",
  );
  await expect(
    readFile(path.join(entryDir, "assets", "screenshot-1.png")),
  ).resolves.toEqual(Buffer.from("image"));
  await expect(readFile(path.join(store.dataRoot, "entries.json"))).rejects.toMatchObject({
    code: "ENOENT",
  });
});

test("preserves unknown front matter when application fields change", async () => {
  const store = await tempStore();
  await store.saveEntry(entry());
  const markdownPath = path.join(
    store.dataRoot,
    "entries",
    "entry-1",
    "entry.md",
  );
  const current = await readFile(markdownPath, "utf8");
  await writeFile(
    markdownPath,
    current.replace(
      "formatVersion: 1",
      "formatVersion: 1\npluginData:\n  nested: [one, two]",
    ),
  );

  await store.saveEntry(entry({ solving: "Changed in the application." }));

  const parsed = parseEntryMarkdown(await readFile(markdownPath, "utf8"));
  expect(parsed.entry.solving).toBe("Changed in the application.");
  expect(parsed.unknownFrontMatter).toEqual({
    pluginData: { nested: ["one", "two"] },
  });
});

test("lists screenshots for an entry in sort order", async () => {
  const store = await tempStore();
  await store.saveEntry(entry());
  await store.saveScreenshot(screenshot({ id: "b", sortOrder: 1 }));
  await store.saveScreenshot(screenshot({ id: "a", sortOrder: 0 }));

  expect(
    (await store.listScreenshotMetaByEntry("entry-1")).map(({ id }) => id),
  ).toEqual(["a", "b"]);
});

test("deleting an entry cascades through its screenshots", async () => {
  const store = await tempStore();
  await store.saveEntry(entry());
  await store.saveScreenshot(screenshot());

  await store.removeEntry("entry-1");

  expect(await store.getEntry("entry-1")).toBeUndefined();
  expect(await store.listScreenshotMetaByEntry("entry-1")).toEqual([]);
  expect(await store.readScreenshotFile("screenshot-1")).toBeUndefined();
});

test("healthcheck ensures the data directory is writable", async () => {
  const store = await tempStore();
  await expect(store.healthcheck()).resolves.toBeUndefined();
});

test("normalizes legacy empty optional fields to null on read", async () => {
  const store = await tempStore();
  await writeFile(
    path.join(store.dataRoot, "entries.json"),
    `${JSON.stringify(
      [
        {
          id: "legacy",
          entryDate: "2026-07-16",
          solving: "Legacy work",
          wentWrong: "",
          decisions: "",
          learned: "Keep it simple",
          nextStep: "",
          createdAt: "2026-07-16T18:00:00.000Z",
          updatedAt: "2026-07-16T18:00:00.000Z",
        },
      ],
      null,
      2,
    )}\n`,
  );

  const loaded = await store.getEntry("legacy");
  expect(loaded?.decisions).toBeNull();
  expect(loaded?.wentWrong).toBeNull();
  expect(loaded?.learned).toBe("Keep it simple");
});

test("migrates legacy entries and screenshots once while retaining backups", async () => {
  const store = await tempStore();
  const legacyEntries = `${JSON.stringify([entry()], null, 2)}\n`;
  const legacyScreenshots = `${JSON.stringify(
    [
      {
        id: "screenshot-1",
        entryId: "entry-1",
        mimeType: "image/png",
        caption: "Legacy screenshot",
        sortOrder: 0,
        createdAt: "2026-07-16T18:10:00.000Z",
      },
    ],
    null,
    2,
  )}\n`;
  await mkdir(path.join(store.dataRoot, "files"), { recursive: true });
  await writeFile(path.join(store.dataRoot, "entries.json"), legacyEntries);
  await writeFile(path.join(store.dataRoot, "screenshots.json"), legacyScreenshots);
  await writeFile(path.join(store.dataRoot, "files", "screenshot-1"), "legacy-image");

  await store.healthcheck();
  const firstMarkdown = await readFile(
    path.join(store.dataRoot, "entries", "entry-1", "entry.md"),
    "utf8",
  );
  await store.healthcheck();

  expect(
    await readFile(
      path.join(
        store.dataRoot,
        "entries",
        "entry-1",
        "assets",
        "screenshot-1.png",
      ),
      "utf8",
    ),
  ).toBe("legacy-image");
  expect(
    await readFile(
      path.join(store.dataRoot, "entries", "entry-1", "entry.md"),
      "utf8",
    ),
  ).toBe(firstMarkdown);
  expect(await readFile(path.join(store.dataRoot, "entries.json"), "utf8")).toBe(
    legacyEntries,
  );
  expect(
    await readFile(path.join(store.dataRoot, "screenshots.json"), "utf8"),
  ).toBe(legacyScreenshots);
});

test("preserves sticky empty optional sections after save", async () => {
  const store = await tempStore();
  await store.saveEntry(
    entry({
      id: "sticky",
      solving: "",
      decisions: "",
      wentWrong: null,
      learned: null,
    }),
  );

  const loaded = await store.getEntry("sticky");
  expect(loaded?.decisions).toBe("");
  expect(loaded?.wentWrong).toBeNull();
});
