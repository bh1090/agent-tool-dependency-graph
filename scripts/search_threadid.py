import json
from pathlib import Path

data = json.loads(Path("out/raw-tools-unknown.json").read_text(encoding="utf-8"))

hits = []
for tool in data:
    blob = json.dumps(tool)
    if "threadId" in blob or "thread_id" in blob:
        hits.append(tool)

print(f"Tools mentioning threadId/thread_id: {len(hits)}")
for tool in hits[:20]:
    print(tool.get("slug"), "-", tool.get("name"))
