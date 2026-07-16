export type EntryStatus = "draft" | "completed";

export type Mood =
  | "frustrated"
  | "flat"
  | "steady"
  | "good"
  | "energized";

export type Energy = 1 | 2 | 3 | 4 | 5;

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface Entry {
  id: string;
  projectId: string;
  entryDate: string;
  status: EntryStatus;
  roughNotes: string;
  gitSummary: string;
  mood: Mood | null;
  energy: Energy | null;
  progressNarrative: string;
  productImpact: string;
  decisions: string;
  friction: string;
  nextStep: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type EntryDraft = Entry;

export interface DiaryScreenshot {
  id: string;
  entryId: string;
  blob: Blob;
  mimeType: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}
