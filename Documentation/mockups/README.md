# DeepResearch — UI Mockups

Static, self-contained HTML mockups of the DeepResearch product. They visualize the
orchestrator-worker flow from Anthropic's
[multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system):
**Plan → Parallel search → Synthesize → Cite → Deliver**.

## Open them
No build step, no dependencies. Open [index.html](index.html) in a browser (it's a
clickable gallery linking every screen), or open any file directly.

## Screens
| # | File | Shows |
|---|---|---|
| Gallery | [index.html](index.html) | Links to all screens |
| 01 | [01-query.html](01-query.html) | Query input / landing — depth, effort, max-subagents, examples |
| 02 | [02-research-progress.html](02-research-progress.html) | Live run — pipeline stages, parallel subagent cards, lead orchestrator log, run metrics |
| 03 | [03-report.html](03-report.html) | Final synthesized report with inline citation markers + source preview |
| 04 | [04-sources.html](04-sources.html) | Sources & citations — claim ↔ source spans, grouped by subagent, exports |
| 05 | [05-history.html](05-history.html) | History dashboard — past runs, status, tokens, cost, quality |

`assets/styles.css` — shared dark design system (the only shared file).

## Maps to the architecture
- **Lead orchestrator** (`opus-4-8`) — plans, spawns subagents, synthesizes → screens 02, 03.
- **Parallel subagents** (`sonnet-4-6`, 3–5) — independent Tavily searches → screen 02.
- **Citation agent** (`opus-4-8`) — attaches source spans to claims → screens 03, 04.
- **Routing** (`haiku-4-5`) — light classification.
- **Eval (LangSmith)** — offline golden set + online LLM-as-judge → screens 04, 05.

> Content is illustrative placeholder data, not real research output.
