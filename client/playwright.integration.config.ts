import { defineConfig, devices } from "@playwright/test";

// Integration test config — runs against a live FastAPI server (stub engine, no
// real API keys needed) and Vite with VITE_USE_MOCK=0.
//
// Both servers are started automatically. Run with:
//   npm run test:integration
//
// The FastAPI server uses DEEPRESEARCH_STUB_DELAY=0 so the stub engine
// completes instantly, keeping test timeouts short.

export default defineConfig({
  testDir: "./tests/e2e/integration",
  fullyParallel: false, // share the same DB; run tests sequentially
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5174",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // FastAPI on 8000
      command:
        "cd ../server && " +
        "python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --log-level warning",
      url: "http://localhost:8000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        DEEPRESEARCH_STUB_DELAY: "0",
        DEEPRESEARCH_DB: "/tmp/deepresearch-integration.db",
        // Widen CORS to accept the Vite dev server on 5174
        DEEPRESEARCH_CORS: "http://localhost:5173,http://localhost:5174",
      },
    },
    {
      // Vite dev server on 5174 with real backend
      command: "VITE_USE_MOCK=0 npm run dev -- --port 5174",
      url: "http://localhost:5174",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
