import { afterEach, expect, test, vi } from "vitest";

import { createHttpRepositories } from "./http-repositories";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("downloads, analyzes, and applies diary bundles through the transfer API", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "Content-Type": "application/zip" },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        planToken: "plan-1",
        newEntryCount: 2,
        screenshotCount: 1,
        conflicts: [],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ imported: 2, replaced: 0, kept: 0, copied: 0 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  const repositories = createHttpRepositories("http://diary.test");
  const file = new File(["bundle"], "diary.zip", { type: "application/zip" });

  expect((await repositories.transfer.exportBundle()).type).toBe("application/zip");
  await expect(repositories.transfer.analyzeImport(file)).resolves.toMatchObject({
    planToken: "plan-1",
  });
  await expect(
    repositories.transfer.applyImport({ planToken: "plan-1", resolutions: {} }),
  ).resolves.toMatchObject({ imported: 2 });

  expect(fetchMock).toHaveBeenNthCalledWith(
    1,
    "http://diary.test/api/diary/export",
  );
  const analyzeInit = fetchMock.mock.calls[1]![1] as RequestInit;
  expect(analyzeInit.method).toBe("POST");
  expect(analyzeInit.body).toBeInstanceOf(FormData);
  expect((analyzeInit.body as FormData).get("bundle")).toBe(file);
  expect(fetchMock).toHaveBeenNthCalledWith(
    3,
    "http://diary.test/api/diary/import/apply",
    expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planToken: "plan-1", resolutions: {} }),
    }),
  );
});

test("surfaces transfer API response messages", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("Bundle is unsafe.", { status: 400 })),
  );

  await expect(createHttpRepositories().transfer.exportBundle()).rejects.toThrow(
    "Bundle is unsafe.",
  );
});
