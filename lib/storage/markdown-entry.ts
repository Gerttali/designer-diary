import { parseDocument, stringify } from "yaml";

import { normalizeEntry } from "@/domain/entry-rules";
import type { Entry } from "@/domain/models";

export interface MarkdownScreenshotMeta {
  id: string;
  entryId: string;
  mimeType: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}

export type UnknownFrontMatter = Record<string, unknown>;

export interface MarkdownEntryDocument {
  entry: Entry;
  screenshots: MarkdownScreenshotMeta[];
  unknownFrontMatter: UnknownFrontMatter;
}

export type ParsedMarkdownEntry = MarkdownEntryDocument;

const ENTRY_FORMAT_VERSION = 1;
const STORAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const SECTION_FIELDS = [
  ["What I worked on", "solving"],
  ["Decision made", "decisions"],
  ["What went wrong / feels off", "wentWrong"],
  ["What I learned", "learned"],
  ["Next step", "nextStep"],
] as const;

const RESERVED_HEADINGS = new Set([
  ...SECTION_FIELDS.map(([heading]) => heading),
  "Screenshots",
]);

const RESERVED_FRONT_MATTER = new Set([
  "formatVersion",
  "id",
  "entryDate",
  "createdAt",
  "updatedAt",
  "optionalSections",
  "screenshots",
]);

type FrontMatter = Record<string, unknown>;

function requireRecord(value: unknown, label: string): FrontMatter {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a mapping.`);
  }
  return value as FrontMatter;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string") throw new Error(`${label} must be a string.`);
  return value;
}

function requireTimestamp(value: unknown, label: string): string {
  const timestamp = requireString(value, label);
  if (Number.isNaN(Date.parse(timestamp))) {
    throw new Error(`${label} must be an ISO timestamp.`);
  }
  return timestamp;
}

function requireInteger(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return value as number;
}

export function validateStorageId(id: string): void {
  if (!STORAGE_ID.test(id) || id === "." || id === "..") {
    throw new Error("Invalid storage id.");
  }
}

export function assetExtension(mimeType: string): string {
  const supported: Record<string, string> = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
  };
  const extension = supported[mimeType];
  if (!extension) {
    throw new Error(`Unsupported screenshot type: ${mimeType}`);
  }
  return extension;
}

export function screenshotAssetPath(
  screenshot: Pick<MarkdownScreenshotMeta, "id" | "mimeType">,
): string {
  validateStorageId(screenshot.id);
  return `assets/${screenshot.id}${assetExtension(screenshot.mimeType)}`;
}

function escapeSectionContent(value: string): string {
  return value
    .split("\n")
    .map((line) => {
      if (!line.startsWith("## ")) return line;
      return RESERVED_HEADINGS.has(line.slice(3)) ? `\\${line}` : line;
    })
    .join("\n");
}

function unescapeSectionContent(value: string): string {
  return value
    .split("\n")
    .map((line) => {
      if (!line.startsWith("\\## ")) return line;
      return RESERVED_HEADINGS.has(line.slice(4)) ? line.slice(1) : line;
    })
    .join("\n");
}

function escapeImageAlt(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("[", "\\[")
    .replaceAll("]", "\\]")
    .replaceAll("\n", " ");
}

function parseFrontMatter(source: string): {
  frontMatter: FrontMatter;
  body: string;
} {
  if (!source.startsWith("---\n")) {
    throw new Error("Entry Markdown must start with YAML front matter.");
  }
  const closing = source.indexOf("\n---", 4);
  if (closing < 0) throw new Error("Entry Markdown front matter is not closed.");

  const yamlSource = source.slice(4, closing);
  const document = parseDocument(yamlSource, { uniqueKeys: true });
  if (document.errors.length > 0) {
    throw new Error(`Invalid entry YAML: ${document.errors[0]!.message}`);
  }

  return {
    frontMatter: requireRecord(document.toJS(), "Entry front matter"),
    body: source.slice(closing + 4).replace(/^\r?\n/, ""),
  };
}

function parseSections(body: string): Map<string, string> {
  const values = new Map<string, string[]>();
  let current: string | undefined;

  for (const line of body.replaceAll("\r\n", "\n").split("\n")) {
    if (line.startsWith("## ") && RESERVED_HEADINGS.has(line.slice(3))) {
      current = line.slice(3);
      if (values.has(current)) throw new Error(`Duplicate Markdown section: ${current}.`);
      values.set(current, []);
      continue;
    }
    if (current) values.get(current)!.push(line);
  }

  for (const required of ["What I worked on", "Screenshots", "Next step"]) {
    if (!values.has(required)) throw new Error(`Missing Markdown section: ${required}.`);
  }

  const result = new Map<string, string>();
  for (const [heading, lines] of values) {
    if (lines[0] === "") lines.shift();
    while (lines.at(-1) === "") lines.pop();
    result.set(heading, unescapeSectionContent(lines.join("\n")));
  }
  return result;
}

function parseScreenshots(value: unknown, entryId: string): MarkdownScreenshotMeta[] {
  if (!Array.isArray(value)) throw new Error("screenshots must be a sequence.");
  const seen = new Set<string>();
  return value
    .map((item, index) => {
      const record = requireRecord(item, `screenshots[${index}]`);
      const id = requireString(record.id, `screenshots[${index}].id`);
      validateStorageId(id);
      if (seen.has(id)) throw new Error(`Duplicate screenshot id: ${id}.`);
      seen.add(id);
      const mimeType = requireString(
        record.mimeType,
        `screenshots[${index}].mimeType`,
      );
      const expectedPath = screenshotAssetPath({ id, mimeType });
      const file = requireString(record.file, `screenshots[${index}].file`);
      if (file !== expectedPath) {
        throw new Error(`Invalid screenshot asset path: ${file}.`);
      }
      return {
        id,
        entryId,
        mimeType,
        caption: requireString(record.caption, `screenshots[${index}].caption`),
        sortOrder: requireInteger(
          record.sortOrder,
          `screenshots[${index}].sortOrder`,
        ),
        createdAt: requireTimestamp(
          record.createdAt,
          `screenshots[${index}].createdAt`,
        ),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function parseEntryMarkdown(source: string): ParsedMarkdownEntry {
  const { frontMatter, body } = parseFrontMatter(source);
  if (frontMatter.formatVersion !== ENTRY_FORMAT_VERSION) {
    throw new Error(`Unsupported entry format version: ${String(frontMatter.formatVersion)}.`);
  }

  const id = requireString(frontMatter.id, "id");
  validateStorageId(id);
  const entryDate = requireString(frontMatter.entryDate, "entryDate");
  if (!DATE.test(entryDate)) throw new Error("entryDate must use YYYY-MM-DD.");
  const optional = requireRecord(frontMatter.optionalSections, "optionalSections");
  for (const key of ["decisions", "wentWrong", "learned"]) {
    if (typeof optional[key] !== "boolean") {
      throw new Error(`optionalSections.${key} must be a boolean.`);
    }
  }

  const sections = parseSections(body);
  const optionalValue = (key: string, heading: string) => {
    if (!optional[key]) return null;
    if (!sections.has(heading)) throw new Error(`Missing visible Markdown section: ${heading}.`);
    return sections.get(heading)!;
  };

  const unknownFrontMatter = Object.fromEntries(
    Object.entries(frontMatter).filter(([key]) => !RESERVED_FRONT_MATTER.has(key)),
  );

  return {
    entry: normalizeEntry({
      id,
      entryDate,
      solving: sections.get("What I worked on")!,
      decisions: optionalValue("decisions", "Decision made"),
      wentWrong: optionalValue("wentWrong", "What went wrong / feels off"),
      learned: optionalValue("learned", "What I learned"),
      nextStep: sections.get("Next step")!,
      createdAt: requireTimestamp(frontMatter.createdAt, "createdAt"),
      updatedAt: requireTimestamp(frontMatter.updatedAt, "updatedAt"),
    }),
    screenshots: parseScreenshots(frontMatter.screenshots, id),
    unknownFrontMatter,
  };
}

function section(heading: string, value: string): string {
  return `## ${heading}\n\n${escapeSectionContent(value)}`;
}

