import { Link } from "react-router-dom";
import { Topbar } from "./Topbar";

const LABELS = {
  run: "this run",
  report: "this report",
  sources: "these sources",
} as const;

export function LoadError({ id, kind }: { id?: string; kind: keyof typeof LABELS }) {
  return (
    <>
      <Topbar />
      <main className="wrap" style={{ paddingTop: 28 }}>
        <p className="muted" role="alert">
          Couldn't load {LABELS[kind]}
          {id ? ` (run #${id})` : ""}. The run may not exist or the server is unreachable.{" "}
          <Link to="/history">Back to history →</Link>
        </p>
      </main>
    </>
  );
}
