"""Exercise the plugin as shipped, including the browser demo and privacy guard."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "plugins" / "journai"
SKILL = PLUGIN / "skills" / "journai"


class JournaiTests(unittest.TestCase):
    def test_marketplace_entry(self):
        manifest = json.loads((PLUGIN / ".claude-plugin/plugin.json").read_text(encoding="utf-8"))
        catalog = json.loads((ROOT / ".claude-plugin/marketplace.json").read_text(encoding="utf-8"))
        entry, = [p for p in catalog["plugins"] if p["name"] == "journai"]
        self.assertEqual(ROOT / entry["source"], PLUGIN)
        for key in ("name", "version", "description", "keywords"):
            self.assertEqual(manifest[key], entry[key])

    def test_skill_icon_matches_demo(self):
        import xml.etree.ElementTree as ET

        settings = (SKILL / "agents/openai.yaml").read_text(encoding="utf-8")
        for size in ("small", "large"):
            self.assertIn(f'icon_{size}: "./assets/icon.svg"', settings)
        icon = ET.parse(SKILL / "assets/icon.svg").getroot()
        template = (SKILL / "assets/v6.html").read_text(encoding="utf-8")
        brand = template.split('<div class="brand">', 1)[1].split('</svg>', 1)[0]
        inline = ET.fromstring(brand + "</svg>")
        self.assertEqual(icon.attrib["viewBox"], inline.attrib["viewBox"])
        self.assertEqual([ET.tostring(x) for x in icon], [ET.tostring(x) for x in inline])

    def test_package_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "dist"
            command = [sys.executable, "-B", PLUGIN / "package_skill.py", out]
            subprocess.run(command, check=True, capture_output=True)
            with ZipFile(out / "journai.zip") as archive:
                self.assertIsNone(archive.testzip())
                expected = {
                    "journai/" + p.relative_to(SKILL).as_posix()
                    for p in SKILL.rglob("*")
                    if p.is_file() and "__pycache__" not in p.parts
                }
                self.assertEqual(set(archive.namelist()), expected)
                self.assertIn("journai/SKILL.md", expected)
                for name in archive.namelist():
                    self.assertEqual(archive.read(name), (SKILL.parent / name).read_bytes().replace(b"\r\n", b"\n"))
            html = (out / "JournAI-demo.html").read_text(encoding="utf-8")
            payload = html.split('<script id="trip" type="application/json">', 1)[1].split("</script>", 1)[0]
            self.assertIs(json.loads(payload)["demo"], True)
            self.assertNotEqual(subprocess.run(command, capture_output=True).returncode, 0)

    def test_public_check_rejects_travel_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "SKILL.md").write_text("sample", encoding="utf-8")
            (root / "assets").mkdir()
            (root / "assets/trip.json").write_text('{"state":{"members":[{"name":"Sample"}]}}', encoding="utf-8")
            result = subprocess.run(
                [sys.executable, "-B", SKILL / "scripts/public_check.py", root, "--json"],
                capture_output=True, check=False,
            )
            self.assertEqual(result.returncode, 1)
            self.assertIn({"level":"block", "path":"assets/trip.json", "reason":"trip-or-state"},
                          json.loads(result.stdout))


if __name__ == "__main__":
    unittest.main()
