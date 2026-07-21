import { expect, test } from "vitest";

import { entry } from "@/test/fixtures";

import {
  assetExtension,
  parseEntryMarkdown,
  serializeEntryMarkdown,
  validateStorageId,
  type MarkdownEntryDocument,
} from "./markdown-entry";

const document = (
  overrides: Partial<MarkdownEntryDocument> = {},
): MarkdownEntryDocument => ({
  entry: entry({
    solving: "Line one\n\nLine two",
    decisions: "",
    learned: "Keep it small",
    nextStep: "Ship it",
  }),
  screenshots: [
    {
      id: "screenshot-1",
      entryId: "entry-1",
      mimeType: "image/png",
      caption: "Nav: revised [desktop]",
      sortOrder: 0,
      createdAt: "2026-07-16T18:10:00.000Z",
    },
  ],
  unknownFrontMatter: {
    pluginData: { nested: ["one", "two"], enabled: true },
  },
  ...overrides,
});

test("round-trips fields, optional visibility, screenshots, and unknown YAML", () => {
  const original = document();

  const parsed = parseEntryMarkdown(serializeEntryMarkdown(original));

  expect(parsed).toEqual(original);
  expect(parsed.entry.decisions).toBe("");
  expect(parsed.entry.wentWrong).toBeNull();
});

test("writes standard relative Markdown image links in screenshot order", () => {
  const markdown = serializeEntryMarkdown(
    document({
      screenshots: [
        {
          ...document().screenshots[0]!,
          id: "second",
          sortOrder: 1,
          caption: "Second",
        },
        {
          ...document().screenshots[0]!,
          id: "first",
          sortOrder: 0,
          caption: "First [draft]",
        },
      ],
    }),
  );

  expect(markdown).toContain("![First \\[draft\\]](assets/first.png)");
  expect(markdown.indexOf("assets/first.png")).toBeLessThan(
    markdown.lastIndexOf("assets/second.png"),
  );
});

test("escapes reserved section headings inside user-authored text", () => {
  const original = document({
    entry: entry({
      solving: "Exploration\n\n## Next step\n\nThis is still exploration.",
      nextStep: "Actual next step",
    }),
  });

  expect(parseEntryMarkdown(serializeEntryMarkdown(original)).entry).toEqual(
    original.entry,
  );
});

test("rejects unsafe storage IDs and asset paths", () => {
  expect(() => validateStorageId("../entry")).toThrow(/invalid storage id/i);
  expect(() => validateStorageId("entry/child")).toThrow(/invalid storage id/i);

  const markdown = serializeEntryMarkdown(document()).replace(
    "assets/screenshot-1.png",
    "../secret.png",
  );
  expect(() => parseEntryMarkdown(markdown)).toThrow(/asset path/i);
});

test("maps only supported image MIME types to stable extensions", () => {
  expect(assetExtension("image/png")).toBe(".png");
  expect(assetExtension("image/jpeg")).toBe(".jpg");
  expect(assetExtension("image/webp")).toBe(".webp");
  expect(assetExtension("image/gif")).toBe(".gif");
  expect(() => assetExtension("image/svg+xml")).toThrow(/unsupported screenshot/i);
});
