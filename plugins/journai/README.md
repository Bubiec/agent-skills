# <img src="skills/journai/assets/icon.svg" width="40" height="40" alt=""> JournAI

Zaplanuj wyjazd po polsku i zabierz w drogę jeden plik HTML. Przykład to fikcyjna wyprawa w góry. Cztery osoby jeżdżą na nartach, dwie spacerują. Porównaj terminy i sprawdź, jak zmieni się budżet, kiedy jedna osoba wybierze karnet na dwa dni.

[Pobierz JournAI (ZIP)](https://github.com/Bubiec/agent-skills/releases/download/journai-v0.1.0/journai.zip) · [Pobierz przykład HTML](https://github.com/Bubiec/agent-skills/releases/download/journai-v0.1.0/JournAI-demo.html)

## Zacznij w przeglądarce

Jeśli masz plik **JournAI-demo.html**, otwórz go w przeglądarce z włączonym JavaScriptem. Możesz go też wygenerować z kodu poniżej.

1. Wybierz **Stwórz własny plan z AI**. Skopiuj polecenie do swojego czatu AI i odpowiedz na pytania.
2. Wklej samą odpowiedź JSON do formularza w pliku. Kliknij **Pobierz mój HTML**.
3. Otwórz pobrany plan. Sprawdź daty, ceny i źródła. Cennik nie potwierdza dostępności.

Tryb Start obsługuje jeden termin, plan dni, porównanie noclegów, pakowanie i uproszczony budżet. Rozmowa odbywa się w wybranym czacie. Do czytania zapisanego planu wystarczy przeglądarka. Linki do źródeł i wyszukiwanie na mapach wymagają internetu.

## Pełny skill dla agenta

Pełna wersja pozwala porównać terminy, zapisać oferty i ustawić koszty dla poszczególnych osób. Potrzebujesz agenta z obsługą plików i Pythona 3.10 lub nowszego. Do sprawdzenia aktualnych ofert agent potrzebuje dostępu do sieci.

- **ChatGPT**. Jeśli widzisz opcję [przesyłania skilli z komputera](https://help.openai.com/en/articles/20001066-skills-in-chatgpt), użyj paczki `journai.zip` zawierającej folder `journai`. Poniżej znajdziesz sposób jej utworzenia. ZIP całego repozytorium zawiera też inne narzędzia.
- **Codex**. Skopiuj cały folder [skills/journai](skills/journai/) do `.agents/skills/` w swoim projekcie. Plik powinien znaleźć się pod ścieżką `.agents/skills/journai/SKILL.md`.
- **Claude Code**. Dodaj katalog przez `/plugin marketplace add Bubiec/agent-skills`, a następnie użyj `/plugin install journai@bubiec`.

Przykładowe polecenie dla agenta

> Użyj JournAI. Chcemy spędzić cztery dni w górach. Część grupy nie jeździ na nartach. Porównaj dwa miejsca pod kątem powrotu z wyciągu i spacerów bez samochodu. Oddziel rezerwacje od pomysłów. Pokaż, czego jeszcze nie udało się potwierdzić. Przygotuj HTML i JSON. Niczego nie rezerwuj.

Zachowaj JSON do kolejnej rozmowy. Przed zmianą urządzenia wyeksportuj ustawienia. Pełny eksport organizatora może zawierać prywatne oferty. Dla uczestników przygotuj kopię grupową i sprawdź jej treść, zdjęcia oraz linki. Nie dodawaj do planu dokumentów, danych płatniczych ani kodów rezerwacji. Zmiana daty w pliku nie zmienia rezerwacji.

[Instrukcja korzystania z planu](skills/journai/references/start.md) · [Instrukcje dla agenta](skills/journai/SKILL.md) · [Przykładowe dane](skills/journai/tests/demo.py)

## Build from source

JournAI currently produces Polish guides. From the repository root, use a fresh output directory for each build. Use `python3` if that is the Python 3 command on your system.

```sh
python -m pip install "jsonschema[format-nongpl]>=4.18,<5"
python -B plugins/journai/package_skill.py out/journai-release
```

This creates `journai.zip` for a skill importer and `JournAI-demo.html` for a browser. The demo uses fictional data. Keep personal trips outside the skill directory. For a real trip, have the agent fill in [the template](skills/journai/assets/trip.json) using [the schema](skills/journai/schemas/trip.schema.json). Save the resulting file as `trip.json` outside the repository and pass its path to the commands below.

```sh
python -B plugins/journai/skills/journai/scripts/evidence.py ../trip.json
python -B plugins/journai/skills/journai/scripts/build.py ../trip.json ../trip.html
```

To run the offline browser tests, make `playwright-core` available to Node and set `CHROMIUM_PATH` to a local Chromium executable.

```sh
python -B plugins/journai/skills/journai/tests/scenarios.py --audit
node plugins/journai/skills/journai/tests/audit.cjs out/journai-release/JournAI-demo.html
node plugins/journai/skills/journai/tests/starter.cjs out/journai-release/JournAI-demo.html
node plugins/journai/skills/journai/tests/portability.cjs out/journai-release/JournAI-demo.html
```

The entire JournAI plugin, including instructions, documentation and bundled assets, is licensed under [MIT](skills/journai/LICENSE).
