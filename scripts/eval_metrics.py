import json
from collections import Counter
from pathlib import Path

GRAPH_PATH = Path("out/graph.json")
if not GRAPH_PATH.exists():
    raise SystemExit("graph.json not found at out/graph.json")

data = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))

nodes = data.get("nodes", [])
edges = data.get("edges", [])
unresolved = data.get("unresolvedInputs", [])

node_ids = {node.get("id") for node in nodes}
edge_count = len(edges)
node_count = len(nodes)

density = edge_count / node_count if node_count else 0

self_edges = [e for e in edges if e.get("from") == e.get("to")]
user_edges = [e for e in edges if e.get("from") == "USER_INPUT"]

out_degree = Counter(e.get("from") for e in edges)

print("Graph metrics")
print("- nodes:", node_count)
print("- edges:", edge_count)
print("- density (edges per node):", round(density, 2))
print("- unresolved inputs:", len(unresolved))
print("- self-edges:", len(self_edges))
print("- USER_INPUT edges:", len(user_edges))

print("\nTop 10 hubs (by out-degree)")
for node_id, count in out_degree.most_common(10):
    name = next((n.get("name") for n in nodes if n.get("id") == node_id), node_id)
    print(f"- {name} ({node_id}): {count}")

print("\nMissing node references")
missing_from = [e for e in edges if e.get("from") not in node_ids]
missing_to = [e for e in edges if e.get("to") not in node_ids]
print("- edges with missing 'from' node:", len(missing_from))
print("- edges with missing 'to' node:", len(missing_to))
