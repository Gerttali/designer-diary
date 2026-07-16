import { render, screen } from "@testing-library/react";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry, project } from "@/test/fixtures";

import { ProjectTimeline } from "./project-timeline";

test("shows only entries belonging to the selected project", async () => {
  const repositories = {
    projects: { get: async () => project() },
    entries: {
      listByProject: async () => [
        entry({ progressNarrative: "Profile progress", status: "completed" }),
      ],
    },
    screenshots: { listByEntry: async () => [] },
    close: () => undefined,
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
    screenshots: { listByEntry: async () => [] },
    close: () => undefined,
  } as unknown as RepositoryBundle;
  render(
    <RepositoryProvider repositories={repositories}>
      <ProjectTimeline projectId="missing" />
    </RepositoryProvider>,
  );

  expect(await screen.findByText("This project could not be found.")).toBeInTheDocument();
});
