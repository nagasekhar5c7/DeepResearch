// Mock data ported from Documentation/mockups. Illustrative placeholder content,
// not real research output. Used by the in-app mock backend (api/mock.ts).

import type { RunDetail, RunSummary, Source, Report, Subagent, LogEntry } from "./types";

const t = (value: string) => ({ type: "text" as const, value });
const c = (n: number) => ({ type: "cite" as const, n });

const report4821: Report = {
  title: "Commercial strategies of the top 3 AI inference chip vendors, 2024–2026",
  sections: [
    {
      heading: "Executive summary",
      level: 2,
      paragraphs: [
        [
          t(
            "The inference accelerator market split into three strategic postures between 2024 and 2026: incumbency-plus-software (NVIDIA), price-aggressive challenger (AMD), and vertical in-house silicon (hyperscaler ASICs). NVIDIA retained majority datacenter share by coupling Blackwell-class hardware to a locked-in CUDA ecosystem"
          ),
          c(1),
          c(2),
          t(", while AMD competed primarily on $/token and open ROCm tooling"),
          c(4),
          t("."),
        ],
      ],
    },
    {
      heading: "NVIDIA — incumbency plus software lock-in",
      level: 3,
      paragraphs: [
        [
          t(
            "NVIDIA's 2024–2026 strategy prioritized ecosystem switching costs over per-unit price. Hyperscaler purchase commitments were front-loaded, and Blackwell pricing held a premium justified by perf-per-watt and CUDA portability"
          ),
          c(1),
          c(3),
          t("."),
        ],
      ],
    },
    {
      heading: "AMD — price-aggressive challenger",
      level: 3,
      paragraphs: [
        [
          t(
            "AMD positioned MI300/MI325 on total-cost-of-ownership, undercutting comparable NVIDIA SKUs on $/GPU-hour in several cloud listings and leaning on open software to lower migration friction"
          ),
          c(4),
          c(5),
          t(
            ". Adoption signals were strongest among cost-sensitive inference workloads rather than frontier training."
          ),
        ],
      ],
    },
    {
      heading: "Hyperscaler ASICs — vertical integration",
      level: 3,
      paragraphs: [
        [
          t(
            "Google (TPU), Amazon (Trainium/Inferentia), and Microsoft (Maia) pursued in-house silicon to compress serving cost and reduce supplier dependence, reserving merchant GPUs for burst and frontier work"
          ),
          c(7),
          c(9),
          t("."),
        ],
      ],
    },
    {
      heading: "Pricing signals",
      level: 3,
      paragraphs: [
        [
          t(
            "Across surveyed cloud listings, custom ASIC serving showed the lowest published $/token for steady-state inference, AMD undercut NVIDIA on mid-tier SKUs, and NVIDIA retained pricing power at the top of the stack"
          ),
          c(11),
          c(12),
          t("."),
        ],
      ],
    },
  ],
};

const sources4821: Source[] = [
  {
    n: 1,
    title: "NVIDIA Q4 FY25 datacenter briefing",
    url: "nvidianews.nvidia.com/news/datacenter-q4",
    quote:
      "Blackwell demand remained supply-constrained through the period, with multi-year hyperscaler commitments.",
    citedBy: "Exec summary · NVIDIA section",
    location: "page_location 2",
    subagentId: "SA-1",
    subagentTier: "sonnet",
  },
  {
    n: 2,
    title: "CUDA ecosystem & switching costs analysis",
    url: "stratechery.com/2025/cuda-moat",
    quote: "Portability of existing CUDA workloads is the dominant factor in renewal decisions.",
    citedBy: "Exec summary",
    location: "char_location 1180–1322",
    subagentId: "SA-1",
    subagentTier: "sonnet",
  },
  {
    n: 3,
    title: "Blackwell perf-per-watt deep dive",
    url: "semianalysis.com/blackwell-efficiency",
    quote: "Per-watt gains underwrite the price premium at the top SKU tier.",
    citedBy: "NVIDIA section",
    location: "",
    subagentId: "SA-1",
    subagentTier: "sonnet",
  },
  {
    n: 4,
    title: "AMD Instinct MI300 launch & TCO framing",
    url: "amd.com/en/products/accelerators/instinct/mi300",
    quote: "Positioned on total cost of ownership for large-scale inference.",
    citedBy: "Exec summary · AMD section",
    location: "",
    subagentId: "SA-2",
    subagentTier: "sonnet",
  },
  {
    n: 5,
    title: "ROCm open-tooling migration report",
    url: "phoronix.com/rocm-2026",
    quote: "Open tooling lowered migration friction for inference-only adopters.",
    citedBy: "AMD section",
    location: "",
    subagentId: "SA-2",
    subagentTier: "sonnet",
  },
  {
    n: 7,
    title: "Hyperscaler in-house silicon overview",
    url: "semianalysis.com/hyperscaler-asics",
    quote: "TPU, Trainium and Maia target steady-state serving cost compression.",
    citedBy: "ASIC section",
    location: "",
    subagentId: "SA-3",
    subagentTier: "haiku",
  },
  {
    n: 9,
    title: "Cloud provider chip strategy roundup",
    url: "theinformation.com/cloud-silicon",
    quote: "Merchant GPUs reserved for burst and frontier training.",
    citedBy: "ASIC section",
    location: "",
    subagentId: "SA-3",
    subagentTier: "haiku",
  },
  {
    n: 11,
    title: "Cloud GPU/accelerator pricing comparison",
    url: "cloudprice.io/inference",
    quote: "Custom ASIC serving showed the lowest published $/token for steady-state inference.",
    citedBy: "Pricing section",
    location: "",
    subagentId: "SA-4",
    subagentTier: "sonnet",
  },
  {
    n: 12,
    title: "Mid-tier SKU price tracker",
    url: "getdeploying.com/gpu-prices",
    quote: "AMD mid-tier SKUs undercut comparable NVIDIA listings on $/GPU-hour.",
    citedBy: "Pricing section",
    location: "",
    subagentId: "SA-4",
    subagentTier: "sonnet",
  },
];

