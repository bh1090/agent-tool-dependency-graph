import type { Graph } from "./graph";

function sanitizeId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export function renderMermaid(graph: Graph): string {
  const lines: string[] = ["flowchart LR"];
  const nodeIds = new Map<string, string>();

  graph.nodes.forEach((node, index) => {
    const id = `${sanitizeId(node.id)}_${index}`;
    nodeIds.set(node.id, id);
    const label = `${node.name}\n(${node.toolkit})`;
    lines.push(`  ${id}["${label}"]`);
  });

  for (const edge of graph.edges) {
    const from = nodeIds.get(edge.from);
    const to = nodeIds.get(edge.to);
    if (!from || !to) {
      continue;
    }
    lines.push(`  ${from} -->|${edge.label}| ${to}`);
  }

  return lines.join("\n");
}
