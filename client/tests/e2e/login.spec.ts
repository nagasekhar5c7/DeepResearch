import { test, expect } from "@playwright/test";
import { seedAuth } from "./helpers";

test.describe("auth / login", () => {
  test("unauthenticated visit to a protected route redirects to /login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("signing in lands on the originally requested page", async ({ page }) => {
    await page.goto("/history");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill("demo@deepresearch.dev");
    await page.getByLabel("Password").fill("hunter2");
    await page.getByRole("button", { name: /Sign in/ }).click();
    await expect(page).toHaveURL(/\/history$/);
    await expect(page.getByRole("heading", { name: "Research history" })).toBeVisible();
  });

  test("sign-in button disabled until both fields filled", async ({ page }) => {
    await page.goto("/login");
    const btn = page.getByRole("button", { name: /Sign in/ });
    await expect(btn).toBeDisabled();
    await page.getByLabel("Email").fill("demo@deepresearch.dev");
    await expect(btn).toBeDisabled();
    await page.getByLabel("Password").fill("pw");
    await expect(btn).toBeEnabled();
  });

  test("logout returns to /login", async ({ page }) => {
    await seedAuth(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("already authed visit to /login bounces to home", async ({ page }) => {
    await seedAuth(page);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Ask a research question." })).toBeVisible();
  });
});
