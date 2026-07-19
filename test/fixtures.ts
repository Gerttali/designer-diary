import type { DiaryScreenshot, Entry } from "@/domain/models";

export const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: "entry-1",
  entryDate: "2026-07-16",
  solving: "The group sidebar had turned into a management surface.",
  wentWrong: null,
  decisions: null,
  learned: null,
  nextStep: "",
  createdAt: "2026-07-16T18:00:00.000Z",
  updatedAt: "2026-07-16T18:00:00.000Z",
  ...overrides,
});

export const screenshot = (
  overrides: Partial<DiaryScreenshot> = {},
): DiaryScreenshot => ({
  id: "screenshot-1",
  entryId: "entry-1",
  blob: new Blob(["image"], { type: "image/png" }),
  mimeType: "image/png",
  caption: "Profile navigation",
  sortOrder: 0,
  createdAt: "2026-07-16T18:10:00.000Z",
  ...overrides,
});
