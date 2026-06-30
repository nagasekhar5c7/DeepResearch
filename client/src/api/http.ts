// Real backend client — talks to the FastAPI server through the Vite /api proxy.
// Inactive while VITE_USE_MOCK=1; wired up so swapping to the server is one flag.

import type {
  CreateRunRequest,
  CreateRunResponse,
  DeepResearchApi,
  RunDetail,
  RunStreamEvent,
  RunStreamHandlers,
  RunSummary,
  Source,
} from "./index";

const BASE = "/api";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

export const httpApi: DeepResearchApi = {
  createRun(req: CreateRunRequest): Promise<CreateRunResponse> {
    return json<CreateRunResponse>("/runs", { method: "POST", body: JSON.stringify(req) });
  },

  getRun(id: string): Promise<RunDetail> {
    return json<RunDetail>(`/runs/${id}`);
  },

  getSources(id: string): Promise<Source[]> {
    return json<Source[]>(`/runs/${id}/sources`);
  },

  listRuns(): Promise<RunSummary[]> {
    return json<RunSummary[]>("/runs");
  },

  streamRun(id: string, handlers: RunStreamHandlers): () => void {
    const MAX_RETRIES = 5;
    const es = new EventSource(`${BASE}/runs/${id}/stream`);
    let closed = false;
    let retries = 0;

    const close = () => {
      closed = true;
      es.close();
    };

    const handle = (data: string) => {
      try {
        const ev = JSON.parse(data) as RunStreamEvent;
        handlers.onEvent(ev);
        if (ev.type === "done") close();
      } catch (err) {
        handlers.onError?.(err);
      }
    };

    es.onopen = () => {
      retries = 0;
    };
    es.onmessage = (e) => handle(e.data);
    // Tolerate servers that signal completion as a named `event: done` frame
    // rather than a default message with a `done` payload.
    es.addEventListener("done", (e) => {
      const data = (e as MessageEvent).data;
      if (data) {
        handle(data);
      } else {
        handlers.onEvent({ type: "done" });
        close();
      }
    });
    es.onerror = (e) => {
      if (closed) return;
      // EventSource silently auto-reconnects on any non-clean disconnect. Cap the
      // attempts so an uncleanly-closed stream surfaces an error instead of
      // reconnecting forever.
      if (es.readyState === EventSource.CLOSED || ++retries >= MAX_RETRIES) {
        close();
        handlers.onError?.(e);
      }
    };
    return close;
  },
};
