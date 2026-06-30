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
    const es = new EventSource(`${BASE}/runs/${id}/stream`);
    es.onmessage = (e) => {
      try {
        const ev = JSON.parse(e.data) as RunStreamEvent;
        handlers.onEvent(ev);
        if (ev.type === "done") es.close();
      } catch (err) {
        handlers.onError?.(err);
      }
    };
    es.onerror = (e) => {
      if (es.readyState === EventSource.CLOSED) handlers.onError?.(e);
    };
    return () => es.close();
  },
};
