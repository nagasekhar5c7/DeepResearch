import type { ModelTier, RunStatus, SubagentStatus } from "../api";

type Variant = "" | "ok" | "run" | "warn" | ModelTier;

export function Badge({ variant = "", children }: { variant?: Variant; children: React.ReactNode }) {
  return (
    <span className={`badge ${variant}`.trim()}>
      <span className="dot" />
      {children}
    </span>
  );
}

const statusVariant: Record<RunStatus, Variant> = {
  running: "run",
  complete: "ok",
  partial: "warn",
  failed: "warn",
};

export function StatusBadge({ status }: { status: RunStatus }) {
  return <Badge variant={statusVariant[status]}>{status}</Badge>;
}

const subVariant: Record<SubagentStatus, Variant> = {
  pending: "",
  searching: "run",
  done: "ok",
};

export function SubagentStatusBadge({ status }: { status: SubagentStatus }) {
  const label = status === "searching" ? "searching" : status === "done" ? "done" : "queued";
  return <Badge variant={subVariant[status]}>{label}</Badge>;
}
