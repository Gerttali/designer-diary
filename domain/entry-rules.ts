import type { DiaryScreenshot, Entry } from "./models";

export type CompletionErrors = Partial<
  Record<"projectId" | "progressNarrative", string>
>;

export interface EvidenceCounts {
  screenshots: number;
  gitSummary: 0 | 1;
}

export function validateForCompletion(entry: Entry): CompletionErrors {
  const errors: CompletionErrors = {};

  if (!entry.projectId.trim()) {
    errors.projectId = "Choose a project.";
  }

  if (!entry.progressNarrative.trim()) {
    errors.progressNarrative = "Describe what moved forward.";
  }

  return errors;
}

export function completeEntry(entry: Entry, now: string): Entry {
  const errors = validateForCompletion(entry);

  if (Object.keys(errors).length > 0) {
    throw new Error("Entry is not ready to complete.");
  }

  return {
    ...entry,
    status: "completed",
    completedAt: now,
    updatedAt: now,
  };
}

export function getEvidenceCounts(
  entry: Entry,
  screenshots: DiaryScreenshot[],
): EvidenceCounts {
  return {
    screenshots: screenshots.length,
    gitSummary: entry.gitSummary.trim() ? 1 : 0,
  };
}
