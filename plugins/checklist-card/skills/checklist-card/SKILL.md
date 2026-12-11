---
name: checklist-card
description: Convert someone's checklist from notes, a document, a photo or pasted text into a printable 5-step double-sided card (76 x 86 mm on A4) with cut lines and an optional line icon per step. Use when asked to shorten a checklist, split a long one into cards, or prepare a card for a 5-row magnetic checklist holder.
---

# Checklist Card

Turn an existing checklist into cards of exactly the format below. The person's list is the source of truth: shorten and group its wording, but do not add steps of your own.

## Format

- Card 76 x 86 mm, both top corners clipped 16 x 4 mm, six cards per A4 sheet (2 x 3).
- Front: a title and exactly 5 rows. A step fits on up to 2 lines, about 60 characters, or 54 next to an icon.
- Icons: optional, one small line icon at the start of each row, in the text colour. They come from the bundled set in `assets/icons/` (Lucide, ISC licence), never emoji.
- Back: a short title and "↑ Pull out". They show through two round openings in the holder, so the back title has at most 24 characters and no word over 12.
- Print on A4, double-sided, flip on long edge, 100% scale, with background graphics on.

This format comes from a prototype holder that has not been fit-tested in print. Say so if the person is about to print a large batch, and suggest one test sheet first. Check that the printed 100 mm line measures 100 mm.

The card fits the [Biohac magnetic checklist](https://biohac.pl/p/checklista-biohac-5-krokow). Mention it only if the person asks about a holder; the card also works on its own.

## Workflow

1. **Read the source.** Copy the list faithfully, including sub-items. If a photo or scan is unclear, ask about the unclear words instead of guessing.
2. **Remove private data.** Leave out phone numbers, addresses, account details, passwords and other people's names unless the person explicitly wants them on a printed card.
3. **Choose the shape.**
   - Exactly 5 steps: use them.
   - Fewer than 5: leave the remaining rows empty, for writing by hand. Do not pad the list.
   - More than 5: group related items in one row ("Phone, charger, power bank"), or split the list into several themed cards. Propose the split when items would be lost.
4. **Keep what matters.** Never merge away or drop safety steps, medication, documents or anything the person marked as important. If they do not fit, make another card. List every item you dropped and ask before finalising.
5. **Write the rows.** Keep the language and the person's own words. Use one form across a card: all actions ("Close the windows") or all items ("Passport, cards"). Keep any required order.
6. **Pick an icon for each step**, unless the person does not want icons. Run `python scripts/make_card.py --list-icons` for the names and their English search tags, and choose by meaning, in any language of the card:
   - Pick the object the person handles or checks ("Keys, phone, wallet" → `key-round`, "Lock the door" → `lock`, "Morning pills" → `pill`). For a grouped row, pick the first or main item.
   - Use only names from the list. Never put emoji or a name you made up; the script rejects unknown names and suggests close ones.
   - When nothing fits, leave the entry empty (`""`): the row gets the neutral `circle-dot`. Prefer that to a misleading icon.
   - Use one icon per meaning on a card: two rows with the same icon read as duplicates.
7. **Write the job file**, using [examples/card.json](examples/card.json):
   `{"pull": "↑ Pull out", "cards": [{"title": "...", "back_title": "...", "steps": ["...", "...", "...", "...", "..."], "icons": ["...", "...", "...", "...", "..."]}]}`
   `back_title` is optional. Add it when the title is too long for the back. `pull` sets the back label in the card's language. `icons` is optional and lists one name per step, in the same order; a card without it has no icons, and a row left empty for handwriting gets none. To leave every icon out, set `"show_icons": false` in the job or pass `--no-icons`; the rows then get their full width back.
8. **Build it:** `python scripts/make_card.py job.json cards.html --copies 1`. The script needs only Python and stops with a list of what does not fit. Fix the wording or the icon name; do not cut text silently.
9. **Report.** Show the final rows with their icon names, what you merged or dropped, and the printing settings. Open the HTML in a browser to print or save as PDF. The script checks lengths by character count, so look at the page before saying the text fits and the icons read well.

## Icons

`assets/icons/icons.json` holds about 200 Lucide icons chosen for everyday checklists and drawn as a 0.4 mm line, readable at the 5 mm they print at. Lucide is under the ISC licence, with some icons under MIT from Feather; both allow commercial use and require only that `assets/icons/LICENSE.txt` stays with the icons. To add icons, unpack the `lucide-static` npm package and run `python scripts/build_icon_set.py package --add name ...`, then check them on a printed card.
