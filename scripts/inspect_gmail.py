import json
from pathlib import Path

path = Path("out/raw-tools-unknown.json")
if not path.exists():
    raise SystemExit("raw-tools-unknown.json not found")

data = json.loads(path.read_text(encoding="utf-8"))

needle = "gmail"
results = []
for tool in data:
    slug = str(tool.get("slug", ""))
    name = str(tool.get("name", ""))
    toolkit = tool.get("toolkit", {})
    toolkit_slug = toolkit.get("slug") if isinstance(toolkit, dict) else ""
    if needle in slug.lower() or needle in name.lower() or "google" in str(toolkit_slug).lower():
        results.append(tool)

for tool in results[:10]:
    print("NAME:", tool.get("name"))
    print("SLUG:", tool.get("slug"))
    print("INPUT:")
    print(json.dumps(tool.get("inputParameters"), indent=2))
    print("OUTPUT:")
    print(json.dumps(tool.get("outputParameters"), indent=2))
    print("--")

print(f"Total Gmail-like tools: {len(results)}")
