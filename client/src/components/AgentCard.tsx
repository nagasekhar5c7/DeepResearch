import type { Subagent } from "../api";
import { SubagentStatusBadge } from "./Badge";

export function AgentCard({ agent }: { agent: Subagent }) {
  return (
    <div className="card agent" style={{ borderLeftColor: `var(--${agent.tier})` }}>
      <div className="ahead">
        <span className="title">{agent.title}</span>
        <SubagentStatusBadge status={agent.status} />
      </div>
      <div className="task">{agent.task}</div>
      <div className="bar">
        <i style={{ width: `${agent.progress}%` }} />
      </div>
      <div className="toolline">{agent.toolLine}</div>
    </div>
  );
}
