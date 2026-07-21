import { StrictMode } from "react";

import { render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";

import NewEntryPage from "./page";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

test("reuses one draft identity when Strict Mode repeats the creation effect", async () => {
  const savedIds: string[] = [];
  const repositories: RepositoryBundle = {
    entries: {
      save: vi.fn(async (entry) => {
        savedIds.push(entry.id);
      }),
      get: vi.fn(),
      listAll: vi.fn(),
      remove: vi.fn(),
    },
    screenshots: {} as RepositoryBundle["screenshots"],
    transfer: {} as RepositoryBundle["transfer"],
    healthcheck: vi.fn(),
    close: vi.fn(),
  };

  render(
    <StrictMode>
      <RepositoryProvider repositories={repositories}>
        <NewEntryPage />
      </RepositoryProvider>
    </StrictMode>,
  );

  await waitFor(() => expect(savedIds.length).toBeGreaterThanOrEqual(2));
  expect(new Set(savedIds).size).toBe(1);
});
