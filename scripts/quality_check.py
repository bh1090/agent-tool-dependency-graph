import json
from pathlib import Path

GRAPH_PATH = Path("out/graph.json")
NEEDLES = [
    "thread_id",
    "issue_number",
    "message_id",
    "comment_id",
    "pull_request",
    "repo",
    "owner",
]

if not GRAPH_PATH.exists():
    raise SystemExit("graph.json not found at out/graph.json")

data = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))
edges = data.get("edges", [])

for key in NEEDLES:
    items = [
        edge
        for edge in edges
        if (edge.get("label") or "").lower() == key
    ]
    print(f"{key}: {len(items)} edges")
    for edge in items[:8]:
        print(
            f"  {edge.get('from')} -> {edge.get('to')} "
            f"(label={edge.get('label')}, confidence={edge.get('confidence')})"
        )
    if len(items) > 8:
        print("  ...")
