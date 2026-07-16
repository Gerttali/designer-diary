import { render, screen } from "@testing-library/react";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { project } from "@/test/fixtures";

import { AppShell } from "./app-shell";

test("offers core navigation and active named projects", async () => {
  const repositories = {
    projects: { list: async () => [project()] },
    close: () => undefined,
  } as RepositoryBundle;

  render(
    <RepositoryProvider repositories={repositories}>
      <AppShell>Content</AppShell>
    </RepositoryProvider>,
  );

  expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/today");
  expect(screen.getByRole("link", { name: "Diary" })).toHaveAttribute("href", "/diary");
  expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  expect(await screen.findByRole("link", { name: "Profile & Groups" })).toHaveAttribute(
    "href",
    "/projects/project-1",
  );
});
