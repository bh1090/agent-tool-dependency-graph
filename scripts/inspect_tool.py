import json
import sys
from pathlib import Path

if len(sys.argv) < 2:
    raise SystemExit("Usage: python scripts/inspect_tool.py <name-substring>")

needle = sys.argv[1].lower()
path = Path("out/raw-tools-unknown.json")
if not path.exists():
    raise SystemExit("raw-tools-unknown.json not found")

data = json.loads(path.read_text(encoding="utf-8"))

for tool in data:
    name = str(tool.get("name", ""))
    if needle in name.lower():
        print("NAME:", name)
        print("SLUG:", tool.get("slug"))
        print("INPUT:")
        print(json.dumps(tool.get("inputParameters"), indent=2))
        output = tool.get("outputParameters")
        print("OUTPUT:")
        print(json.dumps(output, indent=2))
        if isinstance(output, dict) and "$defs" in output:
            print("OUTPUT $defs keys:")
            print(sorted(list(output["$defs"].keys()))[:20])
        break
else:
    print("No match")
