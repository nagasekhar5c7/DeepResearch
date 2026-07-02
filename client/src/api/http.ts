// Real backend client — talks to the FastAPI server through the Vite /api proxy.
// Inactive while VITE_USE_MOCK=1; wired up so swapping to the server is one flag.
//
// This module is the sole adapter between server wire types (snake_case, server
// status literals, incremental SSE stage events) and client types.

import type {
  CreateRunRequest,
  CreateRunResponse,
  DeepResearchApi,
  Depth,
  Effort,
  LogEntry,
  Report,
  ReportSection,
  RunDetail,
  RunMetrics,
  RunStatus,
  RunStreamHandlers,
  RunSummary,
  Segment,
  Source,
  Stage,
  StageState,
  Subagent,
  SubagentStatus,
} from "./index";

const BASE = "/api";

// ---------------------------------------------------------------------------
// Server wire types (what the server actually sends over the wire)
// ---------------------------------------------------------------------------

type SrvStatus = "running" | "done" | "error";

interface SrvControls {
  depth: Depth;
  effort: Effort;
  max_subagents: number;
  recency_months?: number;
}

interface SrvMetrics {
  tokens: number;
  cost: number;
  elapsed: number;
  quality: number | null;
}

interface SrvRunDetail {
  id: string;
  query: string;
  status: SrvStatus;
  controls: SrvControls;
  markdown: string | null;
  metrics: SrvMetrics;
  error: string | null;
  created_at: string;
}

interface SrvRunSummary {
  id: string;
  query: string;
  status: SrvStatus;
  metrics: SrvMetrics;
  created_at: string;
}

interface SrvSource {
  idx: number;
  claim: string;
  title: string;
  url: string;
  quote: string;
  subagent: string;
}

interface SrvSourcesResponse {
  run_id: string;
  sources: SrvSource[];
}

// ---------------------------------------------------------------------------
// Status + stage mapping
// ---------------------------------------------------------------------------

function mapStatus(s: SrvStatus): RunStatus {
  if (s === "done") return "complete";
  if (s === "error") return "failed";
  return s;
}

// Server stage id → client stage id
const SRV_STAGE: Record<string, string> = {
  decompose: "plan",
  search: "search",
  synthesize: "synth",
  cite: "cite",
};

const STAGE_ORDER = ["plan", "search", "synth", "cite", "deliver"] as const;
const STAGE_LABEL: Record<string, string> = {
  plan: "Plan",
  search: "Parallel search",
  synth: "Synthesize",
  cite: "Citations",
  deliver: "Deliver",
};

function pendingStages(): Stage[] {
  return STAGE_ORDER.map((id) => ({ id, label: STAGE_LABEL[id], state: "pending" as StageState }));
}

function doneStages(): Stage[] {
  return STAGE_ORDER.map((id) => ({ id, label: STAGE_LABEL[id], state: "done" as StageState }));
}

function initialStages(status: SrvStatus): Stage[] {
  if (status === "done") return doneStages();
  return pendingStages();
}

function applyStageEvent(current: Stage[], serverStageId: string, status: string): Stage[] {
  const clientId = SRV_STAGE[serverStageId] ?? serverStageId;
  const idx = STAGE_ORDER.indexOf(clientId as (typeof STAGE_ORDER)[number]);
  if (idx < 0) return current;

  return STAGE_ORDER.map((id, i) => {
    let state: StageState;
    if (status === "active") {
      state = i < idx ? "done" : i === idx ? "active" : "pending";
    } else {
      // done — mark this stage and all before it done; deliver also done when cite done
      state = i <= idx || (clientId === "cite" && id === "deliver") ? "done" : "pending";
    }
    return { id, label: STAGE_LABEL[id], state };
  });
}

// ---------------------------------------------------------------------------
// Metrics mapping
// ---------------------------------------------------------------------------

function mapMetrics(m: SrvMetrics): RunMetrics {
  return {
    toolCalls: 0,
    tokens: m.tokens,
    subagentsActive: 0,
    subagentsTotal: 0,
    cost: m.cost,
    elapsed: m.elapsed,
  };
}

// ---------------------------------------------------------------------------
// Markdown → Report
// ---------------------------------------------------------------------------

function parseCitations(text: string): Segment[] {
  const segs: Segment[] = [];
  const re = /\[(\d+)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) segs.push({ type: "text", value: text.slice(last, m.index) });
    segs.push({ type: "cite", n: parseInt(m[1], 10) });
    last = m.index + m[0].length;
  }
  if (last < text.length) segs.push({ type: "text", value: text.slice(last) });
  return segs;
}

