import { render, screen } from "@testing-library/react";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project, topic } from "@/test/fixtures";

import { ProjectTimeline } from "./project-timeline";

test("shows only topics belonging to the selected project's entries", async () => {
  const repositories = {
    projects: { get: async () => project() },
    entries: { listByProject: async () => [entry()] },
    topics: { listByEntry: async () => [topic({ title: "Profile progress" })] },
  } as unknown as RepositoryBundle;
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectTimeline projectId="project-1" />
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("heading", { name: "Profile & Groups" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Profile progress")).toBeInTheDocument();
  expect(screen.getByText("1 progress entry")).toBeInTheDocument();
});

test("renders a not-found state for an unknown project", async () => {
  const repositories = {
    projects: { get: async () => undefined },
    entries: { listByProject: async () => [] },
    topics: { listByEntry: async () => [] },
  } as unknown as RepositoryBundle;
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectTimeline projectId="missing" />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("This project could not be found.")).toBeInTheDocument();
});
