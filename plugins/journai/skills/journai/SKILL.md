---
name: journai
description: Planuj i aktualizuj podróże z JournAI po polsku, od wyboru kierunku do przewodnika HTML offline. Używaj przy organizacji wyjazdów, nart, snowboardu, gór, objazdówek, podróży zagranicznych i grupowych, porównaniu baz, kosztach i zmianach planu. Nie uruchamiaj dla pojedynczej ciekawostki geograficznej.
---

# JournAI

## Wybierz etap

1. Odtwórz wymagania z rozmowy i udostępnionego JSON-u. Rozdziel decyzje, założenia i pytania. Nie zakładaj dostępu do poprzedniego czatu. Nie przypisuj obecnej grupie składu i umiejętności z innych wyjazdów. Podobnie brzmiące miejscowości sprawdź geograficznie.
2. Przeczytaj [profile](references/profiles.md) i [proces](references/flow.md). Dobierz kilka profili, jeżeli trzeba. Przy pierwszej rozmowie daj użyteczny wariant i zadaj najwyżej trzy istotne pytania. Nie pytaj o to samo drugi raz. Przy prośbie o instrukcję, demonstrację, dystrybucję lub wkład w projekt użyj [ścieżek startu](references/start.md).
3. Po zebraniu kierunku, okna dat, grupy i ograniczeń lub na prośbę o dokument od razu wykonaj research i przygotuj robocze HTML oraz JSON. Pracuj na jawnych założeniach przy brakujących danych; nie czekaj na komplet odpowiedzi. Jeśli nie możesz uruchamiać skryptów, zaoferuj uproszczony format do JournAI Start; nie przedstawiaj go jako pełnej wersji.
4. W trasie odpowiadaj najpierw: teraz, następny krok, adres, bilet, wariant awaryjny.

## Sprawdź najważniejsze decyzje

- Porównaj 2–3 realne warianty: koszt całości, czas od drzwi do drzwi, dostępność, nowość i ryzyko. Sprawdź najpierw kryteria wykluczające. Uzasadnij wybór i wskaż, co może go zmienić. Przy tej samej konfiguracji porównuj różne terminy. Odróżnij cennik od dostępności, dojście od odległości w linii prostej, pojemność od rozkładu łóżek.
- Weryfikuj sezon, zmienne stawki, rozkłady, sprawy graniczne, zdrowotne i bezpieczeństwo w aktualnych źródłach urzędowych lub u operatorów. Podaj dzień sprawdzenia i zakres obowiązywania. Oznacz szacunki, niepewność, brak dostępu oraz rzeczy do ponownego sprawdzenia. Niczego nie potwierdzaj na podstawie zdjęcia czy samego formularza.
- Po wyborze bazy ułóż transport, noclegi, koszty, równoległe programy, spotkania, bilety, plan B, praktyczne informacje, formalności i pakowanie. Podaj godziny lokalne, adresy i odsyłacze. Sprawdź kolizje, bufory, nocleg każdej nocy oraz powrót.
- Oferty, szkice zapytań i ewentualne odpowiedzi obsłuż według procesu. Bez odrębnej zgody nie wysyłaj wiadomości, nie kupuj, nie rezerwuj i nie publikuj. Nie umieszczaj dokumentów, wrażliwych danych, kodów, pełnej korespondencji ani danych płatniczych w planie. Trzymaj dane wyjazdu poza katalogiem JournAI.

## Przygotuj dane

Zacznij od struktury `assets/trip.json`, sprawdź `schemas/trip.schema.json`. Przykład syntetyczny: `tests/demo.py` (usuń oznaczenie demo z rzeczywistej podróży). Nigdy nie kopiuj przykładowych cen ani współrzędnych do realnego planu.

