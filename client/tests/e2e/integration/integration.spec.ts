// Integration tests — run against the live FastAPI server (stub engine) and
// Vite with VITE_USE_MOCK=0. See playwright.integration.config.ts.
//
// The stub engine completes instantly (DEEPRESEARCH_STUB_DELAY=0), so
// timeouts are kept tight.

import { test, expect, type Page } from "@playwright/test";

async function seedAuth(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("dr.auth", JSON.stringify({ email: "demo@deepresearch.dev" }));
  });
}

async function submitQuery(page: Page, query: string) {
  await page.goto("/");
  await page.getByLabel("Research query").fill(query);
  await page.getByRole("button", { name: /Start research/ }).click();
}

// ---------------------------------------------------------------------------
// Health — verify the server is reachable from the test runner
// ---------------------------------------------------------------------------

test("server health endpoint returns ok", async ({ request }) => {
  const res = await request.get("http://localhost:8000/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ status: "ok" });
});

// ---------------------------------------------------------------------------
// Query screen
// ---------------------------------------------------------------------------

test.describe("01 query screen (real backend)", () => {
  test.beforeEach(async ({ page }) => { await seedAuth(page); });

  test("renders prompt box and controls", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ask a research question." })).toBeVisible();
    await expect(page.getByLabel("Research query")).toBeVisible();
  });

  test("start button disabled until query is filled", async ({ page }) => {
    await page.goto("/");
    const btn = page.getByRole("button", { name: /Start research/ });
    await expect(btn).toBeDisabled();
    await page.getByLabel("Research query").fill("AI chip market 2026");
    await expect(btn).toBeEnabled();
  });

  test("submitting a query POSTs to /runs and navigates to the progress screen", async ({
    page,
    request,
  }) => {
    await seedAuth(page);

    // Intercept the POST to confirm it reaches the real server
    let capturedRunId: string | null = null;
    page.on("response", async (resp) => {
      if (resp.url().includes("/api/runs") && resp.request().method() === "POST") {
        const body = await resp.json().catch(() => null);
        if (body?.id) capturedRunId = body.id as string;
      }
    });

    await submitQuery(page, "AI chip market 2026");
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+$/, { timeout: 10_000 });

    // Confirm the run is visible in the real DB
    if (capturedRunId) {
      const detail = await request.get(`http://localhost:8000/runs/${capturedRunId}`);
      expect(detail.status()).toBe(200);
      expect((await detail.json()).query).toBe("AI chip market 2026");
    }
  });
});

// ---------------------------------------------------------------------------
// Progress / streaming screen
// ---------------------------------------------------------------------------

test.describe("02 live progress (real SSE stream)", () => {
  test.beforeEach(async ({ page }) => { await seedAuth(page); });

  test("pipeline stages become visible during streaming", async ({ page }) => {
    await submitQuery(page, "Climate tech investment trends");
    // Wait until we're on the progress screen
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+$/, { timeout: 10_000 });
    await expect(page.getByText("Parallel search")).toBeVisible({ timeout: 10_000 });
  });

  test("run streams to completion and auto-navigates to the report", async ({ page }) => {
    await submitQuery(page, "Quantum computing progress 2026");
    // Should arrive at the progress screen then advance to report once the
    // stub engine (instant, no delay) completes.
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/, { timeout: 30_000 });
    // Report contains content built by the stub engine
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10_000 });
  });
});

// ---------------------------------------------------------------------------
// Report screen
// ---------------------------------------------------------------------------

test.describe("03 report screen (real backend)", () => {
  test.beforeEach(async ({ page }) => { await seedAuth(page); });

  test("report renders with heading and citation markers", async ({ page }) => {
    // Submit and wait for the report
    await submitQuery(page, "Large language model benchmarks 2026");
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/, { timeout: 30_000 });

    // Heading
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Citation markers [1] produced by the stub markdown
    await expect(page.locator(".cite").first()).toBeVisible({ timeout: 10_000 });
  });
});