export function serializeEntryMarkdown(document: MarkdownEntryDocument): string {
  const entry = normalizeEntry(document.entry);
  validateStorageId(entry.id);
  const screenshots = [...document.screenshots].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
  );
  for (const screenshot of screenshots) {
    if (screenshot.entryId !== entry.id) {
      throw new Error(`Screenshot ${screenshot.id} belongs to another entry.`);
    }
  }

  const frontMatter: FrontMatter = {
    ...document.unknownFrontMatter,
    formatVersion: ENTRY_FORMAT_VERSION,
    id: entry.id,
    entryDate: entry.entryDate,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    optionalSections: {
      decisions: entry.decisions !== null,
      wentWrong: entry.wentWrong !== null,
      learned: entry.learned !== null,
    },
    screenshots: screenshots.map((screenshot) => ({
      id: screenshot.id,
      file: screenshotAssetPath(screenshot),
      mimeType: screenshot.mimeType,
      caption: screenshot.caption,
      sortOrder: screenshot.sortOrder,
      createdAt: screenshot.createdAt,
    })),
  };

  const body = [section("What I worked on", entry.solving)];
  const imageLinks = screenshots
    .map(
      (screenshot) =>
        `![${escapeImageAlt(screenshot.caption)}](${screenshotAssetPath(screenshot)})`,
    )
    .join("\n\n");
  body.push(section("Screenshots", imageLinks));
  if (entry.decisions !== null) body.push(section("Decision made", entry.decisions));
  if (entry.wentWrong !== null) {
    body.push(section("What went wrong / feels off", entry.wentWrong));
  }
  if (entry.learned !== null) body.push(section("What I learned", entry.learned));
  body.push(section("Next step", entry.nextStep));

  return `---\n${stringify(frontMatter).trimEnd()}\n---\n\n${body.join("\n\n")}\n`;
}