- Zachowaj `schema: 1`, stałe id planu, całkowity version od 1, title, status, people i unikalne, stabilne identyfikatory rekordów. start i end to daty ISO pierwszego wariantu. terms: lista {start,end,label}; długość każdego terminu = liczba dni, wraz z przyjazdem i wyjazdem. Dłuższy lub krótszy wariant wymaga osobnego planu.
- cover: region, headline i note. days: id, date, title bez daty, items jako lista tekstów, labels z godziną i grupą równolegle do items, planB, opcjonalne maps z nazwami z places {name,query}. sections: id, title, group, items. Użyj „W drodze”, „Pakowanie”, „Budżet” lub „Noclegi”. Zapytanie: id quote, pozycje z {start} i {end}. checklists to kategorie z listami unikalnych zadań.
- sources: id, title, url HTTP(S), checked w ISO. W treści cytuj [S1] dla id S1. Wskaż source przy obiekcie. Dla lodgings podaj id, name, town, address, lift, description, zweryfikowane lat i lon, units (liczba lokali), ask, kontakt oraz priceNote. Dla każdej alternatywnej bazy podaj prices: po jednej cenie EUR za całą grupę i pobyt na każdy termin, albo null. Rozpisz podatki i dopłaty. Przy zmianach miejsc na trasie nie przedstawiaj kolejnych noclegów jako alternatyw na cały wyjazd; rozpisz je w dniach i kosztach.
- constraints: maxWalk w metrach, noSofa i singles. W verified wpisuj tylko znane wartości beds, rooms, baths, parking, walk, singles, noSofa. Brak danych nie jest zgodnością. Zdjęcia do photos i hero tylko z prawem użycia, osadzone jako data:image/jpeg;base64 lub PNG/WebP, ze źródłami. Dołączaj podkład atlas tylko z dopasowaną projekcją, zakresem i atrybucją; w razie braku użyj podpisanego schematu punktów lub listy adresów.
- calculator: rate (PLN/EUR), cars, km w obie strony na auto, consumption w l/100 km, fuel w PLN/l, road w PLN/auto, passive (osoby bez jazdy), food, policy, activeExtra i passiveExtra w PLN/os. za pobyt. Narty: passRates, opcjonalne localPassRates oraz etykiety passLabel, localPassLabel i localPassNote na poziomie planu. Indeks = liczba kolejnych dni; od 0 EUR za 0 dni, nieznane stawki null. Domyślnie bez karnetów. Przy innych profilach pomiń taryfy.
- Inne costs: id, label, unit, qty dla całej grupy, currency PLN lub EUR. Nie dubluj podliczonych pozycji. Inne waluty przelicz jawnie, podaj oryginalną kwotę, kurs i datę. Zaznacz niepełne koszty. Suma osób ma odpowiadać grupie.

- Jeśli znasz budżet na osobę, dodaj budgetTarget z min, max i currency: PLN. Przy samym limicie min = 0. Podaj includesTax w obiekcie: true dla ceny z podatkiem, false dla ceny bez podatku. Jeżeli nie masz pewności, nie zakładaj kompletności ceny; objaśnij braki w priceNote. Porównuj łączne ceny tylko w takim samym zakresie. Używaj osobnych pozycji costs np. dla lotów, kolei i promów.

## Zbuduj i sprawdź

1. Uruchom `python3 -B scripts/evidence.py plan.json --as-of RRRR-MM-DD` z datą sprawdzenia. Wyjaśnij braki. Sprawdzenie lokalne nie zastępuje researchu.
2. Uruchom `python3 -B scripts/build.py plan.json nowy.html [poprzedni.json]` z katalogu JournAI z właściwymi ścieżkami. Dla pełnej walidacji użyj jsonschema. Generator scala assets/v6.html, arkusze i runtime. Przy nieustalonych datach lub niezmienionym starszym formacie użyj uproszczonego `python3 -B scripts/guide.py plan.json nowy.html [poprzedni.json]`. Nie nadpisuj istniejących plików.
3. Sprawdź przegląd, dni, mapę, ceny, warianty, wydruk i eksport. Jeśli dostępne, uruchom `node tests/audit.cjs nowy.html` (playwright-core i Chromium). Powiedz, czego nie sprawdzono. Przekaż samodzielny HTML i źródłowy JSON. Linki wymagają sieci. Przed zmianą urządzenia wyeksportuj HTML z ustawieniami lub JSON. Kopia grupowa ukrywa prywatne oferty i przywraca ceny publiczne. Ręcznie sprawdź teksty, odnośniki i zdjęcia przed udostępnieniem.
4. Przy aktualizacji wczytaj ostatni zaakceptowany JSON lub pełny eksport organizatora, uwzględnij state. Sprawdź zgodność id i version oraz indeksów terminów, osób i obiektów. Zwiększ version o 1, zachowaj poprzedni plik. Pokaż przed i po, kolejność i konsekwencje. Zmiana daty czy bazy wymaga ponownego sprawdzenia trasy, taryf i rezerwacji. Poproś o zgodę przed zastąpieniem zatwierdzonego planu. Sama zmiana dokumentu nie zmienia rezerwacji.
5. Testuj także oferty dla różnych terminów oraz wydruk A4 z dniami, wariantami i listą zadań. Eksport JSON organizatora z ustawieniami można wczytać do kolejnej wersji zgodnej podróży po zatwierdzeniu. Dopasowanie wymaga m.in. tych samych identyfikatorów noclegów, wariantów lokali i przedziałów dat. Nie przenoś wycen na inny termin ani do kopii dla grupy. Przy aktualizacji sprawdź migrację na demo przez `node tests/portability.cjs demo.html`.
