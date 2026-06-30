import type { Stage } from "../api";

function node(stage: Stage, index: number) {
  if (stage.state === "done") return "✓";
  if (stage.state === "active") return "●";
  return String(index + 1);
}

export function Pipeline({ stages }: { stages: Stage[] }) {
  return (
    <div className="pipeline">
      {stages.map((s, i) => (
        <div key={s.id} className={`stage ${s.state === "pending" ? "" : s.state}`.trim()}>
          <div className="node">{node(s, i)}</div>
          <div className="lbl">{s.label}</div>
        </div>
      ))}
    </div>
  );
}
