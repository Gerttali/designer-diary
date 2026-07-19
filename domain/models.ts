export interface Entry {
  id: string;
  entryDate: string;
  solving: string;
  nextStep: string;
  /** null = hidden; "" = visible empty; text = content */
  wentWrong: string | null;
  /** null = hidden; "" = visible empty; text = content */
  decisions: string | null;
  /** null = hidden; "" = visible empty; text = content */
  learned: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DiaryScreenshot {
  id: string;
  entryId: string;
  blob: Blob;
  mimeType: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}

export type OptionalSectionKey = "decisions" | "wentWrong" | "learned";
