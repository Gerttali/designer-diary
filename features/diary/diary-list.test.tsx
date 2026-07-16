import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Entry, Project } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project } from "@/test/fixtures";

import { DiaryList } from "./diary-list";

function repositoriesFor(projects: Project[], entries: Entry[]) {
  const remove = vi.fn(async () => undefined);
  return {
    remove,
    repositories: {
      projects: {
        list: async () => projects,
        get: async (id: string) => projects.find((item) => item.id === id),
      },
      entries: { listAll: async () => entries, remove },
      screenshots: { listByEntry: async () => [] },
      close: () => undefined,
    } as unknown as RepositoryBundle,
  };
}

test("shows newest entries first with project and draft status", async () => {
  const older = entry({ id: "older", entryDate: "2026-07-15", status: "draft", progressNarrative: "Older progress" });
  const newer = entry({ id: "newer", projectId: "project-2", entryDate: "2026-07-16", status: "completed", progressNarrative: "Newer progress", completedAt: "2026-07-16T18:00:00.000Z" });
  const { repositories } = repositoriesFor(
    [project(), project({ id: "project-2", name: "Design System" })],
    [older, newer],
  );
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("Newer progress")).toBeInTheDocument();
  expect(screen.getByText("Design System")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Continue entry" })).toHaveAttribute(
    "href",
    "/today?entry=older",
  );
  expect(document.body.textContent?.indexOf("Newer progress")).toBeLessThan(
    document.body.textContent?.indexOf("Older progress") ?? 0,
  );
});

test("confirms before deleting an entry and its screenshots", async () => {
  const user = userEvent.setup();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const { repositories, remove } = repositoriesFor([project()], [entry()]);
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  await user.click(await screen.findByRole("button", { name: "Delete entry" }));

  expect(window.confirm).toHaveBeenCalledWith(
    "Delete this entry and its screenshots? This cannot be undone.",
  );
  await waitFor(() => expect(remove).toHaveBeenCalledWith("entry-1"));
});

test("points an empty diary toward today's ritual", async () => {
  const { repositories } = repositoriesFor([], []);
  render(
    <RepositoryProvider repositories={repositories}>
      <DiaryList />
    </RepositoryProvider>,
  );

  expect(await screen.findByRole("link", { name: "Start today’s entry" })).toHaveAttribute(
    "href",
    "/today",
  );
});
