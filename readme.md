# Tool Dependency Graph for Agentic Frameworks

A schema-driven tool dependency mapping engine designed to analyze, structure, and visualize multi-toolkit action graphs for autonomous agents. The system ingests JSON tool definitions from Composio toolkits (optimized for Google Super and GitHub APIs) and constructs a deterministic map of execution precursors, cross-tool dependencies, and human-in-the-loop validation checkpoints.

## Project Overview

When autonomous LLM agents execute multi-step tasks, sequential tool invocation often fails if required parameters are nested or missing from the immediate context. This project addresses runtime resolution failures by analyzing schemas statically to build a pre-execution dependency graph.

### Core Functionality

* **Schema-Based Dependency Extraction:** Parses input and output JSON schemas to map explicit field-level requirements (e.g., binding a `message_id` output from an email tool to the required input field of a downstream processing payload).
* **Bounded String Heuristics:** Supplements implicit or missing metadata schemas using targeted keyword and description matching, bounded strictly to prevent over-mapping and maintain graph legibility.
* **Fallback Boundaries (`USER_INPUT`):** Routes unresolvable parameters (such as a dynamic `thread_id` or an unreferenced `issue_number`) to a dedicated `USER_INPUT` node, explicitly defining where an agent must halt autonomy to capture external parameters.
* **High-Density Visualizations:** Compiles Mermaid (.mmd) topology diagrams alongside a standalone HTML viewer using decoupled graph-trimming algorithms to ensure complex, large-scale APIs remain readable without hitting system memory bottlenecks.

---

## System Architecture

The pipeline processes toolkit schemas through three distinct operational phases:

1. **Ingestion:** Pulls tool definitions dynamically via API or processes local mock schemas for offline verification.
2. **Analysis Enforcer:** Evaluates input/output parameter types, assigning required parameter definitions as graph targets (sinks) and returned parameters as dependencies (sources).
3. **Graph Compilation:** Emits directional data mappings flowing from Source Tool to Target Tool, or from USER_INPUT to Target Tool.

---

## Getting Started

### Prerequisites
* Bun Runtime
* Composio API Credentials

### Installation
```bash
git clone [https://github.com/YOUR_USERNAME/dep-graph.git](https://github.com/YOUR_USERNAME/dep-graph.git)
cd dep-graph

bun install