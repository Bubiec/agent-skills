"""Generate a self-contained Polish demo. Usage: python3 -B tests/demo.py JournAI-demo.html"""
import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build


def demo():
    terms = [
        dict(start="2030-01-17", end="2030-01-20", label="17–20 stycznia"),
        dict(start="2030-01-24", end="2030-01-27", label="24–27 stycznia"),
    ]
    days = [
        ("Pierwsze światła doliny", [
            ("10:00 · W drogę", "Dwie załogi, po trzy osoby w każdej. Spotykamy się na parkingu przy Bramie Świerków."),
            ("15:30 · Klucze", "Rozpakowujemy sprzęt i dzielimy sypialnie. Przed kolacją każdy wybiera długość karnetu."),
            ("18:00 · Stół na sześć osób", "Zupa grzybowa w gospodzie Pod Igłą. Ustalamy jutrzejsze miejsce spotkania."),
        ], "Przy późnym przyjeździe zamiast wyjścia robimy kolację w domku."),
        ("Dwie trasy, jeden stół", [
            ("08:45 · Rozgrzewka", "Czwórka narciarzy zaczyna na szerokim zboczu Polany Chrząszcza."),
            ("10:00 · Bez nart", "Dwie osoby ruszają na spacer wzdłuż Strumienia Dzwonków. Po drodze herbata przy młynie."),
            ("12:30 · Spotkanie", "Cała szóstka przy zegarze na Rynku Szyszek. Po obiedzie wybieramy kolejny zjazd lub planszówki."),
        ], "Gdy kolejka nie jedzie, odwiedzamy wspólnie pracownię drewnianych zabawek."),
        ("Poranek nad chmurami", [
            ("09:00 · Wybór grupy", "Chętni na drugi dzień jazdy kierują się pod wyciąg Piórko. Pozostali idą na targ."),
            ("13:00 · Razem", "Piknik w ogrzewanej werandzie. Każdy przynosi coś z lokalnej piekarni."),
            ("16:30 · Powrót", "Oddajemy sprzęt, suszymy odzież i dzielimy wydatki za oba samochody."),
        ], "Jeśli znika widoczność, wybieramy warsztaty pieczenia podpłomyków."),
        ("Ostatnia kawa pod świerkiem", [
            ("08:30 · Śniadanie", "Pakowanie, sprawdzenie pokojów i odbiór sprzętu z suszarni."),
            ("10:00 · Wyjazd", "Zwracamy klucze i spotykamy się na ostatnią kawę przy Bramie Świerków."),
            ("15:00 · Rozliczenie", "Zbieramy rachunki. Każda załoga wpisuje swoje koszty, kierowcy sprawdzają podział."),
        ], "Jeśli wyjazd się opóźnia, pomijamy wspólną kawę i rozliczamy się później."),
    ]
    stays = [
        ("Chata Siedmiu Szyszek", [540, 660], 180, 2, 3, 2,
         "Trzy sypialnie i kuchnia z długim stołem. Dobry wybór dla dwóch załóg."),
        ("Apartamenty Piórko", [495, 585], 390, 2, 3, 1,
         "Dwa sąsiednie lokale. Niższa cena, ale tylko jedna łazienka na sześć osób."),
        ("Dom pod Błękitną Igłą", [450, 480], 620, 1, 3, 2,
         "Najtaniej, lecz za daleko od wyciągu i tylko jeden parking. Porównaj z wymaganiami grupy."),
    ]
    return {
        "id":"journai-fictional-demo-6", "schema":1, "version":8, "profile":"alpine", "demo":True,
        "budgetTarget":dict(min=1000,max=1500,currency="PLN"),
        "title":"Dolina Świerków · demo JournAI", "status":"Demo · styczeń 2030",
        "cover":{"headline":"Dolina Świerków", "region":"Demo · nazwy, miejsca i ceny są fikcyjne"},
        "terms":terms, "people":6, "baseHotel":0,
        "days":[dict(id=f"day{i}", title=title, labels=[x for x,_ in events],
                     items=[y for _,y in events], planB=backup)
                for i,(title,events,backup) in enumerate(days,1)],
        "constraints":{"maxWalk":500, "noSofa":True, "singles":True},
        "lodgings":[dict(
            id=f"stay{i}", name=name, prices=prices, town="Dolina Świerków",
            lat=lat, lon=lon, lift=f"{walk} m do kolejki Piórko", description=note,
            priceNote="Symulacja: trzy noce, sześć osób, opłaty w cenie.",
            verified=dict(beds=6,rooms=rooms,baths=baths,noSofa=True,singles=True,parking=parking,walk=walk),
            draft="Ćwiczenie: poproś o cenę całego pobytu dla sześciu osób, trzy sypialnie i dwa miejsca postojowe.",
        ) for i,((name,prices,walk,parking,rooms,baths,note),(lat,lon)) in
            enumerate(zip(stays,[(0.001,0.001),(-0.002,0.003),(0.003,-0.003)]),1)],
        "calculator":dict(cars=2, passive=2, nights=3, km=480, consumption=7, fuel=6.5,
                          road=60, food=320, policy=40, activeExtra=60, passiveExtra=150,
                          rate=4.2, seats=4),
        "passRates":[0,64,116], "localPassRates":[0,45,82],
        "passLabel":"Cała dolina", "localPassLabel":"Polana Chrząszcza",
        "checklists":{
            "Razem":["Podzielić grupę na dwa auta","Sprawdzić układ łóżek","Ustalić punkt spotkania"],
            "Na śnieg":["Kask i gogle","Zapasowe rękawiczki","Buty na spacer","Termos"],
            "Przed powrotem":["Zwrócić klucze","Odebrać sprzęt","Zebrać rachunki za paliwo"],
        },
        "sections":[
            dict(id="tour",group="W drodze",title="Wypróbuj trzy decyzje",items=[
                "Zmień tydzień. Zobacz, jak przesuwają się daty w planie i koszt trzech nocy.",
                "Porównaj trzy noclegi. Zwróć uwagę, dlaczego najtańszy nie spełnia wymagań.",
                "Dodaj jednej osobie dwa dni jazdy, pozostałym zostaw wybór. W budżecie sprawdź różnicę.",
            ]),
            dict(id="guide",group="W drodze",title="Dwie załogi, jeden plan",items=[
                "W sekcji Uczestnicy przypisz po trzy osoby do każdego auta i wybierz kierowców. Korzystaj z pseudonimów.",
                "Cztery osoby jeżdżą, dwie spacerują. Karnety są opcjonalne. Ceny oraz kurs euro służą tylko do symulacji.",
                "To fikcyjna podróż. Punkty na schemacie nie wskazują rzeczywistych adresów. Nie używaj ich do nawigacji.",
            ]),
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    page = build.render(build.normalized(demo()))
    with args.output.open("x", encoding="utf-8") as file:
        file.write(page)


if __name__=="__main__":
    main()
