import json
from pathlib import Path

data = json.loads(Path("out/raw-tools-unknown.json").read_text(encoding="utf-8"))

matches = []
for tool in data:
    toolkit = tool.get("toolkit")
    toolkit_slug = toolkit.get("slug") if isinstance(toolkit, dict) else ""
    name = str(tool.get("name", ""))
    desc = str(tool.get("description", ""))
    if "google" in str(toolkit_slug).lower() and "thread" in (name + " " + desc).lower():
        matches.append(tool)

print(f"Google tools with 'thread' in name/desc: {len(matches)}")
for tool in matches[:30]:
    print(tool.get("slug"), "-", tool.get("name"))
