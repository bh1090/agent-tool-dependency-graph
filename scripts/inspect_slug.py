import json
import sys
from pathlib import Path

if len(sys.argv) < 2:
    raise SystemExit("Usage: python scripts/inspect_slug.py <slug>")

slug = sys.argv[1]
data = json.loads(Path("out/raw-tools-unknown.json").read_text(encoding="utf-8"))
for tool in data:
    if tool.get("slug") == slug:
        print("NAME:", tool.get("name"))
        print("SLUG:", tool.get("slug"))
        print("TOOLKIT:", tool.get("toolkit"))
        print("INPUT:")
        print(json.dumps(tool.get("inputParameters"), indent=2))
        print("OUTPUT:")
        print(json.dumps(tool.get("outputParameters"), indent=2))
        break
else:
    print("Not found")
