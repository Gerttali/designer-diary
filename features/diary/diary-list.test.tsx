import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, screenshot } from "@/test/fixtures";

import { DiaryList } from "./diary-list";

function createRepositories(
  entries = [entry()],
  shotsByEntry: Record<string, ReturnType<typeof screenshot>[]> = {},
): RepositoryBundle {
  return {
    entries: {
      save: vi.fn(async () => undefined),
      get: vi.fn(async () => undefined),
      listAll: vi.fn(async () => entries),
      remove: vi.fn(async () => undefined),
    },
    screenshots: {
      save: vi.fn(async () => undefined),
      listByEntry: vi.fn(async (entryId: string) => shotsByEntry[entryId] ?? []),
      remove: vi.fn(async () => undefined),
    },
    transfer: {
      exportBundle: vi.fn(async () => new Blob()),
      analyzeImport: vi.fn(),
      applyImport: vi.fn(),
    },
    healthcheck: async () => undefined,
    close: () => undefined,
  };
}

test("lists entries as full-width archive rows linked into the reading view", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <DiaryList />
    </RepositoryProvider>,
  );

  const link = await screen.findByRole("link", {
    name: /The group sidebar had turned into a management surface/,
  });
  expect(link).toHaveAttribute("href", "/diary/entry-1");
  expect(link).toHaveClass("diary-archive__row");
});

test("groups entries by month with a document-style heading", async () => {
  render(
    <RepositoryProvider
      repositories={createRepositories([
        entry({ id: "july", entryDate: "2026-07-16" }),
        entry({
          id: "june",
          entryDate: "2026-06-02",
          solving: "Shipping the week strip without clutter.",
        }),
      ])}
    >
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(screen.queryByRole("heading", { name: "Diary" })).not.toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "July 2026" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "June 2026" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "+ New entry" })).toHaveAttribute("href", "/new");
});

test("shows an optional image count when screenshots exist", async () => {
  render(
    <RepositoryProvider
      repositories={createRepositories([entry()], {
        "entry-1": [
          screenshot({ id: "shot-1" }),
          screenshot({ id: "shot-2", sortOrder: 1 }),
        ],
      })}
    >
      <DiaryList />
    </RepositoryProvider>,
  );

  const link = await screen.findByRole("link", {
    name: /The group sidebar had turned into a management surface/,
  });
  expect(within(link).getByLabelText("2 images")).toBeInTheDocument();
  expect(within(link).getByText("2")).toBeInTheDocument();
});

test("shows an empty state when there are no entries", async () => {
  render(
    <RepositoryProvider repositories={createRepositories([])}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("Your diary is empty")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Write today’s entry" })).toHaveAttribute(
    "href",
    "/new",
  );
});

test("hides untouched blank drafts from the list", async () => {
  const blank = entry({
    id: "blank",
    solving: "",
    nextStep: "",
    decisions: null,
    wentWrong: null,
    learned: null,
  });
  const withIntent = entry({
    id: "intent",
    solving: "",
    decisions: "",
    wentWrong: null,
    learned: null,
  });

  render(
    <RepositoryProvider repositories={createRepositories([blank, withIntent])}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByRole("link", { name: /Untitled entry/ })).toHaveAttribute(
    "href",
    "/diary/intent",
  );
  expect(screen.queryByRole("link", { name: /\/diary\/blank/ })).not.toBeInTheDocument();
});

test("does not offer delete or edit actions on the archive list", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <DiaryList />
    </RepositoryProvider>,
  );

  await screen.findByRole("link", {
    name: /The group sidebar had turned into a management surface/,
  });
  expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
});
