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
  gitSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  entryId: string;
  title: string;
  problem: string;
  wentWrong: string;
  learned: string;
  nextStep: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiaryScreenshot {
  id: string;
  topicId: string;
  blob: Blob;
  mimeType: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}
