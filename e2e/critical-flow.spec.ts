import { expect, test } from "@playwright/test";

test("creates a durable diary day from several topics", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Profile & Groups");
  await page
    .getByLabel("Description")
    .fill("Identity and group management work.");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("link", { name: "Today", exact: true }).click();
  await page.getByLabel("Project").selectOption({ label: "Profile & Groups" });
  await page.getByLabel("Git summary").fill("feat: improve profile and groups");

  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByLabel("Topic 1 title").fill("Group sidebar cleanup");
  await page
    .getByLabel("What problem was I solving?")
    .fill("The group sidebar had turned into a management surface.");
  await page.getByLabel("Screenshots").setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByLabel("Caption for screenshot 1")).toBeVisible();

  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByLabel("Topic 2 title").fill("4K scaling");

  await expect(page.getByRole("status")).toHaveText("Saving…");
  await expect(page.getByRole("status")).toHaveText("Saved locally");
  await expect(page).toHaveURL(/\/today\?entry=/);
  await page.reload();
  await expect(page.getByLabel("Topic 1 title")).toHaveValue("Group sidebar cleanup");
  await expect(page.getByLabel("Topic 2 title")).toHaveValue("4K scaling");

  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(page.getByText("Group sidebar cleanup")).toBeVisible();
  await expect(page.getByText("4K scaling")).toBeVisible();
  await expect(
    page.getByText("The group sidebar had turned into a management surface."),
  ).toBeVisible();
});
