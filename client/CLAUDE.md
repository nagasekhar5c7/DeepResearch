# client — DeepResearch Frontend

React + Vite + TypeScript single-page app. Submits a research query to the
`server` API and renders the streamed, cited document.

## Stack
- React + Vite + TypeScript
- Playwright for end-to-end functional tests

## Local setup (TODO: finalize once scaffolded)
```bash
npm install
npm run dev        # dev server
npm run test:e2e   # Playwright E2E
```

## Notes
- Talks to the FastAPI `server` (see [../server/CLAUDE.md](../server/CLAUDE.md)); never calls the engine directly.
- See the [global CLAUDE.md](../CLAUDE.md) for the overall architecture.
