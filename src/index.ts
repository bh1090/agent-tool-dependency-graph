import { Composio } from "@composio/core";
import { mkdir, readFile, writeFile } from "fs/promises";
import { buildGraph, normalizeTools, type GraphOptions } from "./graph";
import { renderMermaid } from "./mermaid";

type CliOptions = {
  command: "fetch" | "build" | "all";
  toolkits: string[];
  limit: number;
  outDir: string;
  fromFile: string[];
  allowCrossToolkit: boolean;
  includeUserInputs: boolean;
  minConfidence: GraphOptions["minConfidence"];
};

function parseArgs(argv: string[]): CliOptions {
  const command = (argv[0] as CliOptions["command"]) ?? "all";
  const options: CliOptions = {
    command,
    toolkits: ["googlesuper", "github"],
    limit: 1000,
    outDir: "out",
    fromFile: [],
    allowCrossToolkit: false,
    includeUserInputs: true,
    minConfidence: "medium",
  };

  const args = argv.slice(1);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const next = args[i + 1];
    if (!arg) {
      continue;
    }
    switch (arg) {
      case "--toolkits":
        if (next) {
          options.toolkits = next.split(",").map((value) => value.trim());
          i += 1;
        }
        break;
      case "--limit":
        if (next && !Number.isNaN(Number(next))) {
          options.limit = Number(next);
          i += 1;
        }
        break;
      case "--out-dir":
        if (next) {
          options.outDir = next;
          i += 1;
        }
        break;
      case "--from-file":
        if (next) {
          options.fromFile = next.split(",").map((value) => value.trim());
          i += 1;
        }
        break;
      case "--cross-toolkit":
        options.allowCrossToolkit = true;
        break;
      case "--include-user-inputs":
        options.includeUserInputs = true;
        break;
      case "--min-confidence":
        if (next === "high" || next === "medium" || next === "low") {
          options.minConfidence = next;
          i += 1;
        }
        break;
      default:
        break;
    }
  }

  return options;
}

async function fetchTools(toolkits: string[], limit: number, outDir: string) {
  const composio = new Composio();
  await mkdir(outDir, { recursive: true });

  const rawTools = await composio.tools.getRawComposioTools({
    toolkits,
    limit,
  });

  const grouped: Record<string, unknown[]> = {};
  for (const tool of rawTools) {
    const toolkit =
      typeof tool.toolkit === "string" && tool.toolkit.length > 0
        ? tool.toolkit
        : "unknown";
    grouped[toolkit] = grouped[toolkit] ?? [];
    grouped[toolkit]?.push(tool);
  }

  const outputPaths: string[] = [];
  for (const [toolkit, tools] of Object.entries(grouped)) {
    const filePath = `${outDir}/raw-tools-${toolkit}.json`;
    await writeFile(filePath, JSON.stringify(tools, null, 2), "utf-8");
    outputPaths.push(filePath);
  }

  return { rawTools, outputPaths };
}

async function loadRawTools(files: string[]): Promise<Record<string, unknown>[]> {
  const tools: Record<string, unknown>[] = [];
  for (const filePath of files) {
    const contents = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(contents);
    if (Array.isArray(parsed)) {
      tools.push(...parsed);
    }
  }
  return tools;
}

async function buildGraphOutputs(
  rawTools: Record<string, unknown>[],
  outDir: string,
  options: GraphOptions,
) {
  await mkdir(outDir, { recursive: true });
  const normalized = normalizeTools(rawTools);
  const graph = buildGraph(normalized, options);

  await writeFile(`${outDir}/graph.json`, JSON.stringify(graph, null, 2), "utf-8");
  await writeFile(`${outDir}/graph.mmd`, renderMermaid(graph), "utf-8");

  const toolkitGroups = new Map<string, Set<string>>();
  for (const node of graph.nodes) {
    const ids = toolkitGroups.get(node.toolkit) ?? new Set<string>();
    ids.add(node.id);
    toolkitGroups.set(node.toolkit, ids);
  }

  for (const [toolkit, ids] of toolkitGroups) {
    const nodes = graph.nodes.filter((node) => ids.has(node.id));
    const edges = graph.edges.filter(
      (edge) => ids.has(edge.from) && ids.has(edge.to),
    );
    const subset = {
      ...graph,
      nodes,
      edges,
      stats: {
        ...graph.stats,
        nodeCount: nodes.length,
        edgeCount: edges.length,
      },
    };
    const safeToolkit = toolkit.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    await writeFile(
      `${outDir}/graph-${safeToolkit}.json`,
      JSON.stringify(subset, null, 2),
      "utf-8",
    );
    await writeFile(
      `${outDir}/graph-${safeToolkit}.mmd`,
      renderMermaid(subset),
      "utf-8",
    );

    const toolkitMaxNodes = 200;
    if (nodes.length > toolkitMaxNodes) {
      const slimNodes = nodes.slice(0, toolkitMaxNodes);
      const allowed = new Set(slimNodes.map((node) => node.id));
      const slimEdges = edges.filter(
        (edge) => allowed.has(edge.from) && allowed.has(edge.to),
      );
      const slimSubset = {
        ...subset,
        nodes: slimNodes,
        edges: slimEdges,
        stats: {
          ...subset.stats,
          nodeCount: slimNodes.length,
          edgeCount: slimEdges.length,
        },
      };
      await writeFile(
        `${outDir}/graph-${safeToolkit}-slim.mmd`,
        renderMermaid(slimSubset),
        "utf-8",
      );
    }
  }

  const maxNodes = 250;
  if (graph.nodes.length > maxNodes) {
    const slimNodes = graph.nodes.slice(0, maxNodes);
    const allowed = new Set(slimNodes.map((node) => node.id));
    const slimEdges = graph.edges.filter(
      (edge) => allowed.has(edge.from) && allowed.has(edge.to),
    );
    const slimGraph = {
      ...graph,
      nodes: slimNodes,
      edges: slimEdges,
      stats: {
        ...graph.stats,
        nodeCount: slimNodes.length,
        edgeCount: slimEdges.length,
      },
    };
    await writeFile(
      `${outDir}/graph-slim.mmd`,
      renderMermaid(slimGraph),
      "utf-8",
    );
  }

  return graph;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const graphOptions: GraphOptions = {
    allowCrossToolkit: options.allowCrossToolkit,
    includeUserInputs: options.includeUserInputs,
    minConfidence: options.minConfidence,
  };

  if (options.command === "fetch") {
    const result = await fetchTools(options.toolkits, options.limit, options.outDir);
    console.log(`Fetched ${result.rawTools.length} tools.`);
    console.log(`Wrote raw tools to: ${result.outputPaths.join(", ")}`);
    return;
  }

  if (options.command === "build") {
    const fromFiles =
      options.fromFile.length > 0
        ? options.fromFile
        : options.toolkits.map((toolkit) => `${options.outDir}/raw-tools-${toolkit}.json`);
    const rawTools = await loadRawTools(fromFiles);
    const graph = await buildGraphOutputs(rawTools, options.outDir, graphOptions);
    console.log(`Graph built with ${graph.nodes.length} nodes and ${graph.edges.length} edges.`);
    return;
  }

  const fetchResult = await fetchTools(options.toolkits, options.limit, options.outDir);
  const graph = await buildGraphOutputs(fetchResult.rawTools, options.outDir, graphOptions);
  console.log(`Graph built with ${graph.nodes.length} nodes and ${graph.edges.length} edges.`);
}

await main();
