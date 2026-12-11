#!/usr/bin/env python3
"""Rebuild assets/icons/icons.json from an unpacked lucide-static package. Standard library only.

    npm pack lucide-static && tar xzf lucide-static-*.tgz
    python scripts/build_icon_set.py package [--add name ...]

Keeps the names already in icons.json, adds any given with --add, and copies
each icon's shapes and search tags. Check new icons on a printed card: the set
only holds icons that stay readable at 5 mm.
"""
import argparse
import json
from pathlib import Path
import re

ICONS = Path(__file__).resolve().parents[1] / "assets/icons/icons.json"


def shapes(svg_file):
    """The shapes inside one icon's <svg>, on one line."""
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg_file.read_text(encoding="utf-8"), re.S).group(1)
    return re.sub(r"\s+", " ", re.sub(r">\s+<", "><", inner)).strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("package", type=Path, help="unpacked lucide-static package folder")
    parser.add_argument("--add", nargs="*", default=[])
    args = parser.parse_args()
    tags = json.loads((args.package / "tags.json").read_text(encoding="utf-8"))
    version = json.loads((args.package / "package.json").read_text(encoding="utf-8"))["version"]
    current = json.loads(ICONS.read_text(encoding="utf-8"))["icons"] if ICONS.exists() else {}
    names = sorted(set(current) | set(args.add))
    missing = [name for name in names if not (args.package / "icons" / f"{name}.svg").exists()]
    if missing:
        raise SystemExit("not in this lucide-static: " + ", ".join(missing))
    data = {
        "source": f"Lucide {version} (lucide-static), https://lucide.dev",
        "license": "ISC, some icons MIT (Feather); see LICENSE.txt",
        "viewBox": "0 0 24 24",
        "icons": {name: {"tags": [tag for tag in tags.get(name, []) if tag.isascii()][:8], "svg": shapes(args.package / "icons" / f"{name}.svg")} for name in names},
    }
    ICONS.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {len(names)} icons to {ICONS}")


if __name__ == "__main__":
    main()
