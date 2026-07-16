import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Entry, Project } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project, topic } from "@/test/fixtures";

import { DiaryList } from "./diary-list";

function repositoriesFor(
  projects: Project[],
  entries: Entry[],
  topicsByEntry: Record<string, ReturnType<typeof topic>[]> = {},
) {
  const remove = vi.fn(async () => undefined);
  return {
    remove,
    repositories: {
      projects: {
        list: async () => projects,
        get: async (id: string) => projects.find((item) => item.id === id),
      },
      entries: { listAll: async () => entries, remove },
      topics: {
        listByEntry: async (entryId: string) => topicsByEntry[entryId] ?? [],
      },
    } as unknown as RepositoryBundle,
  };
}

test("shows newest entries first with project and topic titles", async () => {
  const older = entry({ id: "older", entryDate: "2026-07-15" });
  const newer = entry({ id: "newer", projectId: "project-2", entryDate: "2026-07-16" });
  const { repositories } = repositoriesFor(
    [project(), project({ id: "project-2", name: "Design System" })],
    [older, newer],
    {
      older: [topic({ id: "older-topic", entryId: "older", title: "Older topic" })],
      newer: [topic({ id: "newer-topic", entryId: "newer", title: "Newer topic" })],
    },
  );
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("Newer topic")).toBeInTheDocument();
  expect(screen.getByText("Design System")).toBeInTheDocument();
  expect(document.body.textContent?.indexOf("Newer topic")).toBeLessThan(
    document.body.textContent?.indexOf("Older topic") ?? 0,
  );
});

test("confirms before deleting a day and its topics", async () => {
  const user = userEvent.setup();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const { repositories, remove } = repositoriesFor([project()], [entry()], {
    "entry-1": [topic()],
  });
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  await user.click(await screen.findByRole("button", { name: "Delete entry" }));

  expect(window.confirm).toHaveBeenCalledWith(
    "Delete this day and its topics? This cannot be undone.",
  );
  await waitFor(() => expect(remove).toHaveBeenCalledWith("entry-1"));
});

test("points an empty diary toward today's entry", async () => {
  const { repositories } = repositoriesFor([], []);
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("link", { name: "Start today’s entry" }),
  ).toHaveAttribute("href", "/today");
});
