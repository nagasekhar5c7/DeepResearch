# client — DeepResearch Frontend

React + Vite + TypeScript single-page app. Submits a research query to the
`server` API and renders the streamed, cited document.

## Stack
- React + Vite + TypeScript
- **React Router** — client-side routing across the login + 5 research screens, with a client-side auth gate
- **TanStack Query** — server-state, fetching, caching, request lifecycle
- **Global CSS** — `styles/tokens.css` (design tokens) + `styles/global.css` (mockup classes); see Design system
- **SSE (EventSource)** — server→client streaming for the live run
- Playwright for end-to-end functional tests

## Project structure
```
client/
├── src/
│   ├── routes/        # one component per screen (Login, Query, Progress, Report, Sources, History)
│   ├── components/    # shared UI (Topbar, Pipeline, AgentCard, Badge, Metrics, SourceItem, ReportDoc, LoadError, RequireAuth)
│   ├── api/           # backend contract: types · mock · http · index (selector) · fixtures
│   ├── auth/          # dummy client-side auth: context · AuthProvider · useAuth
│   ├── hooks/         # TanStack Query hooks (useRuns), useRunStream (SSE → cache)
│   ├── lib/           # small helpers (format)
│   ├── styles/        # tokens.css (design system) + global.css (ported mockup classes)
│   ├── App.tsx        # route table
│   └── main.tsx       # router + QueryClientProvider
└── tests/e2e/         # Playwright specs, one per screen
```

## Routing
React Router. One route per screen. All screens except `/login` are wrapped in
`RequireAuth` and redirect to `/login` when signed out:
| Path | Screen |
|---|---|
| `/login` | sign in (standalone, no topbar) |
| `/` | 01 query / landing |
| `/runs/:id` | 02 live progress |
| `/runs/:id/report` | 03 report |
| `/runs/:id/sources` | 04 sources & citations |
| `/history` | 05 history dashboard |

## Auth (dummy)
Client-side only — no server, no real credential check. `LoginScreen` accepts any
non-empty email + password; `AuthProvider` ([src/auth/](src/auth/)) stores the user
in `localStorage` (key `dr.auth`) so refresh keeps the session. `RequireAuth` gates
protected routes; the Topbar shows the email + a Log out button. Consumers use
`useAuth()` — swap `AuthProvider` for a real backend later without touching them.

## Data flow
- **REST via TanStack Query** for non-streaming: submit query (→ returns run id),
  list history, fetch finished report + sources.
- **SSE for the live run** — subscribe to the run's event stream on screen 02;
  incrementally update pipeline stages, subagent cards, lead log, metrics. Wrap in
  a `useRunStream` hook; do not poll. Hand the final state to TanStack Query's cache.
- Never call the engine directly — all traffic goes through the FastAPI `server`.

## Server API contract (TODO — confirm against server/)
Endpoints the client expects from the `server` layer. Finalize once the server is
scaffolded; keep this table in sync with [../server/CLAUDE.md](../server/CLAUDE.md).
| Method | Path | Purpose |
|---|---|---|
| `POST` | `/runs` | submit query + run controls → `{ id }` |
| `GET` | `/runs/:id/stream` | SSE event stream (stages, subagents, log, metrics, tokens) |
| `GET` | `/runs/:id` | run status + final report |
| `GET` | `/runs/:id/sources` | claim ↔ source spans |
| `GET` | `/runs` | history list |

## Local setup
```bash
npm install
npm run dev        # dev server (http://localhost:5173)
npm run build      # tsc -b + vite build
npm run lint       # eslint (--max-warnings 0)
npm run test:e2e   # Playwright E2E (one spec per screen)
```

### Backend toggle
The server layer doesn't exist yet, so the client ships with an **in-app mock
backend** ([src/api/mock.ts](src/api/mock.ts)) that fulfills the contract below,
including a simulated SSE run stream. It's selected by `VITE_USE_MOCK` (see
[.env](.env)), default `1`. Set it to `0` (and run the FastAPI `server`) to use
the real [src/api/http.ts](src/api/http.ts) client via the Vite `/api` proxy.
Everything else imports the backend only through [src/api/index.ts](src/api/index.ts).

## Screens
Build these views. They follow the orchestrator-worker flow
(**Plan → Parallel search → Synthesize → Cite → Deliver**) and are visualized in
the UI mockups at [../Documentation/mockups/](../Documentation/mockups/)
(static HTML, no build — open `index.html` for the gallery).

| # | Mockup | View |
|---|---|---|
| 01 | [01-query.html](../Documentation/mockups/01-query.html) | Query input / landing — prompt box, run controls, example queries |
| 02 | [02-research-progress.html](../Documentation/mockups/02-research-progress.html) | Live run — pipeline stages, parallel subagent cards, lead orchestrator log, run metrics |
| 03 | [03-report.html](../Documentation/mockups/03-report.html) | Final synthesized report with inline citation markers + source preview |
| 04 | [04-sources.html](../Documentation/mockups/04-sources.html) | Sources & citations — claim ↔ source spans, grouped by subagent, exports |
| 05 | [05-history.html](../Documentation/mockups/05-history.html) | History dashboard — past runs, status, tokens, cost, quality |

## Run controls (screen 01)
The query form exposes the knobs that configure the engine run:
- **Depth** — Standard / Deep
- **Effort** — thinking effort (low / medium / high)
- **Max subagents** — parallel subagent cap (3–5)
- **Recency** — search recency window in months (6 / 12 / 18 / 24)

## Live run (screen 02)
The progress view is streaming-first. Render incrementally as the server streams:
- **Pipeline stages** — Plan → Parallel search → Synthesize → Citations → Deliver, with done/active state
- **Subagent cards** — one per parallel subagent (sonnet-4-6), with status badges
- **Lead orchestrator log** — plan + spawn events
- **Run metrics** — tokens, cost, elapsed

## Citations (screens 03–04)
Citations are first-class: inline markers in the report link to source spans, and
the sources view maps each claim to its originating source and subagent. Preserve
citation traceability through to export.

## Design system
Dark theme defined in [../Documentation/mockups/assets/styles.css](../Documentation/mockups/assets/styles.css)
(the mockups' only shared file). Reuse its tokens when scaffolding the real UI:
- **Surfaces** — `--bg #0b0e14`, `--panel #151b27`, `--panel-2 #1b2331`
- **Text** — `--text #e6ebf2`, `--muted #8a97ab`, `--faint #5b6678`
- **Accents** — `--accent #6ea8fe` (DeepResearch blue), `--accent-2 #8b7bf0` (synthesis violet)
- **Model-tier colors** — `--opus #f0a35e`, `--sonnet #6ea8fe`, `--haiku #5ad1a6`
- **Status** — `--ok #5ad1a6`, `--warn #f0c65e`, `--run #6ea8fe`
- **Type** — sans system stack; `--mono` (SF Mono / JetBrains Mono) for metrics, URLs, IDs
- **Radius** — `--radius 12px`

> Mockup content is illustrative placeholder data, not real research output.

## Notes
- Talks to the FastAPI `server` (see [../server/CLAUDE.md](../server/CLAUDE.md)); never calls the engine directly.
- See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
