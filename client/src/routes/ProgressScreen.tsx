import { useParams, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { Topbar } from "../components/Topbar";
import { Pipeline } from "../components/Pipeline";
import { AgentCard } from "../components/AgentCard";
import { Badge } from "../components/Badge";
import { Metrics } from "../components/Metrics";
import { formatTokens } from "../lib/format";
import { LoadError } from "../components/LoadError";
import { useRun } from "../hooks/useRuns";
import { useRunStream } from "../hooks/useRunStream";

export function ProgressScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const stream = useRunStream(id);
  const { data: run, isError } = useRun(id);

  // When the run completes, advance to the report.
  useEffect(() => {
    if (run?.status === "complete" && stream === "done") {
      const t = setTimeout(() => navigate(`/runs/${id}/report`), 600);
      return () => clearTimeout(t);
    }
  }, [run?.status, stream, id, navigate]);

  if (isError || stream === "error") {
    return <LoadError id={id} kind="run" />;
  }

  if (!run) {
    return (
      <>
        <Topbar />
        <main className="wrap" style={{ paddingTop: 28 }}>
          <p className="muted">Loading run…</p>
        </main>
      </>
    );
  }

  const active = run.subagents.filter((s) => s.status === "searching").length;

  return (
    <>
      <Topbar
        right={
          <>
            <Badge variant="run">Running · {run.elapsedLabel}</Badge>
            <button className="btn sm ghost">Stop</button>
          </>
        }
      />
      <main className="wrap" style={{ paddingTop: 28, paddingBottom: 64 }}>
        <div className="row spread wrap-w">
          <div>
            <div className="eyebrow">Run #{run.id} · in progress</div>
            <h1 style={{ maxWidth: 760 }}>{run.query}</h1>
          </div>
          <div className="row">
            <Badge variant="opus">lead opus-4-8</Badge>
            <Badge variant="sonnet">{run.subagents.length}× sonnet-4-6</Badge>
            <Badge variant="haiku">haiku-4-5 router</Badge>
          </div>
        </div>

        <div className="sp-24" />

        <div className="panel">
          <Pipeline stages={run.stages} />
        </div>

        <div className="sp-16" />

        <div className="grid-2">
          <div className="stack">
            <div className="row spread">
              <h2 style={{ margin: 0 }}>
                Subagents <span className="muted" style={{ fontWeight: 400 }}>· {active} active</span>
              </h2>
              <span className="note">spawned by lead · independent context windows</span>
            </div>
            <div className="agents">
              {run.subagents.map((a) => (
                <AgentCard key={a.id} agent={a} />
              ))}
            </div>
          </div>

          <div className="stack">
            <div className="panel tight">
              <h3>Lead orchestrator log</h3>
              <div className="log">
                {run.log.length === 0 && <div className="ln t">awaiting plan…</div>}
                {run.log.map((l, i) => (
                  <div className="ln" key={i}>
                    <span className="t">{l.time}</span> <span className="k">{l.kind}</span> {l.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="panel tight">
              <h3>Run metrics</h3>
              <Metrics
                columns={2}
                items={[
                  { value: String(run.metrics.toolCalls), label: "tool calls" },
                  { value: formatTokens(run.metrics.tokens), label: "tokens" },
                  { value: `${run.metrics.subagentsActive} / ${run.subagents.length}`, label: "subagents" },
                  { value: `$${run.metrics.cost.toFixed(2)}`, label: "est. cost" },
                ]}
              />
            </div>

            <div className="panel tight">
              <h3>Engine</h3>
              <p className="note">
                LangGraph graph · Anthropic SDK (adaptive thinking, streamed) · Tavily search tool.
                Subagents run with isolated context; findings consolidated back to the lead before
                synthesis.
              </p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
