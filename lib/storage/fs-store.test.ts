import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, expect, test } from "vitest";

import { entry, screenshot } from "@/test/fixtures";

import { createFsStore } from "./fs-store";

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
  const { writeFile } = await import("node:fs/promises");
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
