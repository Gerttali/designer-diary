import { expect, test, vi } from "vitest";

import { BundleError } from "@/lib/storage/bundle-types";
import type { DiaryBundleService } from "@/lib/storage/bundle-service";

import { createDiaryTransferHandlers } from "./transfer-handlers";

function service(
  overrides: Partial<DiaryBundleService> = {},
): DiaryBundleService {
  return {
    exportBundle: vi.fn(async () => new Uint8Array([1, 2, 3])),
    analyzeImport: vi.fn(async () => ({
      planToken: "plan-1",
      newEntryCount: 1,
      screenshotCount: 0,
      conflicts: [],
    })),
    applyImport: vi.fn(async () => ({
      imported: 1,
      replaced: 0,
      kept: 0,
      copied: 0,
    })),
    ...overrides,
  };
}

test("returns a no-store ZIP attachment", async () => {
  const handlers = createDiaryTransferHandlers(service(), {
    now: () => new Date("2026-07-21T12:00:00.000Z"),
  });

  const response = await handlers.exportDiary();

  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("application/zip");
  expect(response.headers.get("Content-Disposition")).toContain(
    'filename="designer-diary-2026-07-21.zip"',
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

test("analyzes a multipart bundle and applies JSON resolutions", async () => {
  const bundleService = service();
  const handlers = createDiaryTransferHandlers(bundleService);
  const form = new FormData();
  form.append(
    "bundle",
    new File(["zip"], "diary.zip", { type: "application/zip" }),
  );

  const analysis = await handlers.analyzeImport(
    new Request("http://diary.test/api/diary/import/analyze", {
      method: "POST",
      body: form,
    }),
  );
  const apply = await handlers.applyImport(
    new Request("http://diary.test/api/diary/import/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planToken: "plan-1",
        resolutions: { "entry-1": "replace" },
      }),
    }),
  );

  expect(analysis.status).toBe(200);
  expect(bundleService.analyzeImport).toHaveBeenCalledWith(
    expect.any(Uint8Array),
  );
  expect(apply.status).toBe(200);
  expect(bundleService.applyImport).toHaveBeenCalledWith({
    planToken: "plan-1",
    resolutions: { "entry-1": "replace" },
  });
});

test.each([
  ["invalid_bundle", 400],
  ["unsupported_version", 400],
  ["unsafe_archive", 400],
  ["conflict_changed", 409],
  ["plan_expired", 410],
  ["transaction_failed", 500],
] as const)("maps %s errors to status %i", async (code, status) => {
  const handlers = createDiaryTransferHandlers(
    service({
      applyImport: vi.fn(async () => {
        throw new BundleError(code, "Safe public message.");
      }),
    }),
  );

  const response = await handlers.applyImport(
    new Request("http://diary.test/api/diary/import/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planToken: "plan", resolutions: {} }),
    }),
  );

  expect(response.status).toBe(status);
  await expect(response.json()).resolves.toEqual({ error: "Safe public message." });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
