import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import type { RepositoryBundle } from "@/lib/storage/repositories";
import { RepositoryProvider } from "@/lib/storage/repository-context";

import { DiaryTransfer } from "./diary-transfer";

function repositories(
  transfer: Partial<RepositoryBundle["transfer"]> = {},
): RepositoryBundle {
  return {
    entries: {} as RepositoryBundle["entries"],
    screenshots: {} as RepositoryBundle["screenshots"],
    transfer: {
      exportBundle: vi.fn(async () => new Blob(["zip"], { type: "application/zip" })),
      analyzeImport: vi.fn(async () => ({
        planToken: "plan-1",
        newEntryCount: 1,
        screenshotCount: 2,
        conflicts: [],
      })),
      applyImport: vi.fn(async () => ({
        imported: 1,
        replaced: 0,
        kept: 0,
        copied: 0,
      })),
      ...transfer,
    },
    healthcheck: async () => undefined,
    close: () => undefined,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("downloads the complete diary as a dated ZIP", async () => {
  const user = userEvent.setup();
  const createObjectURL = vi.fn(() => "blob:diary");
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  const repo = repositories();

  render(
    <RepositoryProvider repositories={repo}>
      <DiaryTransfer onImported={vi.fn()} />
    </RepositoryProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Export diary" }));

  await waitFor(() => expect(repo.transfer.exportBundle).toHaveBeenCalledOnce());
  expect(createObjectURL).toHaveBeenCalledOnce();
  expect(click).toHaveBeenCalledOnce();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:diary");
  expect(await screen.findByRole("status")).toHaveTextContent("Diary exported");
});

test("reviews conflicts, applies one choice to all, and confirms import", async () => {
  const user = userEvent.setup();
  const analyzeImport = vi.fn(async () => ({
    planToken: "plan-conflicts",
    newEntryCount: 1,
    screenshotCount: 3,
    conflicts: [
      { entryId: "entry-1", entryDate: "2026-07-16" },
      { entryId: "entry-2", entryDate: "2026-07-17" },
    ],
  }));
  const applyImport = vi.fn(async () => ({
    imported: 1,
    replaced: 2,
    kept: 0,
    copied: 0,
  }));
  const onImported = vi.fn();
  const repo = repositories({ analyzeImport, applyImport });
  render(
    <RepositoryProvider repositories={repo}>
      <DiaryTransfer onImported={onImported} />
    </RepositoryProvider>,
  );

  const file = new File(["zip"], "diary.zip", { type: "application/zip" });
  await user.upload(screen.getByLabelText("Import diary bundle"), file);

  expect(await screen.findByText("2 entries conflict with this diary")).toBeVisible();
  expect(screen.getByText("1 new entry and 3 screenshots are ready.")).toBeVisible();
  const confirm = screen.getByRole("button", { name: "Import diary" });
  expect(confirm).toBeDisabled();

  const replace = screen.getAllByRole("radio", { name: "Replace" });
  await user.click(replace[0]!);
  await user.click(
    screen.getByRole("checkbox", { name: "Apply to all conflicts" }),
  );
  expect(replace.every((radio) => (radio as HTMLInputElement).checked)).toBe(true);
  expect(screen.getByText(/replaces the existing entry and its screenshots/i)).toBeVisible();

  await user.click(confirm);

  await waitFor(() =>
    expect(applyImport).toHaveBeenCalledWith({
      planToken: "plan-conflicts",
      resolutions: { "entry-1": "replace", "entry-2": "replace" },
    }),
  );
  expect(onImported).toHaveBeenCalledOnce();
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Imported 1 new entry and replaced 2 entries",
  );
});

test("rejects a non-ZIP selection before upload and keeps errors accessible", async () => {
  const repo = repositories();
  render(
    <RepositoryProvider repositories={repo}>
      <DiaryTransfer onImported={vi.fn()} />
    </RepositoryProvider>,
  );

  fireEvent.change(screen.getByLabelText("Import diary bundle"), {
    target: {
      files: [new File(["text"], "entry.md", { type: "text/markdown" })],
    },
  });

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Choose a .zip diary bundle",
  );
  expect(repo.transfer.analyzeImport).not.toHaveBeenCalled();
});
