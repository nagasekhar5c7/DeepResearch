import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Topbar } from "../components/Topbar";
import { Pipeline } from "../components/Pipeline";
import { Badge } from "../components/Badge";
import { useCreateRun } from "../hooks/useRuns";
import { DEFAULT_CONTROLS, type Depth, type Effort, type RunControls } from "../api";
import { exampleQueries } from "../api/fixtures";

const PLACEHOLDER =
  "e.g. Compare the 2024–2026 commercial strategies of the top 3 AI inference chip vendors, with adoption signals and pricing.";

const previewStages = [
  { id: "plan", label: "Plan", state: "done" as const },
  { id: "search", label: "Search", state: "done" as const },
  { id: "synth", label: "Synthesize", state: "done" as const },
  { id: "cite", label: "Cite", state: "done" as const },
  { id: "deliver", label: "Deliver", state: "done" as const },
];

function Control<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
}) {
  return (
    <span className="chip">
      {label}&nbsp;
      <select
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          onChange((typeof value === "number" ? Number(raw) : raw) as T);
        }}
        style={{
          background: "transparent",
          color: "var(--text)",
          border: 0,
          font: "inherit",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        {options.map((o) => (
          <option key={String(o)} value={String(o)} style={{ background: "var(--panel)" }}>
            {o}
          </option>
        ))}
      </select>
    </span>
  );
}

export function QueryScreen() {
  const navigate = useNavigate();
  const createRun = useCreateRun();
  const [query, setQuery] = useState("");
  const [controls, setControls] = useState<RunControls>(DEFAULT_CONTROLS);

  const set = <K extends keyof RunControls>(k: K, v: RunControls[K]) =>
    setControls((c) => ({ ...c, [k]: v }));

  async function start() {
    const q = query.trim();
    if (!q || createRun.isPending) return;
    try {
      const { id } = await createRun.mutateAsync({ query: q, controls });
      navigate(`/runs/${id}`);
    } catch {
      // surfaced via createRun.isError below
    }
  }

  return (
    <>
      <Topbar
        right={
          <>
            <span className="chip">⌘K</span>
            <Badge>1,550 free tool-hrs left</Badge>
          </>
        }
      />
      <main className="wrap" style={{ paddingTop: 48, paddingBottom: 64 }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <div className="eyebrow">Multi-agent research</div>
          <h1>Ask a research question.</h1>
          <p className="lede">
            A lead agent decomposes your query, spawns parallel subagents that search the web, then
            synthesizes a written report with traceable citations.
          </p>

          <div className="sp-24" />

          <div className="panel">
            <textarea
              className="field"
              aria-label="Research query"
              placeholder={PLACEHOLDER}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") start();
              }}
            />
            <div className="sp-16" />
            <div className="row wrap-w spread">
              <div className="row wrap-w">
                <Control<Depth>
                  label="Depth"
                  value={controls.depth}
                  options={["Standard", "Deep"]}
                  onChange={(v) => set("depth", v)}
                />
                <Control<Effort>
                  label="Effort"
                  value={controls.effort}
                  options={["low", "medium", "high"]}
                  onChange={(v) => set("effort", v)}
                />
                <Control<number>
                  label="Max subagents"
                  value={controls.maxSubagents}
                  options={[3, 4, 5]}
                  onChange={(v) => set("maxSubagents", v)}
                />
                <Control<number>
                  label="Recency (mo)"
                  value={controls.recencyMonths}
                  options={[6, 12, 18, 24]}
                  onChange={(v) => set("recencyMonths", v)}
                />
              </div>
              <button className="btn primary" onClick={start} disabled={!query.trim() || createRun.isPending}>
                {createRun.isPending ? "Starting…" : "Start research →"}
              </button>
            </div>
            {createRun.isError && (
              <>
                <div className="sp-8" />
                <p className="note" role="alert" style={{ color: "var(--warn)" }}>
                  Couldn't start the run. Check the connection and try again.
                </p>
              </>
            )}
          </div>

          <div className="sp-24" />

          <div className="grid-2">
            <div className="panel tight">
              <h3>How it runs</h3>
              <Pipeline stages={previewStages} />
              <div className="sp-16" />
              <p className="note">
                Lead orchestrator (<Badge variant="opus">opus-4-8</Badge>) decomposes → 3–5 subagents (
                <Badge variant="sonnet">sonnet-4-6</Badge>) search Tavily in parallel → synthesizer +
                citation agent compose the report.
              </p>
            </div>

            <div className="panel tight">
              <h3>Try an example</h3>
              <div className="stack" style={{ gap: 8 }}>
                {exampleQueries.map((ex) => (
                  <div
                    key={ex}
                    className="card"
                    role="button"
                    tabIndex={0}
                    style={{ padding: "10px 12px", cursor: "pointer" }}
                    onClick={() => setQuery(ex)}
                    onKeyDown={(e) => e.key === "Enter" && setQuery(ex)}
                  >
                    {ex}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="sp-24" />
          <p className="note">
            Heads up: agentic research uses ~15× the tokens of a chat turn — best for high-value
            questions.
          </p>
        </div>
      </main>
    </>
  );
}
