import json
from pathlib import Path

data = json.loads(Path("out/raw-tools-unknown.json").read_text(encoding="utf-8"))

matches = []
for tool in data:
    name = str(tool.get("name", ""))
    desc = str(tool.get("description", ""))
    if "gmail" in name.lower() or "gmail" in desc.lower():
        matches.append(tool)

print(f"Gmail-like tools by name/desc: {len(matches)}")
for tool in matches[:30]:
    print(tool.get("slug"), "-", tool.get("name"))
