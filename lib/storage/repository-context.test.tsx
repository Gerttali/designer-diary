import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { RepositoryBundle } from "./repositories";
import {
  RepositoryProvider,
  StorageGuard,
  useRepositories,
} from "./repository-context";

const repositoryBundle = (
  healthcheck: RepositoryBundle["healthcheck"] = async () => undefined,
): RepositoryBundle => ({
  entries: {} as RepositoryBundle["entries"],
  screenshots: {} as RepositoryBundle["screenshots"],
  transfer: {} as RepositoryBundle["transfer"],
  healthcheck,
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

test("blocks editable content when local storage is unavailable", async () => {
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
      name: "Dev Diary needs local storage",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Edit diary" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(attempts).toBe(2));
});

test("renders children once healthcheck passes", async () => {
  render(
    <RepositoryProvider repositories={repositoryBundle()}>
      <StorageGuard>
        <button type="button">Edit diary</button>
      </StorageGuard>
    </RepositoryProvider>,
  );

  expect(
    await screen.findByRole("button", { name: "Edit diary" }),
  ).toBeInTheDocument();
});
