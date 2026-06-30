import { Link } from "react-router-dom";
import type { Report } from "../api";

/** Renders a synthesized report with inline, traceable citation markers.
 *  Each marker links to the matching source span on the sources screen. */
export function ReportDoc({ report, runId }: { report: Report; runId: string }) {
  return (
    <div className="doc">
      {report.sections.map((section, si) => {
        const Heading = section.level === 2 ? "h2" : "h3";
        return (
          <div key={si}>
            <Heading>{section.heading}</Heading>
            {section.paragraphs.map((para, pi) => (
              <p key={pi}>
                {para.map((seg, gi) =>
                  seg.type === "text" ? (
                    <span key={gi}>{seg.value}</span>
                  ) : (
                    <Link key={gi} className="cite" to={`/runs/${runId}/sources#s${seg.n}`}>
                      {seg.n}
                    </Link>
                  )
                )}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}
