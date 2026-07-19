import { describe, expect, it } from "vitest";

import {
  createBlankEntry,
  hasContent,
  hasUserIntent,
  normalizeEntry,
  OPTIONAL_SECTIONS,
} from "./entry-rules";
import { entry, screenshot } from "@/test/fixtures";

const blankFields = {
  solving: "",
  wentWrong: null,
  decisions: null,
  learned: null,
  nextStep: "",
};

describe("hasContent", () => {
  it("rejects whitespace-only text and no screenshots", () => {
    expect(
      hasContent(
        {
          ...blankFields,
          solving: "   ",
          nextStep: "\n\t",
        },
        [],
      ),
    ).toBe(false);
  });

  it("rejects an entirely empty entry", () => {
    expect(hasContent(blankFields, [])).toBe(false);
  });

  it("accepts solving-only content", () => {
    expect(hasContent({ ...blankFields, solving: "Sidebar cleanup" }, [])).toBe(true);
  });

  it("accepts optional-field text as content", () => {
    expect(
      hasContent({ ...blankFields, decisions: "Ship without the modal" }, []),
    ).toBe(true);
  });

  it("ignores null optional fields", () => {
    expect(hasContent(blankFields, [])).toBe(false);
  });

  it("treats an empty optional section as no content", () => {
    expect(hasContent({ ...blankFields, decisions: "" }, [])).toBe(false);
  });

  it("accepts screenshot-only content", () => {
    expect(hasContent(blankFields, [screenshot()])).toBe(true);
  });
});

describe("hasUserIntent", () => {
  it("is false for an untouched blank draft", () => {
    expect(hasUserIntent(blankFields, [])).toBe(false);
  });

  it("is true when an optional section was added even if empty", () => {
    expect(hasUserIntent({ ...blankFields, decisions: "" }, [])).toBe(true);
  });

  it("is true when there is text content", () => {
    expect(hasUserIntent({ ...blankFields, solving: "Work" }, [])).toBe(true);
  });

  it("is true when there are screenshots", () => {
    expect(hasUserIntent(blankFields, [screenshot()])).toBe(true);
  });
});

describe("normalizeEntry", () => {
  it("coerces missing always-present fields to empty strings", () => {
    const normalized = normalizeEntry({
      id: "e1",
      entryDate: "2026-07-19",
      createdAt: "2026-07-19T10:00:00.000Z",
      updatedAt: "2026-07-19T10:00:00.000Z",
    });
    expect(normalized.solving).toBe("");
    expect(normalized.nextStep).toBe("");
  });

  it("keeps sticky empty optional sections as empty strings", () => {
    const normalized = normalizeEntry({
      id: "e1",
      entryDate: "2026-07-19",
      solving: "",
      nextStep: "",
      decisions: "",
      wentWrong: null,
      learned: null,
      createdAt: "2026-07-19T10:00:00.000Z",
      updatedAt: "2026-07-19T10:00:00.000Z",
    });
    expect(normalized.decisions).toBe("");
    expect(normalized.wentWrong).toBeNull();
  });

  it("migrates legacy empty optional strings to null", () => {
    const normalized = normalizeEntry(
      {
        id: "e1",
        entryDate: "2026-07-19",
        solving: "Work",
        wentWrong: "",
        decisions: "",
        learned: "",
        nextStep: "",
        createdAt: "2026-07-19T10:00:00.000Z",
        updatedAt: "2026-07-19T10:00:00.000Z",
      },
      { legacy: true },
    );
    expect(normalized.decisions).toBeNull();
    expect(normalized.wentWrong).toBeNull();
    expect(normalized.learned).toBeNull();
    expect(normalized.solving).toBe("Work");
  });

  it("preserves legacy optional content", () => {
    const normalized = normalizeEntry(
      {
        id: "e1",
        entryDate: "2026-07-19",
        solving: "",
        wentWrong: "",
        decisions: "Ship it",
        learned: "",
        nextStep: "",
        createdAt: "2026-07-19T10:00:00.000Z",
        updatedAt: "2026-07-19T10:00:00.000Z",
      },
      { legacy: true },
    );
    expect(normalized.decisions).toBe("Ship it");
    expect(normalized.wentWrong).toBeNull();
  });
});

describe("createBlankEntry", () => {
  it("starts with default sections only", () => {
    const draft = createBlankEntry();
    expect(draft.solving).toBe("");
    expect(draft.nextStep).toBe("");
    expect(draft.decisions).toBeNull();
    expect(draft.wentWrong).toBeNull();
    expect(draft.learned).toBeNull();
    expect(draft.entryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(hasUserIntent(draft, [])).toBe(false);
  });
});

describe("OPTIONAL_SECTIONS", () => {
  it("lists the three opt-in reflection sections", () => {
    expect(OPTIONAL_SECTIONS.map((section) => section.key)).toEqual([
      "decisions",
      "wentWrong",
      "learned",
    ]);
  });
});

describe("fixture shape", () => {
  it("uses null for unused optional sections", () => {
    expect(entry().decisions).toBeNull();
    expect(entry().wentWrong).toBeNull();
    expect(entry().learned).toBeNull();
  });
});
