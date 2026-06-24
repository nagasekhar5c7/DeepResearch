# DeepResearch — Technical Architecture (LangGraph)

> KB doc. Maps Anthropic's
> [multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)
> onto a concrete **LangGraph** graph: state schema, nodes, normal edges,
> conditional edges, the orchestrator-worker fan-out/fan-in, and the
> end-to-end user flow.

Pattern: **orchestrator-worker**. A `lead` agent decomposes the query, fans out
context-isolated `subagents` that search Tavily in parallel, fans results back
in, a `synthesizer` writes the document, a `citation` agent attaches sources.

---

## 1. User flow (end to end)

```
1. User submits query           → client (React)
2. POST /research               → server (FastAPI) opens SSE/WS stream
3. Server invokes engine graph  → graph.astream(initial_state)
4. clarify?                     → (optional) ask user to disambiguate scope
5. lead.plan                    → decompose into N subtasks + effort budget
6. spawn_subagents (fan-out)    → N parallel Send() → research_subagent
7. each subagent loop           → search Tavily → reflect → search → compress
8. collect (fan-in)             → reducer merges all subagent findings
9. lead.evaluate                → gaps? loop back to plan : proceed
10. synthesize                  → compose full document from findings
11. cite                        → CitationAgent maps every claim → source
12. stream tokens + final doc   → server → client renders w/ footnote links
```

Two control loops:

- **Inner loop** (per subagent): search → reflect → search, until that
  subagent's subtask is satisfied or its tool budget is spent.
- **Outer loop** (lead): plan → research → evaluate; if coverage gaps remain
  and the iteration budget is not exhausted, re-plan with refined subtasks.

---

## 2. Graph state

LangGraph state is a single typed dict threaded through every node. Channels
that multiple nodes write get **reducers** (the fan-in points); everything else
is last-write-wins.

```python
import operator
from typing import Annotated, Literal, Optional, TypedDict

class Source(TypedDict):
    id: str            # stable cite key, e.g. "s3"
    url: str
    title: str
    snippet: str       # extracted passage used as evidence
    score: float       # Tavily relevance
    fetched_at: str

class Subtask(TypedDict):
    id: str
    objective: str             # what to find
    output_format: str         # how to return it
    tool_guidance: str         # which tools/sources to prefer
    boundaries: str            # explicit scope limits (avoid overlap)
    status: Literal["pending", "running", "done", "failed"]

class Finding(TypedDict):
    subtask_id: str
    summary: str               # compressed result (NOT raw transcript)
    sources: list[Source]      # evidence backing this finding
    confidence: float

class ResearchState(TypedDict):
    # ---- inputs ----
    query: str
    clarified_query: Optional[str]
    effort: Literal["low", "medium", "high"]   # scales subagent count

    # ---- planning (lead writes) ----
    plan: str
    subtasks: list[Subtask]

    # ---- fan-in channels (reducers REQUIRED) ----
    findings: Annotated[list[Finding], operator.add]
    sources:  Annotated[list[Source], operator.add]
    tool_calls: Annotated[int, operator.add]   # global budget counter

    # ---- control ----
    iteration: int                              # outer-loop count
    max_iterations: int
    gaps: list[str]                             # what's still missing
    needs_more_research: bool

    # ---- outputs ----
    draft: str                                  # synthesizer output
    document: str                               # citation agent output (final)

    # ---- ops ----
    errors: Annotated[list[str], operator.add]
    trace_id: str
```

### Per-subagent (subgraph) state

Each subagent runs in an **isolated context window** (the whole point of the
pattern). It gets its own small state and returns only a compressed `Finding`
to the parent — never its raw search transcript. This is the "lightweight
reference" handoff from the article.

```python
class SubagentState(TypedDict):
    subtask: Subtask
    messages: Annotated[list, operator.add]   # private scratchpad
    scratch_sources: list[Source]
    local_tool_calls: int
    local_budget: int                         # e.g. 3-10 tool calls
    finding: Optional[Finding]                # the only thing bubbled up
```

---

## 3. Nodes

