// Subscribes to a run's SSE stream and folds each event into the TanStack Query
// cache for qk.run(id). Components read the run via useRun(); this hook keeps it
// live. No polling — the stream drives all updates until it reports `done`.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { RunDetail, RunStreamEvent } from "../api";
import { qk } from "./useRuns";

function reduce(run: RunDetail, ev: RunStreamEvent): RunDetail {
  switch (ev.type) {
    case "stage":
      return { ...run, stages: ev.stages };
    case "subagent": {
      const exists = run.subagents.some((s) => s.id === ev.subagent.id);
      return {
        ...run,
        subagents: exists
          ? run.subagents.map((s) => (s.id === ev.subagent.id ? ev.subagent : s))
          : [...run.subagents, ev.subagent],
      };
    }
    case "log":
      return { ...run, log: [...run.log, ev.entry] };
    case "metrics":
      return { ...run, metrics: ev.metrics };
    case "status":
      return { ...run, status: ev.status };
    case "done":
      return run;
  }
}

export type StreamState = "open" | "done" | "error";

/** Live-streams run `id` into the cache. Returns the connection state. */
export function useRunStream(id: string | undefined): StreamState {
  const qc = useQueryClient();
  const [state, setState] = useState<StreamState>("open");

  useEffect(() => {
    if (!id) return;
    setState("open");

    // Ensure the run is in cache before events arrive (cheap on the mock).
    api
      .getRun(id)
      .then((run) => qc.setQueryData(qk.run(id), run))
      .catch(() => {});

    const unsubscribe = api.streamRun(id, {
      onEvent: (ev) => {
        if (ev.type === "done") {
          // Pull the finalized run (report + sources) once the stream closes.
          api.getRun(id).then((run) => qc.setQueryData(qk.run(id), run)).catch(() => {});
          qc.invalidateQueries({ queryKey: qk.sources(id) });
          setState("done");
          return;
        }
        qc.setQueryData<RunDetail>(qk.run(id), (prev) => (prev ? reduce(prev, ev) : prev));
      },
      onError: () => setState("error"),
    });

    return unsubscribe;
  }, [id, qc]);

  return state;
}
