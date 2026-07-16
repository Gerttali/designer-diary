import { entry, screenshot } from "@/test/fixtures";

import {
  completeEntry,
  getEvidenceCounts,
  validateForCompletion,
} from "./entry-rules";

test("requires a project and progress narrative to complete an entry", () => {
  expect(validateForCompletion(entry({ projectId: "" }))).toEqual({
    projectId: "Choose a project.",
    progressNarrative: "Describe what moved forward.",
  });
});

test("allows every reflection field except project and narrative to be empty", () => {
  expect(
    validateForCompletion(
      entry({ projectId: "project-1", progressNarrative: "Improved navigation" }),
    ),
  ).toEqual({});
});

test("completes a valid entry without changing its identity", () => {
  const now = "2026-07-16T18:30:00.000Z";
  const draft = entry({
    projectId: "project-1",
    progressNarrative: "Improved navigation",
  });

  expect(completeEntry(draft, now)).toMatchObject({
    id: draft.id,
    createdAt: draft.createdAt,
    status: "completed",
    completedAt: now,
    updatedAt: now,
  });
});

test("counts screenshots and a non-empty Git summary as evidence", () => {
  const counts = getEvidenceCounts(
    entry({ gitSummary: "feat: improve navigation" }),
    [screenshot(), screenshot({ id: "screenshot-2", sortOrder: 1 })],
  );

  expect(counts).toEqual({ screenshots: 2, gitSummary: 1 });
});
