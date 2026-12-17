"""Generate four synthetic trips, build each in isolation and optionally run audit.cjs."""
import argparse
from datetime import date, timedelta
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import re


ROOT = Path(__file__).resolve().parents[1]
SAMPLES = (
    ("alpine", "Alpy", 8, 10, 3, 2, "Ski safari"),
    ("roadtrip", "Islandia", 10, 4, 1, 0, "Objazd wybrzeża"),
    ("fjords", "Norwegia", 7, 2, 1, 0, "Prom i trekking"),
    ("city", "Japonia · 東京", 14, 1, 0, 0, "Pociąg i spacer"),
)


def trip(profile, country, length, people, cars, passive, waypoint):
    """Deliberately fictitious amounts; never use these cases as itinerary recommendations."""
    first = date(2028, 2, 25)  # includes the leap day
    terms = []
    for offset in (0, 14):
        start = first + timedelta(days=offset)
        end = start + timedelta(days=length - 1)
        terms.append(dict(start=start.isoformat(), end=end.isoformat(),
                          label=f"{start:%d.%m} – {end:%d.%m.%Y}"))
    days = [
        dict(id=f"d{i}", title=f"{waypoint} · {i+1}", date=(first + timedelta(days=i)).isoformat(),
             items=["Odprawa [S1]", "Spotkanie przy wejściu"], labels=["08:30", "17:00"],
             maps=["Baza"], planB="Dzień odpoczynku")
        for i in range(length)
    ]
    lodgings = [
        dict(id=f"h{i}", name=f"Test {i} & {country}", description="Przykład · nie jest ofertą",
             town=country, address="Test 1", photos=[], images=[], source="S1",
             prices=[(100+i*10)*(length-1), (125+i*10)*(length-1)])
        for i in (0, 1)
    ]
    if profile != "city":
        for i, stay in enumerate(lodgings):
            stay.update(lat=48.01+i/100, lon=15.01+i/100)
    if profile == "fjords":
        lodgings[1]["prices"][1] = None
    sample = dict(
        schema=1, version=1, profile=profile, title=f"TEST · {country}",
        status="Przykład syntetyczny", start=terms[0]["start"], end=terms[0]["end"],
        people=people, terms=terms, days=days, lodgings=lodgings,
        places=[dict(name="Baza", query=country)],
        checklists={"Wyjazd": ["Bilety", "Adresy offline"]},
        cover=dict(region=country, headline=waypoint, subtitle="Próba", mountains=profile=="alpine"),
        sections=[dict(id="guide", title="Transport", items=[waypoint], group="W drodze")],
        sources=[dict(id="S1", title="Źródło testowe", url="https://example.org/", checked="2026-01-01")],
        costs=[dict(id="hotel", label="Noclegi", unit=100, qty=length-1, currency="EUR")],
        calculator=dict(rows=[[people,100,125]], dates=[t["label"] for t in terms],
                        nights=length-1, passive=passive, rate=4.2, tax=0, **{"pass":0},
                        cars=cars, km=400 if cars else 0, consumption=6, fuel=7, road=50,
                        common=700, activeExtra=100, passiveExtra=250),
    )
    if profile == "alpine":
        sample["passRates"] = [0, 70, 130, 180, 230, 280, 330]
        sample["localPassRates"] = [0, 60, 110, 150, 195, 230, 260]
    if profile == "city":
        sample["costs"].append(dict(id="rail", label="Bilety kolejowe", unit=150, qty=people, currency="PLN"))
    return sample


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--builder", type=Path, default=ROOT/"scripts"/"build.py")
    parser.add_argument("--audit", action="store_true", help="also use the offline Chromium audit")
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="journai-qa-") as directory:
        pages = []
        for row in SAMPLES:
            data = trip(*row)
            source = Path(directory) / (row[0]+".json")
            page = source.with_suffix(".html")
            source.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            subprocess.run([sys.executable, "-B", options.builder, source, page], check=True)
            html = page.read_text(encoding="utf-8")
            if "<html" not in html.lower() or "<script" not in html.lower() or len(html)<500:
                raise ValueError(f"{row[0]}: incomplete HTML")
            if options.builder.name == "build.py":
                embedded = re.search(r'<script id="trip" type="application/json">(.*?)</script>', html, re.S)
                if not embedded or any(json.loads(embedded[1]).get(key)!=data[key] for key in ("terms","title","days")):
                    raise ValueError(f"{row[0]}: invalid embedded data")
            print(f"{row[0]}: built {len(data['days'])} days", flush=True)
            pages.append(page)
        if options.audit:
            subprocess.run(["node", ROOT/"tests"/"audit.cjs", *pages], check=True)
        if options.builder.name=="build.py":
            # A second run targeting the same path must not silently overwrite a user's copy.
            previous = pages[0].read_bytes()
            rerun = subprocess.run([sys.executable, "-B", options.builder, pages[0].with_suffix(".json"), pages[0]],
                                   capture_output=True)
            if not rerun.returncode or pages[0].read_bytes()!=previous:
                raise ValueError("overwrite guard failed")
            bad = trip(*SAMPLES[0])
            bad["lodgings"][0]["prices"].pop()
            source = Path(directory) / "bad.json"
            source.write_text(json.dumps(bad), encoding="utf-8")
            invalid = subprocess.run([sys.executable, "-B", options.builder, source, source.with_suffix(".html")],
                                     capture_output=True)
            if not invalid.returncode or source.with_suffix(".html").exists():
                raise ValueError("missing price check failed")
            for override in (
                dict(passRates=[1,10]), dict(start="2028-01-01"),
                dict(budgetTarget=dict(min=200,max=100,currency="PLN")),
                dict(terms=[bad["terms"][0]]*2),
            ):
                source.write_text(json.dumps({**trip(*SAMPLES[0]),**override}), encoding="utf-8")
                invalid = subprocess.run([sys.executable, "-B", options.builder, source, source.with_suffix(".html")],
                                         capture_output=True)
                if not invalid.returncode or source.with_suffix(".html").exists():
                    raise ValueError(f"validation failed: {list(override)}")
            print("PASS overwrite guard, prices, passes, dates and budget range")


if __name__ == "__main__":
    main()
