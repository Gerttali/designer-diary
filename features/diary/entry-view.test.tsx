import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { Entry } from "@/domain/models";
import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";
import { entry } from "@/test/fixtures";

import { EntryView } from "./entry-view";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function createRepositories(
  initial: Entry,
  overrides: Partial<RepositoryBundle> = {},
): RepositoryBundle {
  let current = initial;
  return {
    entries: {
      save: vi.fn(async (next) => {
        current = next;
      }),
      get: vi.fn(async () => current),
      listAll: vi.fn(async () => [current]),
      remove: vi.fn(async () => undefined),
    },
    screenshots: {
      save: vi.fn(async () => undefined),
      listByEntry: vi.fn(async () => []),
      remove: vi.fn(async () => undefined),
    },
    transfer: {
      exportBundle: vi.fn(async () => new Blob()),
      analyzeImport: vi.fn(),
      applyImport: vi.fn(),
    },
    healthcheck: async () => undefined,
    close: () => undefined,
    ...overrides,
  };
}

describe("EntryView", () => {
  beforeEach(() => {
    push.mockReset();
    vi.useRealTimers();
  });

  test("shows default sections only for a sparse draft", async () => {
    const draft = entry({
      solving: "",
      nextStep: "",
      decisions: null,
      wentWrong: null,
      learned: null,
    });

    render(
      <RepositoryProvider repositories={createRepositories(draft)}>
        <EntryView entryId="entry-1" />
      </RepositoryProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "What did you work on?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Next step" })).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "What did you work on?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Next step" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Date, 16 Jul 2026/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByLabelText("Add image")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit images" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Decision made" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /What went wrong/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /What did you learn/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  test("adds and removes an optional section", async () => {
    const user = userEvent.setup();
    const draft = entry({
      solving: "",
      decisions: null,
      wentWrong: null,
      learned: null,
    });
    const repositories = createRepositories(draft);

    render(
      <RepositoryProvider repositories={repositories}>
        <EntryView entryId="entry-1" />
      </RepositoryProvider>,
    );

    await screen.findByRole("heading", { name: "What did you work on?" });
    await user.click(screen.getByRole("button", { name: "+ Add optional section" }));
    await user.click(screen.getByRole("menuitem", { name: "Decision made" }));

    expect(screen.getByRole("heading", { name: "Decision made" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Decision made" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Section options" }));
    await user.click(screen.getByRole("menuitem", { name: "Remove section" }));

    expect(screen.queryByRole("heading", { name: "Decision made" })).not.toBeInTheDocument();
  });

  test("autosaves edits after a short debounce", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const draft = entry({ solving: "", decisions: null, wentWrong: null, learned: null });
    const repositories = createRepositories(draft);

    render(
      <RepositoryProvider repositories={repositories}>
        <EntryView entryId="entry-1" />
      </RepositoryProvider>,
    );

    const field = await screen.findByRole("textbox", {
      name: "What did you work on?",
    });
    await user.clear(field);
    await user.type(field, "Inline edit");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    await waitFor(() => {
      expect(repositories.entries.save).toHaveBeenCalled();
    });
    const saved = vi.mocked(repositories.entries.save).mock.calls.at(-1)?.[0];
    expect(saved?.solving).toBe("Inline edit");
  });

  test("shows sticky empty optional sections from storage", async () => {
    render(
      <RepositoryProvider
        repositories={createRepositories(
          entry({ solving: "Work", decisions: "", wentWrong: null, learned: null }),
        )}
      >
        <EntryView entryId="entry-1" />
      </RepositoryProvider>,
    );

    expect(await screen.findByRole("textbox", { name: "Decision made" })).toHaveValue(
      "",
    );
    expect(screen.queryByRole("heading", { name: /What went wrong/ })).not.toBeInTheDocument();
  });

  test("updates the date from the metadata control", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const draft = entry({ solving: "", decisions: null, wentWrong: null, learned: null });
    const repositories = createRepositories(draft);

    render(
      <RepositoryProvider repositories={repositories}>
        <EntryView entryId="entry-1" />
      </RepositoryProvider>,
    );

    await screen.findByRole("button", { name: /Date, 16 Jul 2026/ });
    const dateInput = document.querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;

    fireEvent.change(dateInput, { target: { value: "2026-07-19" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    await waitFor(() => {
      expect(repositories.entries.save).toHaveBeenCalled();
    });
    const saved = vi.mocked(repositories.entries.save).mock.calls.at(-1)?.[0];
    expect(saved?.entryDate).toBe("2026-07-19");
    expect(screen.getByRole("button", { name: /Date, 19 Jul 2026/ })).toBeInTheDocument();
  });
});
