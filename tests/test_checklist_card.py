"""Checklist card limits, escaping and duplex placement."""
import json
from pathlib import Path
import sys
import unittest

SKILL = Path(__file__).resolve().parents[1] / "plugins/checklist-card/skills/checklist-card"
sys.path.insert(0, str(SKILL / "scripts"))
from make_card import FALLBACK_ICON, build, icon_set, position, validate, WIDTH

EXAMPLE = json.loads((SKILL / "examples/card.json").read_text(encoding="utf-8"))


class ChecklistCardTests(unittest.TestCase):
    def test_example_builds_front_and_back(self):
        result = build(EXAMPLE)
        self.assertEqual(result.count('class="sheet"'), 2)
        self.assertIn("Before leaving home", result)

    def test_copies_flow_to_new_sheets(self):
        self.assertEqual(build(EXAMPLE, 7).count('class="sheet"'), 4)

    def test_rejects_what_does_not_fit_and_reports_all(self):
        problems = validate({"cards": [{"title": "x" * 50, "steps": ["a"] * 6}]})
        self.assertEqual(len(problems), 3)
        with self.assertRaises(ValueError):
            build({"cards": [{"title": "ok", "steps": ["x" * 61]}]})

    def test_escapes_content(self):
        self.assertNotIn("<b>", build({"cards": [{"title": "<b>", "steps": ["<b>"]}]}))

    def test_icons_render_from_the_bundled_set(self):
        result = build(EXAMPLE)
        self.assertEqual(result.count("<svg viewBox"), 5)
        self.assertIn(icon_set()["lock"]["svg"], result)

    def test_icons_can_be_switched_off(self):
        self.assertNotIn("<svg viewBox", build(EXAMPLE, show_icons=False))
        self.assertNotIn("<svg viewBox", build({**EXAMPLE, "show_icons": False}))
        self.assertNotIn("<svg viewBox", build({"cards": [{"title": "t", "steps": ["a"]}]}))

    def test_empty_icon_falls_back_and_blank_row_gets_none(self):
        result = build({"cards": [{"title": "t", "steps": ["a", ""], "icons": ["", "lock"]}]})
        self.assertEqual(result.count("<svg viewBox"), 1)
        self.assertIn(icon_set()[FALLBACK_ICON]["svg"], result)

    def test_unknown_icon_is_reported_with_suggestions(self):
        problems = validate({"cards": [{"title": "t", "steps": ["a"], "icons": ["lok"]}]})
        self.assertEqual(len(problems), 1)
        self.assertIn("lock", problems[0])

    def test_icon_shortens_the_step_limit(self):
        card = {"title": "t", "steps": ["x" * 58], "icons": ["lock"]}
        self.assertEqual(len(validate({"cards": [card]})), 1)
        self.assertEqual(validate({"cards": [card]}, show_icons=False), [])

    def test_icon_set_is_line_art_only(self):
        for name, icon in icon_set().items():
            self.assertTrue(icon["svg"].isascii(), name)
            self.assertNotIn("<image", icon["svg"], name)
        self.assertIn(FALLBACK_ICON, icon_set())

    def test_back_mirrors_front_on_long_edge(self):
        for index in range(4):
            front_x, front_y = position(index, False)
            back_x, back_y = position(index, True)
            self.assertEqual(front_x + back_x + WIDTH, 210)
            self.assertEqual(front_y, back_y)


if __name__ == "__main__":
    unittest.main()
