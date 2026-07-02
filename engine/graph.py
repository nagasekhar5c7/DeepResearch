"""Builds the LangGraph StateGraph for the research pipeline."""
from __future__ import annotations

from langgraph.graph import END, StateGraph

from .agents.citation import cite_node
from .agents.lead import decompose_node
from .agents.subagent import search_node
from .agents.synthesizer import synthesize_node
from .state import ResearchState


def build_graph():
    """Return a compiled LangGraph graph (in-memory, no checkpointing)."""
    g = StateGraph(ResearchState)

    g.add_node("decompose", decompose_node)
    g.add_node("search", search_node)
    g.add_node("synthesize", synthesize_node)
    g.add_node("cite", cite_node)

    g.set_entry_point("decompose")
    g.add_edge("decompose", "search")
    g.add_edge("search", "synthesize")
    g.add_edge("synthesize", "cite")
    g.add_edge("cite", END)

    return g.compile()
