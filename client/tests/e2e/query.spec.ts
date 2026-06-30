import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedAuth(page);
});

test.describe("01 query / landing", () => {
  test("renders prompt, controls and examples", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ask a research question." })).toBeVisible();
    await expect(page.getByLabel("Research query")).toBeVisible();
    await expect(page.getByLabel("Depth")).toBeVisible();
    await expect(page.getByLabel("Max subagents")).toBeVisible();
  });

  test("example query fills the prompt", async ({ page }) => {
    await page.goto("/");
    const example = "State of solid-state battery commercialization in 2026";
    await page.getByText(example).click();
    await expect(page.getByLabel("Research query")).toHaveValue(example);
  });

  test("start button disabled until a query is typed", async ({ page }) => {
    await page.goto("/");
    const start = page.getByRole("button", { name: /Start research/ });
    await expect(start).toBeDisabled();
    await page.getByLabel("Research query").fill("Compare AI inference chip vendors");
    await expect(start).toBeEnabled();
  });

  test("starting a run navigates to the progress screen", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Research query").fill("Compare AI inference chip vendors");
    await page.getByRole("button", { name: /Start research/ }).click();
    await expect(page).toHaveURL(/\/runs\/\d+$/);
  });
});
