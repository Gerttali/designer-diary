import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry } from "@/test/fixtures";

import { HomePage } from "./home-page";

function createRepositories(
  entries = [
    entry({
      id: "mon",
      entryDate: "2026-07-13",
      solving: "Monday sidebar cleanup",
      nextStep: "Ship overflow menu",
      updatedAt: "2026-07-13T10:00:00.000Z",
    }),
    entry({
      id: "wed",
      entryDate: "2026-07-15",
      solving: "Wednesday copy pass",
      nextStep: "Review with design",
      updatedAt: "2026-07-15T18:00:00.000Z",
    }),
    entry({
      id: "wed-later",
      entryDate: "2026-07-15",
      solving: "Later Wednesday note",
      nextStep: "Write follow-up",
      updatedAt: "2026-07-15T20:00:00.000Z",
    }),
  ],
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
      listByEntry: vi.fn(async () => []),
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

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 6, 19)); // Sunday Jul 19, 2026
});

afterEach(() => {
  vi.useRealTimers();
});

test("shows this week strip with Mon–Sun dates and entry summary", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  expect(await screen.findByRole("heading", { name: "This week" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Home" })).not.toBeInTheDocument();
  expect(screen.getByText("3 entries this week")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "New entry" })).toHaveAttribute("href", "/new");

  const strip = screen.getByRole("navigation", { name: "Week" });
  expect(within(strip).getByText("13")).toBeInTheDocument();
  expect(within(strip).getByText("19")).toBeInTheDocument();
  expect(within(strip).getAllByText(/^[MTWFS]$/)).toHaveLength(7);
});

test("marks days with entries and outlines today", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  await screen.findByRole("heading", { name: "This week" });

  expect(screen.getByRole("link", { name: /Monday 13/i })).toHaveAttribute(
    "data-has-entry",
    "true",
  );
  expect(screen.getByRole("link", { name: /Wednesday 15/i })).toHaveAttribute(
    "data-has-entry",
    "true",
  );
  expect(screen.getByLabelText(/Sunday 19/i)).toHaveAttribute("data-today", "true");
});

test("entry days open the latest entry; empty today opens new; other empty days stay inert", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  await screen.findByRole("heading", { name: "This week" });

  expect(screen.getByRole("link", { name: /Wednesday 15/i })).toHaveAttribute(
    "href",
    "/diary/wed-later",
  );
  expect(screen.getByRole("link", { name: /Sunday 19/i })).toHaveAttribute("href", "/new");
  expect(screen.queryByRole("link", { name: /Tuesday 14/i })).not.toBeInTheDocument();
  expect(screen.getByLabelText(/Tuesday 14/i).tagName).toBe("SPAN");
});

test("lists this week’s entries newest first with diary archive rows", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  expect(await screen.findByRole("heading", { name: "Weekly progress" })).toBeInTheDocument();

  const rows = screen.getAllByRole("link").filter((el) =>
    el.classList.contains("diary-archive__row"),
  );
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveAttribute("href", "/diary/wed-later");
  expect(rows[0]).toHaveTextContent(/Later Wednesday note/);
  expect(rows[2]).toHaveAttribute("href", "/diary/mon");
});
test("continue block resumes the latest entry", async () => {
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  const card = await screen.findByRole("region", { name: "Continue where you left off" });
  expect(within(card).getByText("Later Wednesday note")).toBeInTheDocument();
  expect(within(card).getByText("15 Jul")).toBeInTheDocument();
  expect(within(card).queryByText("Write follow-up")).not.toBeInTheDocument();
  expect(within(card).getByRole("link", { name: /Continue/i })).toHaveAttribute(
    "href",
    "/diary/wed-later",
  );
});

test("previous and next week navigation updates the strip", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(
    <RepositoryProvider repositories={createRepositories()}>
      <HomePage />
    </RepositoryProvider>,
  );

  await screen.findByRole("heading", { name: "This week" });
  await user.click(screen.getByRole("button", { name: "Previous week" }));

  const strip = screen.getByRole("navigation", { name: "Week" });
  expect(within(strip).getByText("6")).toBeInTheDocument();
  expect(within(strip).getByText("12")).toBeInTheDocument();
  expect(screen.getByText("0 entries this week")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Next week" }));
  expect(within(strip).getByText("13")).toBeInTheDocument();
});

test("hides blank drafts from the week view", async () => {
  const blank = entry({
    id: "blank",
    entryDate: "2026-07-14",
    solving: "",
    nextStep: "",
    decisions: null,
    wentWrong: null,
    learned: null,
  });

  render(
    <RepositoryProvider repositories={createRepositories([blank])}>
      <HomePage />
    </RepositoryProvider>,
  );

  await screen.findByRole("heading", { name: "This week" });
  expect(screen.getByText("0 entries this week")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Tuesday 14/i })).not.toBeInTheDocument();
});
