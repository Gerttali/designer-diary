import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { DiaryScreenshot, Entry, Project } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project } from "@/test/fixtures";

import { TodayRitual } from "./today-ritual";

const { replaceRoute } = vi.hoisted(() => ({ replaceRoute: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceRoute }),
}));

function createRepositories(initialEntries: Entry[] = []) {
  const entries = [...initialEntries];
  const screenshots: DiaryScreenshot[] = [];
  const projects: Project[] = [project()];

  const repositories: RepositoryBundle = {
    projects: {
      save: async () => undefined,
      get: async (id) => projects.find((item) => item.id === id),
      list: async () => projects,
      archive: async () => undefined,
      remove: async () => undefined,
    },
    entries: {
      save: async (value) => {
        const index = entries.findIndex((item) => item.id === value.id);
        if (index >= 0) entries[index] = value;
        else entries.push(value);
      },
      get: async (id) => entries.find((item) => item.id === id),
      listAll: async () => entries,
      listByProject: async (projectId) =>
        entries.filter((item) => item.projectId === projectId),
      remove: async () => undefined,
    },
    screenshots: {
      save: async (value) => {
        screenshots.push(value);
      },
      listByEntry: async (entryId) =>
        screenshots.filter((item) => item.entryId === entryId),
      remove: async () => undefined,
    },
    healthcheck: async () => undefined,
    deleteProject: async () => undefined,
    close: () => undefined,
  };

  return { entries, repositories };
}

test("completes the Capture, Reflect, and Close ritual", async () => {
  const user = userEvent.setup();
  replaceRoute.mockClear();
  const { entries, repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <TodayRitual />
    </RepositoryProvider>,
  );

  await user.selectOptions(await screen.findByLabelText("Project"), "project-1");
  await user.type(
    screen.getByLabelText("What moved forward?"),
    "Improved profile and group navigation.",
  );
  await user.click(screen.getByRole("button", { name: "Continue to reflect" }));
  await user.type(
    screen.getByLabelText("Progress narrative"),
    "Built coherence across profile, groups, and navigation.",
  );
  await user.type(
    screen.getByLabelText("Product impact"),
    "Identity and group management now feel production-ready.",
  );
  await user.type(screen.getByLabelText("Next step"), "Finish responsive polish.");
  await user.click(screen.getByRole("button", { name: "Review proof" }));

  expect(
    screen.getByText("Built coherence across profile, groups, and navigation."),
  ).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Complete today’s proof" }));

  await waitFor(() => expect(entries.at(-1)?.status).toBe("completed"));
  expect(replaceRoute).toHaveBeenCalledWith(
    expect.stringMatching(/^\/today\?entry=/),
  );
  expect(screen.getByText("Today’s proof is complete.")).toBeInTheDocument();
});

test("loads and updates an existing completed entry without replacing its identity", async () => {
  const user = userEvent.setup();
  const original = entry({
    id: "existing-entry",
    status: "completed",
    roughNotes: "Existing notes",
    progressNarrative: "Existing narrative",
    completedAt: "2026-07-16T18:30:00.000Z",
  });
  const { entries, repositories } = createRepositories([original]);
  render(
    <RepositoryProvider repositories={repositories}>
      <TodayRitual entryId="existing-entry" />
    </RepositoryProvider>,
  );

  expect(await screen.findByDisplayValue("Existing notes")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue to reflect" }));
  const narrative = screen.getByLabelText("Progress narrative");
  await user.clear(narrative);
  await user.type(narrative, "Updated narrative");
  await user.click(screen.getByRole("button", { name: "Review proof" }));
  await user.click(screen.getByRole("button", { name: "Complete today’s proof" }));

  await waitFor(() => expect(entries[0].progressNarrative).toBe("Updated narrative"));
  expect(entries[0].id).toBe(original.id);
  expect(entries[0].createdAt).toBe(original.createdAt);
});
