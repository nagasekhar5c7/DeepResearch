import { useEffect } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { Topbar } from "../components/Topbar";
import { Badge } from "../components/Badge";
import { Metrics } from "../components/Metrics";
import { SourceItem } from "../components/SourceItem";
import { LoadError } from "../components/LoadError";
import { useRun, useSources } from "../hooks/useRuns";
import type { Source } from "../api";

function bySubagent(sources: Source[]) {
  const map = new Map<string, { id: string; tier: Source["subagentTier"]; count: number }>();
  for (const s of sources) {
    const cur = map.get(s.subagentId);
    if (cur) cur.count += 1;
    else map.set(s.subagentId, { id: s.subagentId, tier: s.subagentTier, count: 1 });
  }
  return [...map.values()];
}

export function SourcesScreen() {
  const { id } = useParams<{ id: string }>();
  const { hash } = useLocation();
  const { data: run, isLoading, isError } = useRun(id);
  const { data: sources = [] } = useSources(id);

  // Honor #s<n> deep-links from the report's citation markers.
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.style.transition = "background .4s";
      el.style.background = "#16243f";
      const t = setTimeout(() => (el.style.background = ""), 1200);
      return () => clearTimeout(t);
    }
  }, [hash, run]);

  if (isError) {
    return <LoadError id={id} kind="sources" />;
  }

  if (isLoading || !run) {
    return (
      <>
        <Topbar />
        <main className="wrap" style={{ paddingTop: 28 }}>
          <p className="muted">Loading sources…</p>
        </main>
      </>
    );
  }

  const groups = bySubagent(sources);

  return (
    <>
      <Topbar
        right={
          <Link className="btn sm" to={`/runs/${run.id}/report`}>
            ← Back to report
          </Link>
        }
      />
      <main className="wrap" style={{ paddingTop: 28, paddingBottom: 72 }}>
        <div className="eyebrow">Provenance · Run #{run.id}</div>
        <h1>Sources &amp; citations</h1>
        <p className="lede">
          Each source span was attached by the citation agent (opus-4-8) and linked to a specific
          claim in the report.
        </p>

        <div className="sp-16" />
        <div className="row wrap-w">
          <Badge variant="ok">{sources.length} sources</Badge>
          <Badge>27 claim ↔ span links</Badge>
          <span className="chip">
            Filter: <b style={{ color: "var(--text)" }}>All</b>
          </span>
          <span className="chip">
            Sort: <b style={{ color: "var(--text)" }}>Citation order</b>
          </span>
        </div>

        <div className="sp-24" />

        <div className="grid-2">
          <div className="panel">
            <h3>All sources</h3>
            <div className="sp-8" />
            {sources.map((s) => (
              <SourceItem key={s.n} source={s} />
            ))}
          </div>

          <div className="stack">
            <div className="panel tight">
              <h3>By subagent</h3>
              <div className="stack" style={{ gap: 8 }}>
                {groups.map((g) => (
                  <div className="row spread" key={g.id}>
                    <Badge variant={g.tier}>{g.id}</Badge>
                    <span className="muted">
                      {g.count} source{g.count === 1 ? "" : "s"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel tight">
              <h3>Citation quality</h3>
              <Metrics
                columns={2}
                items={[
                  { value: "100%", label: "claims sourced" },
                  { value: "0", label: "dead links" },
                ]}
              />
              <div className="sp-8" />
              <p className="note">
                Online eval (LLM-as-judge) flags unsupported claims; offline golden set checks span
                accuracy.
              </p>
            </div>

            <div className="panel tight">
              <h3>Export</h3>
              <div className="row wrap-w">
                <button className="btn sm">BibTeX</button>
                <button className="btn sm">CSV</button>
                <button className="btn sm">JSON</button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
