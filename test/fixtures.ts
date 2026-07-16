import type { DiaryScreenshot, Entry, Project, Topic } from "@/domain/models";

export const project = (overrides: Partial<Project> = {}): Project => ({
  id: "project-1",
  name: "Profile & Groups",
  description: "Identity and group management work.",
  color: "coral",
  createdAt: "2026-07-16T09:00:00.000Z",
  updatedAt: "2026-07-16T09:00:00.000Z",
  archivedAt: null,
  ...overrides,
});

export const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: "entry-1",
  projectId: "project-1",
  entryDate: "2026-07-16",
  gitSummary: "",
  createdAt: "2026-07-16T18:00:00.000Z",
  updatedAt: "2026-07-16T18:00:00.000Z",
  ...overrides,
});

export const topic = (overrides: Partial<Topic> = {}): Topic => ({
  id: "topic-1",
  entryId: "entry-1",
  title: "Group sidebar cleanup",
  problem: "The group sidebar had turned into a management surface.",
  wentWrong: "",
  learned: "",
  nextStep: "",
  sortOrder: 0,
  createdAt: "2026-07-16T18:00:00.000Z",
  updatedAt: "2026-07-16T18:00:00.000Z",
  ...overrides,
});

export const screenshot = (
  overrides: Partial<DiaryScreenshot> = {},
): DiaryScreenshot => ({
  id: "screenshot-1",
  topicId: "topic-1",
  blob: new Blob(["image"], { type: "image/png" }),
  mimeType: "image/png",
  caption: "Profile navigation",
  sortOrder: 0,
  createdAt: "2026-07-16T18:10:00.000Z",
  ...overrides,
});
