// Shared types for the DeepResearch client ↔ server contract.
// Mirrors the endpoints documented in client/CLAUDE.md; keep in sync with server/.

export type ModelTier = "opus" | "sonnet" | "haiku";
export type RunStatus = "running" | "complete" | "partial" | "failed";
export type StageState = "done" | "active" | "pending";
export type SubagentStatus = "pending" | "searching" | "done";

export type Depth = "Standard" | "Deep";
export type Effort = "low" | "medium" | "high";

export interface RunControls {
  depth: Depth;
  effort: Effort;
  /** parallel subagent cap, 3–5 */
  maxSubagents: number;
  /** recency window in months */
  recencyMonths: number;
}

export interface Stage {
  id: string;
  label: string;
  state: StageState;
}

export interface Subagent {
  id: string; // e.g. "SA-1"
  title: string;
  task: string;
  tier: ModelTier;
  status: SubagentStatus;
  /** 0–100 */
  progress: number;
  toolLine: string;
}

export interface LogEntry {
  time: string; // mm:ss
  kind: string; // plan | memory | spawn | recv | wait …
  text: string;
}

export interface RunMetrics {
  toolCalls: number;
  tokens: number;
  subagentsActive: number;
  subagentsTotal: number;
  /** USD */
  cost: number;
  /** seconds */
  elapsed: number;
}

/** One inline piece of a report paragraph. */
export type Segment = { type: "text"; value: string } | { type: "cite"; n: number };

export interface ReportSection {
  heading: string;
  level: 2 | 3;
  paragraphs: Segment[][];
}

export interface Report {
  title: string;
  sections: ReportSection[];
}

export interface Source {
  n: number;
  title: string;
  url: string;
  quote: string;
  citedBy: string;
  location: string; // e.g. "page_location 2" / "char_location 1180–1322"
  subagentId: string;
  subagentTier: ModelTier;
}

/** Compact row for the history dashboard. */
export interface RunSummary {
  id: string;
  query: string;
  status: RunStatus;
  subagents: number;
  sources: number | null;
  tokens: number;
  cost: number;
  when: string;
}

/** Full run record returned by GET /runs/:id. */
export interface RunDetail {
  id: string;
  query: string;
  status: RunStatus;
  controls: RunControls;
  stages: Stage[];
  subagents: Subagent[];
  log: LogEntry[];
  metrics: RunMetrics;
  report: Report | null;
  sources: Source[];
  elapsedLabel: string;
}

export interface CreateRunRequest {
  query: string;
  controls: RunControls;
}

export interface CreateRunResponse {
  id: string;
}

/** Events emitted on GET /runs/:id/stream (SSE). */
export type RunStreamEvent =
  | { type: "stage"; stages: Stage[] }
  | { type: "subagent"; subagent: Subagent }
  | { type: "log"; entry: LogEntry }
  | { type: "metrics"; metrics: RunMetrics }
  | { type: "status"; status: RunStatus }
  | { type: "done" };

export const DEFAULT_CONTROLS: RunControls = {
  depth: "Standard",
  effort: "high",
  maxSubagents: 5,
  recencyMonths: 18,
};
