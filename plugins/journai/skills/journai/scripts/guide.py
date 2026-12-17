import json, sys, re
from pathlib import Path
from html import escape
from datetime import date
from decimal import Decimal
from urllib.parse import quote

assets = Path(__file__).resolve().parents[1] / "assets"
def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))
def e(x):
    return escape(str(x))
def check(test, why):
    if not test:
        raise ValueError(why)
def items(rows):
    def link(m):
        key=m[1]
        return f'<a class="ref" href="#src-{key}">[{key}]</a>' if key in source_ids else m[0]
    return "<ul>" + "".join("<li>"+re.sub(r"\[([a-zA-Z0-9]+)\]",link,e(s))+"</li>" for s in rows) + "</ul>"

t = read(sys.argv[1])
check(t["schema"] == 1 and t["title"].strip() and t["version"] >= 1, "schema/title/version")
n = t["people"]
check(n is None or type(n) is int and n > 0, "people")
start, end = [date.fromisoformat(t[k]) if t[k] else None for k in ("start","end")]
check(not (start and end) or start <= end, "date range")
def index(doc):
    records = [row for k in ("sections","days","costs","sources") for row in doc[k]]
    result = {x["id"]:x for x in records}
    check(len(records)==len(result), "duplicate id")
    return result
current = index(t)
source_ids = {row['id'] for row in t['sources']}
if len(sys.argv)>3:
    old = read(sys.argv[3])
    check(old["version"]+1 == t["version"], "version")
    before = index(old)
    for k in sorted(before.keys() | current.keys()):
        if before.get(k)!=current.get(k):
            print(k,before.get(k),"->",current.get(k))
    for k in t:
        if k not in ("sections","days","costs","sources") and old.get(k)!=t[k]:
            print(k,old.get(k),"->",t[k])
days = ""
prev = None
for i, row in enumerate(t["days"],1):
    d = date.fromisoformat(row["date"]) if row.get("date") else None
    if d:
        check((not prev or prev<d) and (not start or start<=d) and (not end or d<=end), "day order/range")
        prev = d
    days += f'<details open><summary><small>{i:02} / {d or "Termin otwarty"}</small><br>{e(row["title"])}</summary>{items(row["items"])}</details>'
if start and end and len(t["days"]) != (end-start).days+1:
    print("Sprawdź pokrycie dni")
info = "".join(f'<section><h2>{e(r["title"])}</h2>{items(r["items"])}</section>' for r in t["sections"] if r["items"])
totals = {}
lines = []
for r in t["costs"]:
    val = Decimal(str(r["unit"])) * Decimal(str(r["qty"]))
    cur = r["currency"]
    check(val.is_finite() and val>=0 and re.fullmatch("[A-Z]{3}",cur), "cost")
    totals[cur] = totals.get(cur,0)+val
    lines.append(f'{r["label"]}: {val:.2f} {cur}')
for cur,val in totals.items():
    lines.append(f'Suma ujętych kosztów: {val:.2f} {cur}'+(f' · średnio {val/n:.2f} na osobę' if n else ''))
info += '<section id="cost"><h2>Koszty</h2>'+items(lines or ["Do ustalenia"])+'</section>'
sources = ""
for r in t["sources"]:
    check(re.fullmatch(r"https?://[^\s]+",r["url"]), "source URL")
    sources += f'<p id="src-{e(r["id"])}">{e(r["id"])} · <a href="{e(r["url"])}">{e(r["title"])}</a> · {date.fromisoformat(r["checked"])}</p>'
meta = f'{t["status"]} · v{t["version"]} · {start or "?"} / {end or "?"}'
page = (assets/"guide.html").read_text(encoding="utf-8")
values = dict(META=e(meta), TITLE=e(t["title"]), DAYS=days or "Plan dni do ustalenia", INFO=info, SOURCES=sources)
values["PLACES"] = "".join(f'<a href="https://www.google.com/maps/search/?api=1&amp;query={quote(p["query"],safe="")}">{e(p["name"])} ↗</a>' for p in t.get("places",[]))
values["CALC"] = e(json.dumps(t.get("calculator")))
values["PEOPLE"] = e(n or "")
from view import render
values.update(render(t,lines))
with Path(sys.argv[2]).open("x", encoding="utf-8") as out:
    out.write(re.sub("@([A-Z]+)@",lambda m:values[m[1]],page))
