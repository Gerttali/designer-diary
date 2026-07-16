import { expect, test } from "@playwright/test";

test("renders meaningful project UI without a framework error overlay", async ({
  page,
}) => {
  await page.goto("/projects");

  await expect(page.locator("body")).toContainText("Designer Diary");
  await expect(
    page.getByRole("button", { name: "Create your first project" }),
  ).toBeVisible();
  await expect(
    page.locator(
      '[data-nextjs-dialog], .vite-error-overlay, #webpack-dev-server-client-overlay',
    ),
  ).toHaveCount(0);
  expect((await page.locator("body").innerText()).trim().length).toBeGreaterThan(0);

  await page.screenshot({
    path: "test-results/visual-smoke.png",
    fullPage: true,
  });
});

test("keeps the diary shell usable on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/today");

  await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Create a project before starting today’s entry",
    }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow-x", "scroll");
});
