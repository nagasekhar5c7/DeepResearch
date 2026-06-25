// In-app mock backend. Simulates the FastAPI server (including the SSE run
// stream) so the client runs standalone until server/ exists. Swap for the real
// client via VITE_USE_MOCK (see api/index.ts).

import {
  completedRun,
  history,
  plannedLog,
  plannedSubagents,
} from "./fixtures";
import type {
  CreateRunRequest,
  CreateRunResponse,
  DeepResearchApi,
  RunDetail,
  RunStreamEvent,
  RunStreamHandlers,
  RunSummary,
  Source,
  Stage,
} from "./index";

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

let seq = 4822;
const runs = new Map<string, RunDetail>();

function freshRun(id: string, query: string, req: CreateRunRequest): RunDetail {
  return {
    id,
    query,
    status: "running",
    controls: req.controls,
    stages: [
      { id: "plan", label: "Plan", state: "active" },
      { id: "search", label: "Parallel search", state: "pending" },
      { id: "synth", label: "Synthesize", state: "pending" },
      { id: "cite", label: "Citations", state: "pending" },
      { id: "deliver", label: "Deliver", state: "pending" },
    ],
    subagents: plannedSubagents().slice(0, Math.max(3, Math.min(5, req.controls.maxSubagents))),
    log: [],
    metrics: { toolCalls: 0, tokens: 0, subagentsActive: 0, subagentsTotal: 0, cost: 0, elapsed: 0 },
    report: null,
    sources: [],
    elapsedLabel: "00:00",
  };
}

function stagesAt(active: string, done: string[]): Stage[] {
  const labels: Record<string, string> = {
    plan: "Plan",
    search: "Parallel search",
    synth: "Synthesize",
    cite: "Citations",
    deliver: "Deliver",
  };
  return Object.keys(labels).map((id) => ({
    id,
    label: labels[id],
    state: done.includes(id) ? "done" : id === active ? "active" : "pending",
  }));
}

/** Scripted timeline emitted by the simulated SSE stream. */
function script(run: RunDetail): { at: number; ev: RunStreamEvent }[] {
  const subs = run.subagents;
  const tl: { at: number; ev: RunStreamEvent }[] = [];
  let at = 300;

  plannedLog.forEach((entry, i) => tl.push({ at: at + i * 250, ev: { type: "log", entry } }));
  at += plannedLog.length * 250 + 200;

  tl.push({ at, ev: { type: "stage", stages: stagesAt("search", ["plan"]) } });

  // ramp each subagent: searching → done
  subs.forEach((s, i) => {
    const base = at + 300 + i * 200;
    tl.push({ at: base, ev: { type: "subagent", subagent: { ...s, status: "searching", progress: 25, toolLine: "tavily_search ×2 · 9.4k tok" } } });
    tl.push({ at: base + 900, ev: { type: "subagent", subagent: { ...s, status: "searching", progress: 65, toolLine: "tavily_search ×5 · fetch ×2 · 24.0k tok" } } });
    tl.push({ at: base + 1600, ev: { type: "subagent", subagent: { ...completedRun.subagents[i] ?? s, status: "done", progress: 100 } } });
    tl.push({ at: base + 1000, ev: { type: "metrics", metrics: { toolCalls: 8 + i * 9, tokens: 38_000 + i * 28_000, subagentsActive: subs.length - i, subagentsTotal: subs.length, cost: 0.2 + i * 0.16, elapsed: 30 + i * 18 } } });
  });

  at += 300 + subs.length * 200 + 1800;
  tl.push({ at, ev: { type: "log", entry: { time: "01:48", kind: "synth", text: "compose report (opus-4-8)" } } });
  tl.push({ at: at + 100, ev: { type: "stage", stages: stagesAt("synth", ["plan", "search"]) } });
  at += 1200;
  tl.push({ at, ev: { type: "stage", stages: stagesAt("cite", ["plan", "search", "synth"]) } });
  tl.push({ at: at + 100, ev: { type: "log", entry: { time: "02:18", kind: "cite", text: "attached 14 source spans · 27 claim links" } } });
  at += 900;
  tl.push({ at, ev: { type: "stage", stages: stagesAt("", ["plan", "search", "synth", "cite", "deliver"]) } });
  tl.push({ at: at + 50, ev: { type: "metrics", metrics: { ...completedRun.metrics } } });
  tl.push({ at: at + 100, ev: { type: "status", status: "complete" } });
  tl.push({ at: at + 150, ev: { type: "done" } });
  return tl;
}

function applyEvent(run: RunDetail, ev: RunStreamEvent): void {
  switch (ev.type) {
    case "stage":
      run.stages = ev.stages;
      break;
    case "subagent": {
      const i = run.subagents.findIndex((s) => s.id === ev.subagent.id);
      if (i >= 0) run.subagents[i] = ev.subagent;
      break;
    }
    case "log":
      run.log = [...run.log, ev.entry];
      break;
    case "metrics":
      run.metrics = ev.metrics;
      break;
    case "status":
      run.status = ev.status;
      if (ev.status === "complete") {
        run.report = clone(completedRun.report);
        run.sources = clone(completedRun.sources);
        run.elapsedLabel = "2m 18s";
      }
      break;
    case "done":
      break;
  }
}

export const mockApi: DeepResearchApi = {
  async createRun(req: CreateRunRequest): Promise<CreateRunResponse> {
    const id = String(seq++);
    runs.set(id, freshRun(id, req.query, req));
    return { id };
  },

  async getRun(id: string): Promise<RunDetail> {
    const run = runs.get(id) ?? (id === completedRun.id ? completedRun : undefined);
    if (!run) throw new Error(`run ${id} not found`);
    return clone(run);
  },

  async getSources(id: string): Promise<Source[]> {
    const run = await this.getRun(id);
    return run.sources;
  },

  async listRuns(): Promise<RunSummary[]> {
    const created: RunSummary[] = [...runs.values()]
      .filter((r) => r.id !== completedRun.id)
      .map((r) => ({
        id: r.id,
        query: r.query,
        status: r.status,
        subagents: r.subagents.length,
        sources: r.sources.length || null,
        tokens: r.metrics.tokens,
        cost: r.metrics.cost,
        when: "just now",
      }));
    return [...created, ...history];
  },

  streamRun(id: string, handlers: RunStreamHandlers): () => void {
    const run = runs.get(id);
    if (!run) {
      // Already-finished runs (e.g. the seeded completed run) just emit done.
      handlers.onEvent({ type: "done" });
      return () => {};
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const { at, ev } of script(run)) {
      timers.push(
        setTimeout(() => {
          applyEvent(run, ev);
          handlers.onEvent(ev);
        }, at)
      );
    }
    return () => timers.forEach(clearTimeout);
  },
};
