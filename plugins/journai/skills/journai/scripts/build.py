"""Build a standalone JournAI guide: python3 scripts/build.py input.json output.html [previous.json]."""
import argparse
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return path.read_text(encoding="utf-8")


def check(ok, label):
    if not ok:
        raise ValueError(label)


def normalized(data, previous=None):
    check(isinstance(data, dict) and data.get("schema") == 1, "Wymagany schema: 1")
    check(isinstance(data.get("title"), str) and data["title"].strip(), "Brak tytułu")
    version = data.get("version")
    check(type(version) is int and version >= 1, "Nieprawidłowa wersja")
    if previous:
        check(previous["version"] + 1 == version, "Nieciągła numeracja wersji")
        if previous.get("id"):
            check(data.setdefault("id", previous["id"]) == previous["id"], "Zmieniony identyfikator podróży")
    if data.get("people") is None:
        data["people"] = 1
    check(type(data["people"]) is int and 1 <= data["people"] <= 1000, "Nieprawidłowa liczba osób")
    for k in ("days","sections","costs","sources","places","lodgings"):
        check(isinstance(data.setdefault(k, []), list), f"Oczekiwana lista: {k}")
    if not data.get("terms"):
        data["terms"] = [{"start":data.get("start"), "end":data.get("end")}]
    terms = data["terms"]
    check(isinstance(terms,list), "Oczekiwana lista: terms")
    seen = set()
    for term in terms:
        start, end = (date.fromisoformat(term[k]) for k in ("start", "end"))
        check((start,end) not in seen, "Powtórzony termin")
        seen.add((start,end))
        check((term["start"],term["end"])==(start.isoformat(),end.isoformat()), "Podaj daty jako RRRR-MM-DD")
        check(start <= end, "Odwrócone daty wyjazdu")
        check(not data["days"] or (end-start).days+1 == len(data["days"]),
              "Każdy termin musi pokrywać dokładnie wszystkie dni")
        term.setdefault("label", f"{start:%d.%m.%Y} – {end:%d.%m.%Y}")
    for k in ("start", "end"):
        if data.get(k) is None:
            data[k] = terms[0][k]
        check(data[k]==terms[0][k], f"{k}: data nie zgadza się z pierwszym terminem")
    first_day=date.fromisoformat(data["start"])
    for i,day in enumerate(data["days"]):
        check(not day.get("date") or day["date"]==(first_day+timedelta(days=i)).isoformat(),
              f"days[{i}].date: data nie zgadza się z kolejnością dni")
        check(not day.get("labels") or len(day["labels"])==len(day["items"]),
              f"days[{i}].labels: liczba etykiet nie zgadza się z liczbą punktów")
    if "budgetTarget" in data:
        target=data["budgetTarget"]
        check(isinstance(target,dict) and target.get("currency")=="PLN" and
              all(type(target.get(k)) in (int,float) for k in ("min","max")) and
              0<=target["min"]<=target["max"] and target["max"]>0,
              "budgetTarget: wymagany zakres na osobę w PLN")
    for k in ("passRates","localPassRates"):
        if k not in data:
            continue
        rates=data[k]
        check(isinstance(rates,list) and rates and rates[0]==0 and
              all(x is None or type(x) in (float,int) and x>=0 for x in rates),
              f"{k}: podaj 0 dla 0 dni, dalej kwoty lub null")
    check("localPassRates" not in data or "passRates" in data, "Brak bazowej taryfy passRates")
    if "baseHotel" in data:
        check(type(data["baseHotel"]) is int and 0<=data["baseHotel"]<len(data["lodgings"]),
              "baseHotel: nieprawidłowy indeks")
    for i, stay in enumerate(data["lodgings"]):
        check("includesTax" not in stay or type(stay["includesTax"]) is bool,
              f"lodgings[{i}].includesTax: podaj true albo false")
        prices = stay.setdefault("prices", [None]*len(terms))
        check(isinstance(prices,list) and len(prices)==len(terms), f"lodgings[{i}].prices: wymagana cena lub null dla każdego terminu")
        check(all(x is None or type(x) in (float,int) and x>0 for x in prices),
              f"lodgings[{i}].prices: wymagana dodatnia kwota lub null")
    for k in ("days","sections","costs","sources","lodgings"):
        ids = [row["id"] for row in data[k] if k!="lodgings" or "id" in row]
        check(len(set(ids))==len(ids), f"Powtórzony identyfikator w {k}")
    for source in data["sources"]:
        check(re.fullmatch(r"https?://[^\s]+",source["url"]), "Nieprawidłowy URL źródła")
    calc=data.get("calculator") or {}
    check(0<=calc.get("passive",0)<=data["people"], "Nieprawidłowa liczba niejeżdżących")
    check(type(calc.get("cars",0)) is int and 0<=calc.get("cars",0)<=100, "Nieprawidłowa liczba samochodów")
    check(calc.get("rate",1)>0, "Kurs walut musi być dodatni")
    key = previous or data
    identity = [key["title"].strip().casefold(), key.get("start"), key.get("end")]
    data.setdefault("id", "trip-"+hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:20])
    try:
        from jsonschema import Draft202012Validator, FormatChecker
    except ImportError:
        print("Brak jsonschema: wykonano tylko kontrolę podstawową", file=sys.stderr)
    else:
        schema = json.loads(read(ROOT/"schemas"/"trip.schema.json"))
        validator = Draft202012Validator(schema, format_checker=FormatChecker())
        first = next(validator.iter_errors(data), None)
        if first:
            raise ValueError(f"{first.json_path}: naruszenie reguły {first.validator}")
    return data


def render(data):
    runtime = ROOT / "runtime"
    assets = ROOT / "assets"
    others = sorted(p for p in runtime.glob("*.js") if p.name not in {"core.js","boot.js","storage.js","starter.js"})
    js = [runtime/"core.js", runtime/"storage.js", *others]
    if data.get("demo"):
        js.append(runtime/"starter.js")
    js.append(runtime/"boot.js")
    css = [assets/"v6.css", *sorted(runtime.glob("*.css"))]
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",",":"))
    values = {"DATA":payload.replace("<", r"\u003c"), "CSS":"\n".join(map(read,css)),
              "JS":"\n;\n".join(map(read,js))}
    page = read(assets/"v6.html")
    for key in values:
        check(page.count("@"+key+"@")==1, f"Szablon wymaga jednego @{key}@")
    return re.sub(r"@(CSS|DATA|JS)@", lambda m:values[m[1]],page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("previous",type=Path,nargs="?")
    args = parser.parse_args()
    try:
        old = json.loads(read(args.previous)) if args.previous else None
        data = normalized(json.loads(read(args.input)), old)
        if old:
            print("Zmienione pola:", ", ".join(sorted(k for k in set(old)|set(data) if old.get(k)!=data.get(k))))
        html = render(data)
        with args.output.open("x", encoding="utf-8") as file:
            file.write(html)
    except (OSError, KeyError, TypeError, ValueError) as err:
        parser.error(str(err))


if __name__ == "__main__":
    main()