export const completedRun: RunDetail = {
  id: "4821",
  query: "Compare the 2024–2026 commercial strategies of the top 3 AI inference chip vendors",
  status: "complete",
  controls: { depth: "Standard", effort: "high", maxSubagents: 5, recencyMonths: 18 },
  stages: [
    { id: "plan", label: "Plan", state: "done" },
    { id: "search", label: "Parallel search", state: "done" },
    { id: "synth", label: "Synthesize", state: "done" },
    { id: "cite", label: "Citations", state: "done" },
    { id: "deliver", label: "Deliver", state: "done" },
  ],
  subagents: [
    { id: "SA-1", title: "SA-1 · NVIDIA", task: "Datacenter inference roadmap, Blackwell pricing, hyperscaler commitments.", tier: "sonnet", status: "done", progress: 100, toolLine: "tavily_search ×7 · fetch ×4 · returned 9 findings" },
    { id: "SA-2", title: "SA-2 · AMD", task: "MI300/MI325 adoption, ROCm traction, design wins vs. price.", tier: "sonnet", status: "done", progress: 100, toolLine: "tavily_search ×6 · fetch ×3 · returned 8 findings" },
    { id: "SA-3", title: "SA-3 · Custom ASIC", task: "TPU / Trainium / Maia in-house strategies and cost framing.", tier: "haiku", status: "done", progress: 100, toolLine: "tavily_search ×9 · fetch ×5 · returned 11 findings" },
    { id: "SA-4", title: "SA-4 · Pricing", task: "Cross-vendor $/token & $/GPU-hr signals from cloud listings.", tier: "sonnet", status: "done", progress: 100, toolLine: "tavily_search ×5 · fetch ×2 · returned 7 findings" },
  ],
  log: [
    { time: "00:03", kind: "plan", text: "decompose → 3 vendor tracks + 1 pricing track" },
    { time: "00:05", kind: "memory", text: "saved strategy (avoid 200k ctx loss)" },
    { time: "00:06", kind: "spawn", text: "SA-1..SA-4 with task briefs" },
    { time: "00:31", kind: "recv", text: "SA-3 returned 11 findings" },
    { time: "01:48", kind: "synth", text: "compose report (opus-4-8)" },
    { time: "02:18", kind: "cite", text: "attached 14 source spans · 27 claim links" },
  ],
  metrics: { toolCalls: 48, tokens: 312_000, subagentsActive: 0, subagentsTotal: 5, cost: 1.84, elapsed: 138 },
  report: report4821,
  sources: sources4821,
  elapsedLabel: "2m 18s",
};

export const history: RunSummary[] = [
  { id: "4821", query: "Top 3 AI inference chip vendors — commercial strategy", status: "complete", subagents: 5, sources: 14, tokens: 312_000, cost: 1.84, when: "just now" },
  { id: "4820", query: "Solid-state battery commercialization 2026", status: "running", subagents: 4, sources: null, tokens: 118_000, cost: 0.71, when: "1m ago" },
  { id: "4814", query: "Stablecoin regulatory outlook — US / EU / APAC", status: "complete", subagents: 6, sources: 21, tokens: 403_000, cost: 2.41, when: "2h ago" },
  { id: "4799", query: "Leading CRISPR delivery startups & funding", status: "complete", subagents: 3, sources: 12, tokens: 188_000, cost: 1.12, when: "yesterday" },
  { id: "4781", query: "EU AI Act enforcement timeline & penalties", status: "partial", subagents: 4, sources: 9, tokens: 241_000, cost: 1.45, when: "2d ago" },
  { id: "4760", query: "Humanoid robotics — 2026 deployment landscape", status: "complete", subagents: 5, sources: 17, tokens: 356_000, cost: 2.08, when: "3d ago" },
];

export const exampleQueries = [
  "State of solid-state battery commercialization in 2026",
  "Regulatory outlook for stablecoins across US / EU / APAC",
  "Who are the leading CRISPR delivery startups and their funding?",
];

/** Subagent definitions a freshly-spawned run streams in, in order. */
export function plannedSubagents(): Subagent[] {
  return [
    { id: "SA-1", title: "SA-1 · NVIDIA", task: "Datacenter inference roadmap, Blackwell pricing, hyperscaler commitments.", tier: "sonnet", status: "pending", progress: 0, toolLine: "queued" },
    { id: "SA-2", title: "SA-2 · AMD", task: "MI300/MI325 adoption, ROCm traction, design wins vs. price.", tier: "sonnet", status: "pending", progress: 0, toolLine: "queued" },
    { id: "SA-3", title: "SA-3 · Custom ASIC", task: "TPU / Trainium / Maia in-house strategies and cost framing.", tier: "haiku", status: "pending", progress: 0, toolLine: "queued" },
    { id: "SA-4", title: "SA-4 · Pricing", task: "Cross-vendor $/token & $/GPU-hr signals from cloud listings.", tier: "sonnet", status: "pending", progress: 0, toolLine: "queued" },
  ];
}

export const plannedLog: LogEntry[] = [
  { time: "00:03", kind: "plan", text: "decompose → 3 vendor tracks + 1 pricing track" },
  { time: "00:05", kind: "memory", text: "saved strategy (avoid 200k ctx loss)" },
  { time: "00:06", kind: "spawn", text: "SA-1..SA-4 with task briefs" },
];
