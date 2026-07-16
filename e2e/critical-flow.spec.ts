import { expect, test } from "@playwright/test";

test("creates durable proof from a project workday", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Create your first project" }).click();
  await page.getByLabel("Project name").fill("Profile & Groups");
  await page
    .getByLabel("Description")
    .fill("Identity and group management work.");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("link", { name: "Today", exact: true }).click();
  await page.getByLabel("Project").selectOption({ label: "Profile & Groups" });
  await page
    .getByLabel("What moved forward?")
    .fill("Built coherence across profile, groups, and navigation.");
  await page.getByLabel("Git summary").fill("feat: improve profile and groups");
  await page.getByLabel("Screenshots").setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByText("1 screenshot attached")).toBeVisible();

  await page.getByRole("button", { name: "Continue to reflect" }).click();
  await page
    .getByLabel("Progress narrative")
    .fill("Built coherence across profile, groups, and navigation.");
  await page
    .getByLabel("Product impact")
    .fill("Identity and group management now feel production-ready.");
  await page.getByLabel("Decisions made").fill("Kept navigation patterns consistent.");
  await page.getByLabel("Open friction").fill("Responsive states still need polish.");
  await page.getByLabel("Next step").fill("Finish responsive polish.");
  await page.getByRole("button", { name: "Review proof" }).click();
  await page.getByRole("button", { name: "Complete today’s proof" }).click();

  await expect(page.getByText("Today’s proof is complete.")).toBeVisible();
  await expect(page).toHaveURL(/\/today\?entry=/);
  await page.reload();
  await expect(
    page
      .getByRole("article")
      .getByText("Built coherence across profile, groups, and navigation."),
  ).toBeVisible();

  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await expect(
    page.getByText("Identity and group management now feel production-ready."),
  ).toBeVisible();
  await expect(page.getByText("1 screenshot", { exact: true })).toBeVisible();
});
