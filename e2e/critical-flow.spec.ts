import { readFile, rm } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "@playwright/test";

test.beforeAll(async () => {
  await rm(path.join(process.cwd(), "data"), { recursive: true, force: true });
});

test("exports and restores a complete Markdown diary bundle", async ({ page }) => {
  await page.goto("/new");
  await expect(page).toHaveURL(/\/diary\/.+/);

  await page.getByRole("textbox", { name: "What did you work on?" }).fill(
    "The group sidebar had turned into a management surface.",
  );
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "Decision made" }).click();
  await page
    .getByRole("textbox", { name: "Decision made" })
    .fill("Collapse management into overflow.");
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "What went wrong / feels off" }).click();
  await page
    .getByRole("textbox", { name: "What went wrong / feels off" })
    .fill("Too many competing actions.");
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "What I learned" }).click();
  await page
    .getByRole("textbox", { name: "Next step" })
    .fill("Prototype the overflow menu.");

  await page.getByRole("button", { name: "Add image" }).setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByPlaceholder("Add a caption…")).toBeVisible();
  await page.getByPlaceholder("Add a caption…").fill("Portable navigation evidence");

  await expect(page.getByText("Saving…")).toBeHidden({ timeout: 10000 });
  await expect(page.getByText("Saved")).toBeVisible({ timeout: 5000 });
  await expect(
    page.getByRole("textbox", { name: "What did you work on?" }),
  ).toHaveValue(
    "The group sidebar had turned into a management surface.",
  );
  await expect(
    page.getByRole("img", { name: "Portable navigation evidence" }),
  ).toBeVisible();

  // Let the final autosave settle before reload.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "What did you work on?" }),
  ).toHaveValue(
    "The group sidebar had turned into a management surface.",
  );
  await expect(page.getByRole("textbox", { name: "Decision made" })).toHaveValue(
    "Collapse management into overflow.",
  );
  await expect(page.getByRole("textbox", { name: "What I learned" })).toHaveValue(
    "",
  );

  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/diary$/);
  const entryLink = page
    .getByRole("link", {
      name: /The group sidebar had turned into a management surface/,
    })
    .first();
  await expect(entryLink).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export diary" }).click();
  const download = await downloadPromise;
  const bundlePath = await download.path();
  expect(bundlePath).toBeTruthy();

  await entryLink.click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(page.getByText("Your diary is empty")).toBeVisible();

  await page.getByLabel("Import diary bundle").setInputFiles({
    name: download.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(bundlePath!),
  });
  await expect(page.getByRole("heading", { name: "Ready to import" })).toBeVisible();
  await page.getByRole("button", { name: "Import diary", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Imported 1 new entry");

  const restoredLink = page.getByRole("link", {
    name: /The group sidebar had turned into a management surface/,
  });
  await expect(restoredLink).toBeVisible();
  await restoredLink.click();
  await expect(
    page.getByRole("textbox", { name: "What did you work on?" }),
  ).toHaveValue(
    "The group sidebar had turned into a management surface.",
  );
  await expect(page.getByRole("textbox", { name: "Decision made" })).toHaveValue(
    "Collapse management into overflow.",
  );
  await expect(page.getByRole("textbox", { name: "What I learned" })).toHaveValue(
    "",
  );
  await expect(
    page.getByRole("img", { name: "Portable navigation evidence" }),
  ).toBeVisible();
  await expect(page.getByPlaceholder("Add a caption…")).toHaveValue(
    "Portable navigation evidence",
  );
});
