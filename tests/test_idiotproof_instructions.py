"""Manifest, rule checks, and repo-wide public hygiene guards for agent-skills."""
import json
from pathlib import Path
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
PLUGIN_DIR = ROOT / "plugins" / "idiotproof-instructions"
PLUGIN_JSON = PLUGIN_DIR / ".claude-plugin" / "plugin.json"
SKILL_MD = PLUGIN_DIR / "skills" / "idiotproof-instructions" / "SKILL.md"
MARKETPLACE_JSON = ROOT / ".claude-plugin" / "marketplace.json"

IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico"}

HYGIENE_CHECKS = (
    (
        "local-path",
        re.compile(
            r"(?i)(?:[a-z]:\\(?:projects|users)\\|[a-z]:/(?:projects|users)/|/(?:users|home)/[a-z0-9._-]+/)"
        ),
    ),
    (
        "private-host-or-token",
        re.compile(
            r"(?i)(?:\.railway\.app\b|\.supabase\.co\b|\b"
            + r"tail"
            + r"scale\b|\b192\.168\.\d+\.\d+\b|\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+\b|"
            + r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bsk-[A-Za-z0-9]{20,}\b)"
        ),
    ),
)


class IdiotproofInstructionsTests(unittest.TestCase):
    def test_plugin_manifest_matches_marketplace(self):
        plugin = json.loads(PLUGIN_JSON.read_text(encoding="utf-8"))
        marketplace = json.loads(MARKETPLACE_JSON.read_text(encoding="utf-8"))

        self.assertEqual(plugin["name"], "idiotproof-instructions")
        self.assertEqual(plugin["version"], "0.1.0")
        self.assertEqual(plugin["license"], "MIT AND CC-BY-4.0")

        entries = [p for p in marketplace["plugins"] if p["name"] == "idiotproof-instructions"]
        self.assertEqual(len(entries), 1)
        entry = entries[0]
        self.assertEqual(entry["source"], "./plugins/idiotproof-instructions")
        self.assertEqual(entry["version"], plugin["version"])
        self.assertEqual(entry["description"], plugin["description"])

    def test_skill_frontmatter_and_core_rules(self):
        content = SKILL_MD.read_text(encoding="utf-8")
        self.assertTrue(content.startswith("---\n"))
        _, fm, body = content.split("---\n", 2)
        self.assertIn("name: idiotproof-instructions", fm)
        self.assertIn("description:", fm)

        for required in (
            "git check-ignore",
            "Never paste the token into the chat",
            "Total time",
            'Reply "done"',
            "PowerShell",
            "macOS / Linux",
        ):
            self.assertIn(required, body)

    def test_repository_public_hygiene(self):
        tracked = subprocess.check_output(
            ["git", "-C", str(ROOT), "ls-files", "--cached", "--others", "--exclude-standard"],
            text=True,
        ).splitlines()

        violations = []
        for rel in sorted(tracked):
            path = ROOT / rel
            if not path.is_file() or path.suffix.lower() in IMAGE_SUFFIXES:
                continue
            check_em_dash = rel.startswith(("plugins/", "tests/"))
            for line_no, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if check_em_dash and "\u2014" in line:
                    violations.append(f"{rel}:{line_no} [em-dash]: {line.strip()}")
                for kind, pattern in HYGIENE_CHECKS:
                    if pattern.search(line):
                        violations.append(f"{rel}:{line_no} [{kind}]: {line.strip()}")

        if violations:
            self.fail("Public hygiene violations:\n" + "\n".join(violations))


if __name__ == "__main__":
    unittest.main()
