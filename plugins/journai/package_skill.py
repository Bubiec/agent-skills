"""Build the two JournAI release assets from a reviewed list of skill files."""
import argparse
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent / "skills" / "journai"
FILES = {
    "": "SKILL.md LICENSE",
    "agents": "openai.yaml",
    "assets": "guide.html icon.svg trip.json v6.css v6.html",
    "references": "flow.md profiles.md start.md",
    "runtime": (
        "boot.js budget.css budget.js core.js dates.css dates.js icons.js "
        "itinerary.css itinerary.js map.css map.js overview.css overview.js "
        "print.js starter.js stays.css stays.js storage.js zz-print.css"
    ),
    "schemas": "trip.schema.json",
    "scripts": "build.py evidence.py guide.py public_check.py view.py",
    "tests": "audit.cjs demo.py portability.cjs scenarios.py starter.cjs",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    target = parser.parse_args().output.resolve()
    if target.is_relative_to(ROOT) or target.exists():
        parser.error("Choose a new directory outside the skill.")
    paths = sorted(Path(folder) / f for folder, names in FILES.items() for f in names.split())
    python = [sys.executable, "-B"]
    subprocess.run([*python, ROOT / "scripts/public_check.py"], check=True)
    with tempfile.TemporaryDirectory() as temp:
        staging = Path(temp)
        archive = staging / "journai.zip"
        demo = staging / "JournAI-demo.html"
        with ZipFile(archive, "x") as z:
            for path in paths:
                data = (ROOT / path).read_bytes().replace(b"\r\n", b"\n")
                info = ZipInfo("journai/" + path.as_posix())
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, data, compress_type=ZIP_DEFLATED)
        # Generate the demo from the unpacked distribution, not the checkout.
        with ZipFile(archive) as z:
            z.extractall(staging)
        unpacked = staging / "journai"
        subprocess.run([*python, unpacked / "scripts/public_check.py"], check=True)
        subprocess.run([*python, unpacked / "tests/demo.py", demo], check=True)
        with demo.open("ab") as output:
            output.write(b"\n<!--\n" + (unpacked / "LICENSE").read_bytes() + b"\n-->\n")
        target.mkdir(parents=True)
        for file in (archive, demo):
            data = file.read_bytes()
            with (target / file.name).open("xb") as dest:
                dest.write(data)
            print(hashlib.sha256(data).hexdigest(), file.name)


if __name__ == "__main__":
    main()
