import { entry, project, screenshot } from "@/test/fixtures";

import { toProofOfProgress } from "./proof-of-progress";

test("projects one source entry into its Proof of Progress card", () => {
  const completedEntry = entry({
    status: "completed",
    progressNarrative: "Built coherence across profile, groups, and navigation.",
    productImpact: "Identity and group management now feel production-ready.",
    decisions: "Kept navigation patterns consistent.",
    friction: "Responsive states still need polish.",
    nextStep: "Finish responsive polish.",
    gitSummary: "feat: improve profile and group navigation",
    completedAt: "2026-07-16T18:30:00.000Z",
  });

  expect(
    toProofOfProgress(
      completedEntry,
      [screenshot(), screenshot({ id: "screenshot-2" })],
      project(),
    ),
  ).toEqual({
    projectName: "Profile & Groups",
    title: "Today’s progress",
    narrative: completedEntry.progressNarrative,
    productImpact: completedEntry.productImpact,
    decisions: completedEntry.decisions,
    friction: completedEntry.friction,
    nextStep: completedEntry.nextStep,
    evidence: { screenshots: 2, gitSummary: 1 },
  });
});
