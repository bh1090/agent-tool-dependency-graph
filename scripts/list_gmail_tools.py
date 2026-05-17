import json
from pathlib import Path

data = json.loads(Path("out/raw-tools-unknown.json").read_text(encoding="utf-8"))

gmail = [t for t in data if "GMAIL" in str(t.get("slug", ""))]
print(f"GMAIL tools: {len(gmail)}")
for tool in gmail[:20]:
    print(tool.get("slug"), "-", tool.get("name"))
