import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedAuth(page);
});

// Run #4821 is seeded as a completed run in the mock backend.
test.describe("03 report", () => {
  test("renders the synthesized document with citation markers", async ({ page }) => {
    await page.goto("/runs/4821/report");
    await expect(page.getByRole("heading", { name: /Commercial strategies of the top 3/ })).toBeVisible();
    await expect(page.getByText("Executive summary")).toBeVisible();
    await expect(page.locator(".cite").first()).toBeVisible();
  });

  test("citation marker deep-links to the source span", async ({ page }) => {
    await page.goto("/runs/4821/report");
    await page.locator(".cite", { hasText: "1" }).first().click();
    await expect(page).toHaveURL(/\/runs\/4821\/sources#s1$/);
    await expect(page.locator("#s1")).toBeVisible();
  });
});
