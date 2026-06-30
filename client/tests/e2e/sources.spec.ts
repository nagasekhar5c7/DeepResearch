import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedAuth(page);
});

test.describe("04 sources & citations", () => {
  test("lists sources grouped by subagent", async ({ page }) => {
    await page.goto("/runs/4821/sources");
    await expect(page.getByRole("heading", { name: "Sources & citations" })).toBeVisible();
    await expect(page.locator("#s1")).toContainText("NVIDIA Q4");
    await expect(page.getByRole("heading", { name: "By subagent" })).toBeVisible();
  });

  test("shows export options", async ({ page }) => {
    await page.goto("/runs/4821/sources");
    await expect(page.getByRole("button", { name: "BibTeX" })).toBeVisible();
    await expect(page.getByRole("button", { name: "JSON" })).toBeVisible();
  });
});
