// Backend selector. Re-exports the contract types and picks the mock or real
// implementation from VITE_USE_MOCK. The rest of the app imports only from here.

export * from "./types";
import type {
  CreateRunRequest,
  CreateRunResponse,
  RunDetail,
  RunStreamEvent,
  RunSummary,
  Source,
} from "./types";

export interface RunStreamHandlers {
  onEvent: (event: RunStreamEvent) => void;
  onError?: (error: unknown) => void;
}

/** The surface every backend (mock or HTTP) implements. */
export interface DeepResearchApi {
  createRun(req: CreateRunRequest): Promise<CreateRunResponse>;
  getRun(id: string): Promise<RunDetail>;
  getSources(id: string): Promise<Source[]>;
  listRuns(): Promise<RunSummary[]>;
  /** Subscribe to the run's event stream. Returns an unsubscribe fn. */
  streamRun(id: string, handlers: RunStreamHandlers): () => void;
}

const useMock = import.meta.env.VITE_USE_MOCK !== "0";

// Lazy-importing keeps both backends tree-shakeable; here both are tiny so we
// select eagerly for simplicity.
import { mockApi } from "./mock";
import { httpApi } from "./http";

export const api: DeepResearchApi = useMock ? mockApi : httpApi;
export const usingMock = useMock;