| Node | Model tier | Responsibility |
|---|---|---|
| `clarify` | `claude-haiku-4-5` | Decide if query is ambiguous; optionally ask one disambiguating question. |
| `lead_plan` | `claude-opus-4-8` | Decompose query → `subtasks[]`; set `effort` + budgets. |
| `spawn_subagents` | — (dispatch) | Fan-out: emit one `Send` per pending subtask. |
| `research_subagent` | `claude-sonnet-4-6` | Inner loop: Tavily search → reflect → search → compress to `Finding`. |
| `tavily_search` | tool | Web search tool call (inside subagent). |
| `collect` | — (barrier) | Fan-in: reducers merge `findings`/`sources`; mark subtasks done. |
| `lead_evaluate` | `claude-opus-4-8` | Inspect coverage → set `gaps`, `needs_more_research`. |
| `synthesize` | `claude-opus-4-8` | Compose `draft` document from all findings (streamed). |
| `cite` | `claude-opus-4-8` | Map every claim in `draft` → `sources` → final `document`. |

Notes:
- `research_subagent` is itself a **subgraph** (its own search↔reflect loop with
  a private state); the parent treats it as one node.
- `spawn_subagents` is not an LLM call — it's a dispatcher that returns a list of
  `Send(...)` commands, which is how LangGraph does dynamic map/fan-out.

---

## 4. Edges

### Normal (static) edges

```
START            → clarify
spawn_subagents  → research_subagent     (via Send, dynamic N)
research_subagent→ collect
synthesize       → cite
cite             → END
```

### Conditional edges

Four decision points. Each is a router function returning the next node name(s).

**A. `clarify` → {lead_plan | END}**
```python
def after_clarify(s: ResearchState):
    # If we asked the user something and need their reply, interrupt instead.
    return "lead_plan" if s.get("clarified_query") or not ambiguous(s) else "ask_user"
```

**B. `lead_plan` → fan-out (`Send` map)**  — dynamic conditional edge
```python
def dispatch(s: ResearchState):
    # One parallel branch per subtask → context-isolated subagents.
    return [
        Send("research_subagent", {"subtask": t,
                                   "local_budget": budget_for(s["effort"]),
                                   "messages": [], "local_tool_calls": 0})
        for t in s["subtasks"] if t["status"] == "pending"
    ]
```

**C. `collect` → {lead_plan | synthesize}**  — the outer research loop
```python
def route_after_collect(s: ResearchState):
    if s["needs_more_research"] and s["iteration"] < s["max_iterations"] \
       and s["tool_calls"] < GLOBAL_TOOL_BUDGET:
        return "lead_plan"          # re-plan to fill s["gaps"]
    return "synthesize"
```
(`lead_evaluate` runs inside/after `collect` to set `gaps` +
`needs_more_research`; can be a separate node with `collect → lead_evaluate`
normal edge and the conditional hung off `lead_evaluate`.)

**D. inside `research_subagent` subgraph → {tavily_search | compress}**  — inner loop
```python
def subagent_step(s: SubagentState):
    if subtask_satisfied(s) or s["local_tool_calls"] >= s["local_budget"]:
        return "compress"           # produce Finding, return to parent
    return "tavily_search"          # keep searching
```

---

## 5. Wiring (LangGraph builder)

```python
from langgraph.graph import StateGraph, START, END
from langgraph.constants import Send

g = StateGraph(ResearchState)

g.add_node("clarify", clarify)
g.add_node("lead_plan", lead_plan)
g.add_node("research_subagent", subagent_subgraph)   # compiled subgraph
g.add_node("collect", collect)
g.add_node("lead_evaluate", lead_evaluate)
g.add_node("synthesize", synthesize)
g.add_node("cite", cite)

g.add_edge(START, "clarify")
g.add_conditional_edges("clarify", after_clarify,
                        {"lead_plan": "lead_plan", "ask_user": END})

# fan-out: dynamic Send map → N parallel subagents
g.add_conditional_edges("lead_plan", dispatch, ["research_subagent"])

# fan-in: every subagent branch lands on the collect barrier
g.add_edge("research_subagent", "collect")
g.add_edge("collect", "lead_evaluate")

# outer loop OR proceed
g.add_conditional_edges("lead_evaluate", route_after_collect,
                        {"lead_plan": "lead_plan", "synthesize": "synthesize"})

g.add_edge("synthesize", "cite")
g.add_edge("cite", END)

graph = g.compile(checkpointer=checkpointer)   # checkpointer = resumable runs
```

