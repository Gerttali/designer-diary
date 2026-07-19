import type { DiaryScreenshot, Entry, OptionalSectionKey } from "./models";

export type EntryContentFields = Pick<
  Entry,
  "solving" | "wentWrong" | "decisions" | "learned" | "nextStep"
>;

export const OPTIONAL_SECTIONS: ReadonlyArray<{
  key: OptionalSectionKey;
  label: string;
}> = [
  { key: "decisions", label: "Decision made" },
  { key: "wentWrong", label: "What went wrong / feels off" },
  { key: "learned", label: "What I learned" },
];

function todayDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hasText(value: string | null | undefined): boolean {
  return value != null && value.trim().length > 0;
}

export function hasContent(
  entry: EntryContentFields,
  screenshots: ReadonlyArray<Pick<DiaryScreenshot, "id">> = [],
): boolean {
  if (screenshots.length > 0) return true;
  return (
    hasText(entry.solving) ||
    hasText(entry.nextStep) ||
    hasText(entry.decisions) ||
    hasText(entry.wentWrong) ||
    hasText(entry.learned)
  );
}

export function hasUserIntent(
  entry: EntryContentFields,
  screenshots: ReadonlyArray<Pick<DiaryScreenshot, "id">> = [],
): boolean {
  if (hasContent(entry, screenshots)) return true;
  return (
    entry.decisions !== null || entry.wentWrong !== null || entry.learned !== null
  );
}

function coerceOptional(
  value: unknown,
  options: { legacy?: boolean } = {},
): string | null {
  if (value == null) return null;
  if (typeof value !== "string") return null;
  if (options.legacy && value === "") return null;
  return value;
}

export function normalizeEntry(
  raw: Partial<Entry> & Pick<Entry, "id" | "entryDate">,
  options: { legacy?: boolean } = {},
): Entry {
  return {
    id: raw.id,
    entryDate: raw.entryDate,
    solving: typeof raw.solving === "string" ? raw.solving : "",
    nextStep: typeof raw.nextStep === "string" ? raw.nextStep : "",
    decisions: coerceOptional(raw.decisions, options),
    wentWrong: coerceOptional(raw.wentWrong, options),
    learned: coerceOptional(raw.learned, options),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
  };
}

export function createBlankEntry(now = new Date()): Entry {
  const iso = now.toISOString();
  return {
    id: crypto.randomUUID(),
    entryDate: todayDate(),
    solving: "",
    nextStep: "",
    decisions: null,
    wentWrong: null,
    learned: null,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function addOptionalSection(entry: Entry, key: OptionalSectionKey): Entry {
  if (entry[key] !== null) return entry;
  return { ...entry, [key]: "" };
}

export function removeOptionalSection(entry: Entry, key: OptionalSectionKey): Entry {
  return { ...entry, [key]: null };
}
