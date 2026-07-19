import { expect, test } from "@playwright/test";

test("creates, edits inline, and revisits a diary entry", async ({ page }) => {
  await page.goto("/new");
  await expect(page).toHaveURL(/\/diary\/.+/);

  await page.getByLabel("What did you work on?").fill(
    "The group sidebar had turned into a management surface.",
  );
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "Decision made" }).click();
  await page.getByLabel("Decision made").fill("Collapse management into overflow.");
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "What went wrong / feels off" }).click();
  await page.getByLabel("What went wrong / feels off").fill("Too many competing actions.");
  await page.getByRole("button", { name: "+ Add optional section" }).click();
  await page.getByRole("menuitem", { name: "What I learned" }).click();
  await page.getByLabel("What I learned").fill("One primary action per surface.");
  await page.getByLabel("Next step").fill("Prototype the overflow menu.");

  await page.getByLabel("Add image").setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByPlaceholder("Add a caption…")).toBeVisible();

  await expect(page.getByText("Saving…")).toBeHidden({ timeout: 10000 });
  await expect(page.getByText("Saved")).toBeVisible({ timeout: 5000 });
  await expect(page.getByLabel("What did you work on?")).toHaveValue(
    "The group sidebar had turned into a management surface.",
  );
  await expect(page.getByRole("img", { name: "Diary screenshot" })).toBeVisible();

  // Let the final autosave settle before reload.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByLabel("What did you work on?")).toHaveValue(
    "The group sidebar had turned into a management surface.",
  );
  await expect(page.getByLabel("Decision made")).toHaveValue(
    "Collapse management into overflow.",
  );

  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(
    page.getByRole("link", {
      name: /The group sidebar had turned into a management surface/,
    }).first(),
  ).toBeVisible();
});
