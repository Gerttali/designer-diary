import type { Topic } from "./models";

import { hasSavableContent } from "./topic-rules";

function blankTopic(overrides: Partial<Topic> = {}): Topic {
  return {
    id: "topic-1",
    entryId: "entry-1",
    title: "",
    problem: "",
    wentWrong: "",
    learned: "",
    nextStep: "",
    sortOrder: 0,
    createdAt: "2026-07-16T18:00:00.000Z",
    updatedAt: "2026-07-16T18:00:00.000Z",
    ...overrides,
  };
}

test("treats a topic with only whitespace fields as not worth saving", () => {
  expect(hasSavableContent(blankTopic({ title: "   " }))).toBe(false);
});

test("treats an entirely empty topic as not worth saving", () => {
  expect(hasSavableContent(blankTopic())).toBe(false);
});

test("treats a topic with a title as worth saving", () => {
  expect(hasSavableContent(blankTopic({ title: "Group sidebar cleanup" }))).toBe(true);
});

test("treats a topic with only a problem filled in as worth saving", () => {
  expect(
    hasSavableContent(blankTopic({ problem: "Sidebar turned into a management surface." })),
  ).toBe(true);
});
