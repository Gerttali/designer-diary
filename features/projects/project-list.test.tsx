import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Entry, Project } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project } from "@/test/fixtures";

import { ProjectList } from "./project-list";

function createRepositories(initialProjects: Project[] = [], entries: Entry[] = []) {
  const projects = [...initialProjects];
  const deleteProject = vi.fn(async (id: string) => {
    const index = projects.findIndex((item) => item.id === id);
    if (index >= 0) projects.splice(index, 1);
  });

  const repositories: RepositoryBundle = {
    projects: {
      save: async (value) => {
        const index = projects.findIndex((item) => item.id === value.id);
        if (index >= 0) projects[index] = value;
        else projects.push(value);
      },
      get: async (id) => projects.find((item) => item.id === id),
      list: async () => projects.filter((item) => !item.archivedAt),
      archive: async (id, archivedAt) => {
        const item = projects.find((project) => project.id === id);
        if (item) item.archivedAt = archivedAt;
      },
      remove: async () => undefined,
    },
    entries: {
      save: async () => undefined,
      get: async () => undefined,
      listAll: async () => entries,
      listByProject: async (projectId) =>
        entries.filter((item) => item.projectId === projectId),
      remove: async () => undefined,
    },
    topics: {
      save: async () => undefined,
      get: async () => undefined,
      listByEntry: async () => [],
      remove: async () => undefined,
    },
    screenshots: {
      save: async () => undefined,
      listByTopic: async () => [],
      remove: async () => undefined,
    },
    healthcheck: async () => undefined,
    deleteProject,
    close: () => undefined,
  };

  return { repositories, deleteProject };
}

test("creates the first named project from the empty state", async () => {
  const user = userEvent.setup();
  const { repositories } = createRepositories();
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectList />
    </RepositoryProvider>,
  );

  await user.click(
    await screen.findByRole("button", { name: "Create your first project" }),
  );
  await user.type(screen.getByLabelText("Project name"), "Profile & Groups");
  await user.click(screen.getByRole("button", { name: "Create project" }));

  expect(
    await screen.findByRole("heading", { name: "Profile & Groups" }),
  ).toBeInTheDocument();
});

test("archives a project after confirmation", async () => {
  const user = userEvent.setup();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const { repositories } = createRepositories([project()]);
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectList />
    </RepositoryProvider>,
  );

  await user.click(await screen.findByRole("button", { name: "Archive Profile & Groups" }));

  await waitFor(() =>
    expect(screen.queryByRole("heading", { name: "Profile & Groups" })).not.toBeInTheDocument(),
  );
});

test("describes the exact impact before deleting a project", async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const { repositories, deleteProject } = createRepositories(
    [project()],
    [entry(), entry({ id: "entry-2" })],
  );
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectList />
    </RepositoryProvider>,
  );

  await user.click(await screen.findByRole("button", { name: "Delete Profile & Groups" }));

  expect(confirm).toHaveBeenCalledWith(
    "Delete Profile & Groups and its 2 entries? This cannot be undone.",
  );
  expect(deleteProject).toHaveBeenCalledWith("project-1");
});
