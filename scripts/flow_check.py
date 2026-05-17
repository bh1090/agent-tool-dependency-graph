import json
from pathlib import Path

GRAPH_PATH = Path("out/graph.json")
if not GRAPH_PATH.exists():
    raise SystemExit("graph.json not found at out/graph.json")

data = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))

nodes = {n.get("id"): n for n in data.get("nodes", [])}
edges = data.get("edges", [])


def show_edges(label, toolkit=None, limit=8):
    matches = [e for e in edges if (e.get("label") or "").lower() == label]
    if toolkit:
        matches = [
            e
            for e in matches
            if nodes.get(e.get("to"), {}).get("toolkit") == toolkit
        ]
    print(f"{label} edges (toolkit={toolkit or 'any'}): {len(matches)}")
    for edge in matches[:limit]:
        src = nodes.get(edge.get("from"), {}).get("name", edge.get("from"))
        dst = nodes.get(edge.get("to"), {}).get("name", edge.get("to"))
        print(f"  {src} -> {dst} (confidence={edge.get('confidence')})")
    if len(matches) > limit:
        print("  ...")


print("Manual spot checks")
show_edges("thread_id", toolkit="googlesuper")
show_edges("thread_id", toolkit="github")
show_edges("issue_number", toolkit="github")
show_edges("comment_id", toolkit="github")
show_edges("message_id", toolkit="googlesuper")
