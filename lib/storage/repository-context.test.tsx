import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RepositoryBundle } from "./repositories";
import {
  RepositoryProvider,
  StorageGuard,
  useRepositories,
} from "./repository-context";
import { StrictMode } from "react";

const repositoryBundle = (
  healthcheck: RepositoryBundle["healthcheck"] = async () => undefined,
): RepositoryBundle => ({
  projects: {} as RepositoryBundle["projects"],
  entries: {} as RepositoryBundle["entries"],
  topics: {} as RepositoryBundle["topics"],
  screenshots: {} as RepositoryBundle["screenshots"],
  healthcheck,
  deleteProject: async () => undefined,
  close: () => undefined,
});

function Consumer() {
  useRepositories();
  return <p>Repository ready</p>;
}

test("provides repositories to feature components", () => {
  render(
    <RepositoryProvider repositories={repositoryBundle()}>
      <Consumer />
    </RepositoryProvider>,
  );

  expect(screen.getByText("Repository ready")).toBeInTheDocument();
});

test("blocks editable content when browser storage is unavailable", async () => {
  const user = userEvent.setup();
  let attempts = 0;
  const repositories = repositoryBundle(async () => {
    attempts += 1;
    throw new Error("blocked");
  });

  render(
    <RepositoryProvider repositories={repositories}>
      <StorageGuard>
        <button type="button">Edit diary</button>
      </StorageGuard>
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("heading", {
      name: "Designer Diary needs browser storage",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Edit diary" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(attempts).toBe(2));
});

test("opens default browser storage during Strict Mode effect replay", async () => {
  render(
    <StrictMode>
      <RepositoryProvider>
        <StorageGuard>
          <button type="button">Edit diary</button>
        </StorageGuard>
      </RepositoryProvider>
    </StrictMode>,
  );

  expect(
    await screen.findByRole("button", { name: "Edit diary" }),
  ).toBeInTheDocument();
});
