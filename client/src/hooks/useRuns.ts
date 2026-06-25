// TanStack Query hooks over the backend API. Query keys are centralized so the
// SSE stream hook can write straight into the same cache.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { CreateRunRequest, RunDetail, RunSummary, Source } from "../api";

export const qk = {
  runs: ["runs"] as const,
  run: (id: string) => ["run", id] as const,
  sources: (id: string) => ["run", id, "sources"] as const,
};

export function useHistory() {
  return useQuery<RunSummary[]>({ queryKey: qk.runs, queryFn: () => api.listRuns() });
}

export function useRun(id: string | undefined) {
  return useQuery<RunDetail>({
    queryKey: qk.run(id ?? ""),
    queryFn: () => api.getRun(id as string),
    enabled: !!id,
  });
}

export function useSources(id: string | undefined) {
  return useQuery<Source[]>({
    queryKey: qk.sources(id ?? ""),
    queryFn: () => api.getSources(id as string),
    enabled: !!id,
  });
}

export function useCreateRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateRunRequest) => api.createRun(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.runs }),
  });
}
