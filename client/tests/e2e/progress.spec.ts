import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedAuth(page);
});

async function startRun(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByLabel("Research query").fill("Compare AI inference chip vendors");
  await page.getByRole("button", { name: /Start research/ }).click();
  await expect(page).toHaveURL(/\/runs\/\d+$/);
}

test.describe("02 live progress", () => {
  test("shows pipeline, subagent cards and metrics", async ({ page }) => {
    await startRun(page);
    await expect(page.getByText("Parallel search")).toBeVisible();
    await expect(page.getByText("SA-1 · NVIDIA")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Run metrics" })).toBeVisible();
  });

  test("streams to completion and advances to the report", async ({ page }) => {
    await startRun(page);
    await expect(page).toHaveURL(/\/runs\/\d+\/report$/, { timeout: 20_000 });
    await expect(page.getByText("sources cited")).toBeVisible();
  });
});
