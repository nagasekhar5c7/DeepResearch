import type { Source } from "../api";
import { Badge } from "./Badge";

export function SourceItem({ source, showQuote = true }: { source: Source; showQuote?: boolean }) {
  return (
    <div className="source" id={`s${source.n}`}>
      <div className="snum">{source.n}</div>
      <div>
        <div className="stitle">{source.title}</div>
        <div className="surl">{source.url}</div>
        {showQuote && source.quote && <div className="squote">"{source.quote}"</div>}
        {showQuote && (
          <div className="note" style={{ marginTop: 6 }}>
            cited by: {source.citedBy}
            {source.location && (
              <>
                {" · "}
                <span className="mono">{source.location}</span>
              </>
            )}{" "}
            ·{" "}
            <Badge variant={source.subagentTier}>{source.subagentId}</Badge>
          </div>
        )}
      </div>
    </div>
  );
}
