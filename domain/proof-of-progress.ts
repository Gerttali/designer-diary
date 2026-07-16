import { getEvidenceCounts, type EvidenceCounts } from "./entry-rules";
import type { DiaryScreenshot, Entry, Project } from "./models";

export interface ProofOfProgress {
  projectName: string;
  title: "Today’s progress";
  narrative: string;
  productImpact: string;
  decisions: string;
  friction: string;
  nextStep: string;
  evidence: EvidenceCounts;
}

export function toProofOfProgress(
  entry: Entry,
  screenshots: DiaryScreenshot[],
  project: Project,
): ProofOfProgress {
  return {
    projectName: project.name,
    title: "Today’s progress",
    narrative: entry.progressNarrative,
    productImpact: entry.productImpact,
    decisions: entry.decisions,
    friction: entry.friction,
    nextStep: entry.nextStep,
    evidence: getEvidenceCounts(entry, screenshots),
  };
}
