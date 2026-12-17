# JournAI · jak zacząć

> [!tip] Najkrótsza ścieżka
> Otwórz pobrane demo w zwykłej przeglądarce z włączonym JavaScriptem, nie w podglądzie wiadomości. Wybierz **Stwórz własny plan z AI**. Skopiuj polecenie, wklej do czatu, odpowiedz na pytania. Wklej końcowy JSON z powrotem do demo i wybierz **Pobierz mój HTML**. Otwórz pobraną kopię. Wywiad i research odbywają się w czacie, nie w pliku.

## Co wybrać

| Sposób | Co jest potrzebne | Zakres |
| --- | --- | --- |
| Gotowy plan HTML | Przeglądarka z obsługą plików i JavaScript | Czytanie, edycja ustawień, druk i eksport. Bez logowania. Zewnętrzne strony potrzebują sieci. |
| JournAI Start z demo | Przeglądarka i czat generujący JSON | Jeden termin, dni, plan B, alternatywne noclegi, koszt zbiorczy poza noclegiem, pakowanie. Bez Pythona, instalacji, konta w JournAI ani klucza API. |
| Pełny JournAI | Agent potrafiący czytać umiejętności, uruchamiać Python 3.10+ i zwracać pliki | Pełny generator, porównania, oferty, personalizacja i weryfikacja. Do researchu potrzebna sieć. |
| ChatGPT w przeglądarce | Uprawnienia konta, dostępne narzędzia i zgodny pakiet | Dostępność importu zależy od konta. Nie obiecuj importerowi kodu dostępu do plików, sieci ani Pythona bez sprawdzenia. |

## Jak podjąć decyzję w grupie

- Użyj strzałek w górnym pasku, żeby przeglądać terminy chronologicznie. Kliknij datę, żeby wybrać dowolny wariant lub podać własny dzień wyjazdu. Powrót ustawi się według długości planu. Nowy termin wymaga własnej wyceny. Aby wrócić, kliknij wcześniejszy wariant. Przełączenie daty nie zmienia rezerwacji.
- W **Przeglądzie** porównaj ceny noclegów. Górna średnia nie obejmuje karnetów. W panelu pod nią zobaczysz, ile płacą poszczególne grupy. Szczegóły co do grosza są w **Budżecie**.
- W **Ofertach** otwórz komórkę obiektu i terminu. Szkic niczego nie wysyła. Po odpowiedzi wpisz kwotę za całą grupę z opłatami, okres ważności i warunki. To nie zmienia głównego terminu. Cennik nie potwierdza dostępności.
- Na telefonie dodatkowe sekcje znajdziesz pod **Więcej**. Kolejność dni i punktów zmienisz przez **Plan → Edytuj kolejność**. Przed drukowaniem sprawdź daty, wybraną bazę i widoczne kwoty.

## Pełna wersja

1. W ChatGPT w przeglądarce sprawdź **Wtyczki → Umiejętności → Dodaj → Prześlij z komputera**, jeśli opcja jest dostępna. Dla wydania spakowanego jako zgodna wtyczka użyj **Wtyczki → Dodaj plik ZIP**. Archiwum źródeł to nie to samo co paczka wtyczki. Import kopii nie zapewnia aktualizacji.
2. Do pracy lokalnej w Codex umieść zaufany i przejrzany katalog journai w `.agents/skills/` projektu. Poproś o wygenerowanie syntetycznego przykładu: „Użyj $journai. Zbuduj demo, sprawdź plik i przekaż mi HTML”. Sprawdź, czy agent potrafi generować i oddawać pliki.
3. Zacznij własną podróż: „Użyj JournAI. Chcemy pojechać w góry. Najpierw ustal wymagania, porównaj bazy i zaproponuj dwa warianty. Niczego nie rezerwuj”. Na końcu poproś o HTML i JSON.
4. Wybierz **Plik i eksport → Eksport JSON** przed zmianą urządzenia lub czatu. Aby kontynuować, dołącz eksport i napisz: „Wczytaj ten plan, zachowaj wybory. Zaproponuj korektę, pokaż różnice i wygeneruj kolejną wersję”. Nie polegaj wyłącznie na lokalnej pamięci przeglądarki. W nowym HTML wybierz **Plik i eksport → Wczytaj ustawienia** i użyj pełnego eksportu JSON z tej samej podróży, nie początkowych danych planu. Organizator może potwierdzić import z tej samej lub poprzedniej zgodnej wersji; kopia grupowa przyjmuje wyłącznie zapis grupy z tej samej wersji. Po migracji sprawdź zachowane wyceny i daty.
5. Uczestnikom udostępniaj przejrzany **HTML dla grupy**, nie prywatny JSON. Sprawdź też teksty i zdjęcia. Plan grupowy nie jest automatycznie materiałem do publikacji w internecie.

Weryfikacja dokumentacji: 16.12.2026. Przy wydaniu ponownie sprawdź [Umiejętności](https://help.openai.com/pl-pl/articles/20001066-skills-in-chatgpt), [Wtyczki](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) i [format i lokalizacje](https://learn.chatgpt.com/docs/build-skills). Publikacja w katalogu wtyczek zawierających tylko umiejętności jest ograniczona do wybranych wydawców.

## Przygotowanie przykładu i współpraca

- Generuj demo poza katalogiem pakietu: `python3 -B tests/demo.py /ścieżka/JournAI-demo.html`. Polecenie dla dowolnego czatu oraz format danych wejściowych są w `runtime/starter.js`. Nie mieszaj go z pełnym formatem eksportu. Jeśli nie można uruchomić skryptu, ale użytkownik ma demo, wygeneruj tylko zgodny JSON według tego polecenia.
- Sprawdzaj minimalny przykład na fikcyjnych danych. Do zgłoszenia błędu dołącz kroki, przeglądarkę, szerokość ekranu, wynik oczekiwany i faktyczny. Nie publikuj surowych planów, stanów, korespondencji ani danych rzeczywistych osób.
- Do zmian dołącz test. Uruchom `python3 -B tests/scenarios.py --audit` oraz `node tests/starter.cjs /ścieżka/JournAI-demo.html` z playwright-core i Chromium (CHROMIUM_PATH lub @sparticuz/chromium). Sprawdź też rzeczywiste urządzenia mobilne, wydruk i import w docelowym koncie. Samo przestawienie szerokości ekranu w Chromium nie potwierdza zgodności z Safari.
- Przed publikacją: `python3 -B scripts/public_check.py`, ręczny audyt praw do ikon, map, zdjęć i prywatności, potwierdzenie licencji kodu, weryfikacja zawartości wydania i decyzja właściciela. Nie przenoś do wydania pamięci podręcznych, danych prywatnych ani historii prywatnych plików. Używaj syntetycznego przykładu także na zrzutach ekranu.