---

## 6. Graph diagram

```mermaid
flowchart TD
    START([START]) --> clarify

    clarify -->|ambiguous| ask_user([interrupt: ask user]) --> END([END])
    clarify -->|clear| lead_plan

    lead_plan -. "Send × N (fan-out)" .-> sa1[research_subagent #1]
    lead_plan -. Send .-> sa2[research_subagent #2]
    lead_plan -. Send .-> saN[research_subagent #N]

    subgraph subagent [research_subagent — isolated context]
      direction LR
      search[tavily_search] --> reflect{satisfied or<br/>budget spent?}
      reflect -->|no| search
      reflect -->|yes| compress[compress → Finding]
    end

    sa1 --> collect
    sa2 --> collect
    saN --> collect

    collect --> lead_evaluate{gaps and<br/>budget left?}
    lead_evaluate -->|yes: re-plan| lead_plan
    lead_evaluate -->|no| synthesize

    synthesize --> cite[CitationAgent] --> END
```

---

## 7. Fan-out / fan-in mechanics

- **Fan-out** = the `Send` map from `lead_plan`. LangGraph runs each `Send`
  branch concurrently, each with its **own** `SubagentState` (separate context
  window). Mirrors "spins up 3-5 subagents in parallel rather than serially."
- **Fan-in** = the `collect` barrier. LangGraph waits for *all* dispatched
  branches, then applies the `operator.add` reducers on `findings`, `sources`,
  and `tool_calls`. Mirrors "lead agents execute subagents synchronously,
  waiting for each set to complete before proceeding."
- **Lightweight handoff** — subagents return only a compressed `Finding`
  (summary + evidence sources), never the raw transcript. Keeps the lead's
  context small and avoids the 200k truncation cliff.

---

## 8. Memory & context management

- Lead persists `plan` + `subtasks` to the **checkpointer** (durable state)
  before context grows — survives truncation and enables resume-on-error.
- Subagents have throwaway contexts; only `Finding`s persist upward.
- Long evidence bodies stored as **artifacts** (filesystem / blob); state holds
  references (`Source.id` + url), not full page text.
- `checkpointer` makes the run **resumable**: on crash, replay from last
  committed node instead of restarting (production error recovery).

---

## 9. Budgets & termination

| Guard | Field | Purpose |
|---|---|---|
| Outer iterations | `iteration < max_iterations` | Cap re-planning loops. |
| Global tool calls | `tool_calls < GLOBAL_TOOL_BUDGET` | Cost ceiling across all subagents. |
| Per-subagent calls | `local_tool_calls < local_budget` | 3–10 per the effort tier. |
| Effort tier | `effort` | low→1 subagent, medium→3, high→5+ (scales `dispatch`). |

Termination = no remaining `gaps` **OR** any budget exhausted → `synthesize`.

---

## 10. Mapping back to the article

| Article concept | Graph realization |
|---|---|
| Lead orchestrator | `lead_plan` + `lead_evaluate` (opus) |
| Decompose into subtasks (objective/format/tools/boundaries) | `Subtask` schema |
| Parallel subagents, isolated context | `Send` fan-out → `SubagentState` subgraphs (sonnet) |
| Subagent search→reflect→refine | inner conditional loop `tavily_search ↔ compress` |
| Synchronous wait for subagents | `collect` barrier + reducers |
| "Decide if more research is needed" | `route_after_collect` conditional |
| CitationAgent post-pass | `cite` node, `draft → document` |
| Lightweight references / artifacts | `Finding` + `Source.id`, not raw transcripts |
| Memory to survive 200k truncation | `checkpointer` + plan persistence |
| Resume from error | compiled checkpointer replay |
