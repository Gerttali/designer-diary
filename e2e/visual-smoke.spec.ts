import { expect, test } from "@playwright/test";

test("renders the new-entry UI without a framework error overlay", async ({
  page,
}) => {
  await page.goto("/new");
  await expect(page).toHaveURL(/\/diary\/.+/);

  await expect(page.locator("body")).toContainText("Dev Diary");
  await expect(
    page.getByRole("textbox", { name: "What did you work on?" }),
  ).toBeVisible();
  await expect(
    page.locator(
      "[data-nextjs-dialog], .vite-error-overlay, #webpack-dev-server-client-overlay",
    ),
  ).toHaveCount(0);

  await page.screenshot({
    path: "test-results/visual-smoke.png",
    fullPage: true,
  });
});

test("keeps the diary shell usable on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/new");
  await expect(page).toHaveURL(/\/diary\/.+/);

  await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "What did you work on?" }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow-x", "scroll");
});