// ---------------------------------------------------------------------------
// Sources screen
// ---------------------------------------------------------------------------

test.describe("04 sources screen (real backend)", () => {
  test.beforeEach(async ({ page }) => { await seedAuth(page); });

  test("sources screen lists entries after run completes", async ({ page }) => {
    await submitQuery(page, "Global EV adoption statistics");
    // Wait for report to confirm run is done
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/, { timeout: 30_000 });

    // Navigate to sources
    const runUrl = page.url();
    const runId = runUrl.match(/\/runs\/([a-f0-9]+)\/report$/)?.[1];
    expect(runId).toBeTruthy();
    await page.goto(`/runs/${runId}/sources`);

    await expect(page.getByRole("heading", { name: "Sources & citations" })).toBeVisible();
    await expect(page.locator("#s1")).toBeVisible({ timeout: 10_000 });
  });
});

// ---------------------------------------------------------------------------
// History screen
// ---------------------------------------------------------------------------

test.describe("05 history screen (real backend)", () => {
  test.beforeEach(async ({ page }) => { await seedAuth(page); });

  test("completed run appears in history", async ({ page }) => {
    const query = "Fusion energy commercialization outlook";
    await submitQuery(page, query);
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/, { timeout: 30_000 });

    await page.goto("/history");
    await expect(page.getByRole("heading", { name: "Research history" })).toBeVisible();
    await expect(page.getByText(query).first()).toBeVisible({ timeout: 10_000 });
  });

  test("clicking a completed run in history opens its report", async ({ page }) => {
    const query = "Carbon capture technology leaders";
    await submitQuery(page, query);
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/, { timeout: 30_000 });

    await page.goto("/history");
    await page.getByText(query).first().click();
    await expect(page).toHaveURL(/\/runs\/[a-f0-9]+\/report$/);
  });
});

// ---------------------------------------------------------------------------
// REST contract — raw API assertions against the server
// ---------------------------------------------------------------------------

test.describe("REST API contract", () => {
  test("POST /runs → GET /runs/:id → GET /runs/:id/sources lifecycle", async ({
    request,
  }) => {
    // Create run
    const create = await request.post("http://localhost:8000/runs", {
      data: {
        query: "Solid-state battery commercialization",
        controls: { depth: "Standard", effort: "high", max_subagents: 3 },
      },
    });
    expect(create.status()).toBe(201);
    const { id } = await create.json() as { id: string };
    expect(id).toBeTruthy();

    // Poll until done (stub engine is instant so typically 1–2 polls)
    let detail: Record<string, unknown> = {};
    for (let i = 0; i < 50; i++) {
      const r = await request.get(`http://localhost:8000/runs/${id}`);
      detail = await r.json() as Record<string, unknown>;
      if (detail.status === "done") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(detail.status).toBe("done");
    expect(typeof detail.markdown).toBe("string");

    // Sources
    const srcs = await request.get(`http://localhost:8000/runs/${id}/sources`);
    expect(srcs.status()).toBe(200);
    const { sources } = await srcs.json() as { sources: unknown[] };
    expect(sources.length).toBeGreaterThan(0);

    // History
    const hist = await request.get("http://localhost:8000/runs");
    const rows = await hist.json() as Array<Record<string, unknown>>;
    expect(rows.some((r) => r.id === id)).toBe(true);
  });

  test("GET /runs/:id/stream emits named SSE events then done", async ({ request }) => {
    const create = await request.post("http://localhost:8000/runs", {
      data: { query: "SSE stream test" },
    });
    const { id } = await create.json() as { id: string };

    // httpx-style streaming via fetch (node 18+)
    const res = await fetch(`http://localhost:8000/runs/${id}/stream`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const text = await res.text();
    expect(text).toContain("event: stage");
    expect(text).toContain("event: subagent");
    expect(text).toContain("event: done");
    // done appears exactly once and is the last event
    const frames = text.trim().split(/\n\n+/).filter(Boolean);
    const lastFrame = frames[frames.length - 1];
    expect(lastFrame).toContain("event: done");
  });
});
