import type { Page } from "@playwright/test";

/** Seed the dummy auth session so protected routes don't redirect to /login.
 *  Mirrors AuthProvider's localStorage key. Call before navigating. */
export async function seedAuth(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("dr.auth", JSON.stringify({ email: "demo@deepresearch.dev" }));
  });
}