function markdownToReport(md: string): Report {
  const lines = md.split("\n");
  let title = "Research Report";
  const sections: ReportSection[] = [];
  let curSection: ReportSection | null = null;
  let curParas: Segment[][] = [];

  function flush() {
    if (curSection) {
      curSection.paragraphs = curParas;
      sections.push(curSection);
    }
  }

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
    } else if (line.startsWith("### ")) {
      flush();
      curSection = { heading: line.slice(4).trim(), level: 3, paragraphs: [] };
      curParas = [];
    } else if (line.startsWith("## ")) {
      flush();
      curSection = { heading: line.slice(3).trim(), level: 2, paragraphs: [] };
      curParas = [];
    } else {
      const body = line.startsWith("- ") ? line.slice(2) : line;
      if (body.trim()) curParas.push(parseCitations(body));
    }
  }
  flush();
  return { title, sections };
}

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function timeAgo(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ---------------------------------------------------------------------------
// Response adapters
// ---------------------------------------------------------------------------

function toRunDetail(raw: SrvRunDetail): RunDetail {
  return {
    id: raw.id,
    query: raw.query,
    status: mapStatus(raw.status),
    controls: {
      depth: raw.controls.depth,
      effort: raw.controls.effort,
      maxSubagents: raw.controls.max_subagents,
      recencyMonths: raw.controls.recency_months ?? 18,
    },
    stages: initialStages(raw.status),
    subagents: [],
    log: [],
    metrics: mapMetrics(raw.metrics),
    report: raw.markdown ? markdownToReport(raw.markdown) : null,
    sources: [],
    elapsedLabel: formatElapsed(raw.metrics.elapsed),
  };
}

function toRunSummary(raw: SrvRunSummary): RunSummary {
  return {
    id: raw.id,
    query: raw.query,
    status: mapStatus(raw.status),
    subagents: 0,
    sources: null,
    tokens: raw.metrics.tokens,
    cost: raw.metrics.cost,
    when: timeAgo(raw.created_at),
  };
}

function toSource(s: SrvSource): Source {
  return {
    n: s.idx,
    title: s.title,
    url: s.url,
    quote: s.quote,
    citedBy: s.claim,
    location: "",
    subagentId: s.subagent,
    subagentTier: "sonnet",
  };
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Subagent status helpers (server: "running"|"ok" → client: searching|done)
// ---------------------------------------------------------------------------

function mapSubagentStatus(s: string): SubagentStatus {
  if (s === "running") return "searching";
  if (s === "ok") return "done";
  return "pending";
}

// Infer a log entry "kind" from the line text for display colouring.
function inferKind(line: string): string {
  if (/decomposed|sub-question/i.test(line)) return "plan";
  if (/spawn|subagent/i.test(line)) return "spawn";
  if (/synthesiz|compose report/i.test(line)) return "synth";
  if (/cit/i.test(line)) return "cite";
  if (/received|query/i.test(line)) return "recv";
  return "info";
}

// ---------------------------------------------------------------------------
// HTTP API implementation
// ---------------------------------------------------------------------------

export const httpApi: DeepResearchApi = {
  createRun(req: CreateRunRequest): Promise<CreateRunResponse> {
    // Transform camelCase controls to server's snake_case
    const body = {
      query: req.query,
      controls: {
        depth: req.controls.depth,
        effort: req.controls.effort,
        max_subagents: req.controls.maxSubagents,
        recency_months: req.controls.recencyMonths,
      },
    };
    return json<{ id: string; status: string }>("/runs", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  async getRun(id: string): Promise<RunDetail> {
    const raw = await json<SrvRunDetail>(`/runs/${id}`);
    return toRunDetail(raw);
  },

  async getSources(id: string): Promise<Source[]> {
    const raw = await json<SrvSourcesResponse>(`/runs/${id}/sources`);
    return raw.sources.map(toSource);
  },

  async listRuns(): Promise<RunSummary[]> {
    const rows = await json<SrvRunSummary[]>("/runs");
    return rows.map(toRunSummary);
  },

  streamRun(id: string, handlers: RunStreamHandlers): () => void {
    const es = new EventSource(`${BASE}/runs/${id}/stream`);

    // Streaming state — maintained across incremental events
    let stages: Stage[] = pendingStages();
    const subagentMap = new Map<string, Subagent>();
    let logCount = 0;

    function on(
      eventName: string,
      handler: (data: Record<string, unknown>) => void
    ) {
      es.addEventListener(eventName, (e: Event) => {
        if (!(e instanceof MessageEvent)) return; // connection error on "error" event
        try {
          handler(JSON.parse(e.data) as Record<string, unknown>);
        } catch (err) {
          handlers.onError?.(err);
        }
      });
    }

    on("stage", (data) => {
      stages = applyStageEvent(stages, data.stage as string, data.status as string);
      handlers.onEvent({ type: "stage", stages });
    });

    on("subagent", (data) => {
      const existing = subagentMap.get(data.id as string);
      const status = mapSubagentStatus(data.status as string);
      const sub: Subagent = {
        id: data.id as string,
        title: `${(data.id as string).toUpperCase()} · ${data.topic as string}`,
        task: data.topic as string,
        tier: "sonnet",
        status,
        progress: status === "done" ? 100 : status === "searching" ? 50 : 0,
        toolLine: existing?.toolLine ?? "",
      };
      subagentMap.set(sub.id, sub);
      handlers.onEvent({ type: "subagent", subagent: sub });
    });

    on("log", (data) => {
      logCount++;
      const totalSecs = logCount * 5;
      const mins = Math.floor(totalSecs / 60).toString().padStart(2, "0");
      const secs = (totalSecs % 60).toString().padStart(2, "0");
      const line = data.line as string;
      const entry: LogEntry = { time: `${mins}:${secs}`, kind: inferKind(line), text: line };
      handlers.onEvent({ type: "log", entry });
    });

    // Server event name is "metric" (singular); client type is "metrics" (plural).
    on("metric", (data) => {
      const metrics: RunMetrics = {
        toolCalls: 0,
        tokens: (data.tokens as number) ?? 0,
        subagentsActive: 0,
        subagentsTotal: subagentMap.size,
        cost: (data.cost as number) ?? 0,
        elapsed: (data.elapsed as number) ?? 0,
      };
      handlers.onEvent({ type: "metrics", metrics });
    });

    on("done", () => {
      handlers.onEvent({ type: "done" });
      es.close();
    });

    // "error" is both the EventSource connection-error event and a named SSE event.
    // Named SSE events arrive as MessageEvent; connection errors do not.
    es.addEventListener("error", (e: Event) => {
      if (e instanceof MessageEvent) {
        const data = JSON.parse(e.data) as { message: string };
        handlers.onError?.(new Error(data.message));
      } else if (es.readyState === EventSource.CLOSED) {
        handlers.onError?.(e);
      }
      es.close();
    });

    return () => es.close();
  },
};
