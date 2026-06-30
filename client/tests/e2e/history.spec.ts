import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedAuth(page);
});

test.describe("05 history dashboard", () => {
  test("lists past runs", async ({ page }) => {
    await page.goto("/history");
    await expect(page.getByRole("heading", { name: "Research history" })).toBeVisible();
    await expect(page.getByText("Top 3 AI inference chip vendors")).toBeVisible();
  });

  test("search filters the table", async ({ page }) => {
    await page.goto("/history");
    await page.getByPlaceholder("Search queries…").fill("CRISPR");
    await expect(page.getByText(/CRISPR delivery startups/)).toBeVisible();
    await expect(page.getByText("Stablecoin regulatory outlook")).toHaveCount(0);
  });

  test("clicking a completed run opens its report", async ({ page }) => {
    await page.goto("/history");
    await page.getByText("Top 3 AI inference chip vendors").click();
    await expect(page).toHaveURL(/\/runs\/4821\/report$/);
  });
});
