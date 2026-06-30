import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Topbar } from "../components/Topbar";
import { StatusBadge } from "../components/Badge";
import { Metrics } from "../components/Metrics";
import { formatTokens } from "../lib/format";
import { useHistory } from "../hooks/useRuns";
import type { RunSummary } from "../api";

function rowHref(r: RunSummary): string {
  return r.status === "running" ? `/runs/${r.id}` : `/runs/${r.id}/report`;
}

export function HistoryScreen() {
  const navigate = useNavigate();
  const { data: runs = [], isLoading } = useHistory();
  const [search, setSearch] = useState("");

  const filtered = useMemo(
    () => runs.filter((r) => r.query.toLowerCase().includes(search.toLowerCase())),
    [runs, search]
  );

  return (
    <>
      <Topbar
        right={
          <Link className="btn sm primary" to="/" style={{ color: "inherit" }}>
            + New research
          </Link>
        }
      />
      <main className="wrap" style={{ paddingTop: 28, paddingBottom: 72 }}>
        <div className="eyebrow">Workspace</div>
        <h1>Research history</h1>

        <div className="sp-16" />
        <Metrics
          items={[
            { value: String(runs.length), label: "total runs" },
            { value: "96%", label: "claims sourced (avg)" },
            { value: "2m 41s", label: "median time" },
            { value: "$1.92", label: "median cost" },
          ]}
        />

        <div className="sp-24" />

        <div className="panel">
          <div className="row spread">
            <div className="row wrap-w">
              <span className="chip">
                Status: <b style={{ color: "var(--text)" }}>All</b>
              </span>
              <span className="chip">
                Range: <b style={{ color: "var(--text)" }}>Last 30d</b>
              </span>
            </div>
            <input
              className="field"
              style={{ maxWidth: 260, padding: "8px 12px" }}
              placeholder="Search queries…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="sp-16" />
          <table className="table">
            <thead>
              <tr>
                <th>Query</th>
                <th>Status</th>
                <th>Subagents</th>
                <th>Sources</th>
                <th>Tokens</th>
                <th>Cost</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} onClick={() => navigate(rowHref(r))} style={{ cursor: "pointer" }}>
                  <td className="qcell">
                    {r.query} <span className="faint">#{r.id}</span>
                  </td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td>{r.subagents}</td>
                  <td>{r.sources ?? "—"}</td>
                  <td>{formatTokens(r.tokens)}</td>
                  <td>${r.cost.toFixed(2)}</td>
                  <td className="muted">{r.when}</td>
                </tr>
              ))}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No runs match "{search}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="sp-16" />
        <p className="note">
          Runs and traces also flow to LangSmith — offline golden-set scoring (50 queries) + online
          LLM-as-judge.
        </p>
      </main>
    </>
  );
}
