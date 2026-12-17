"""Read-only evidence checks; warnings never imply an offer is available."""
import argparse
import json
import math
import re
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit


def iso(value):
    try:
        return date.fromisoformat(value)
    except (ValueError, TypeError):
        return None


def number(value):
    return type(value) is int or (type(value) is float and math.isfinite(value))


def valid_url(url):
    try:
        p = urlsplit(url)
        return bool(p.scheme in ('http', 'https') and p.hostname and not p.username
                    and not re.search(r'\s', url))
    except (TypeError, ValueError, AttributeError):
        return False


def audit(data, state=None, as_of=None, max_age=30):
    """Return findings, not raw user text, correspondence or contact data."""
    today = as_of or date.today()
    state = state if state is not None else data.get('state') or {}
    findings = []

    def warn(code, path, message):
        findings.append(dict(code=code, path=path, message=message))

    def checked(row, path):
        day = iso(row.get('checked'))
        if day is None or day > today:
            warn('checked', path, 'Brak poprawnej daty weryfikacji.')
        elif (today-day).days > max_age:
            warn('stale', path, f'Weryfikacja starsza niż {max_age} dni. Sprawdź ponownie.')

    sources, ids = {}, set()
    for group in ('sources', 'days', 'sections', 'costs', 'lodgings', 'terms'):
        for i, row in enumerate(data.get(group) or []):
            path = f'{group}[{i}]'
            rid = row.get('id')
            if not isinstance(rid, str) or not rid.strip():
                if group not in ('lodgings', 'terms'):
                    warn('id', path, 'Brak identyfikatora.')
                continue
            if rid in ids:
                warn('duplicate', path, 'Powtórzony identyfikator.')
            ids.add(rid)
            if group == 'sources':
                sources[rid] = row
                checked(row, path)
                if not valid_url(row.get('url')):
                    warn('url', path, 'Nieprawidłowy adres publicznego źródła.')

    def reference(key, path):
        if not isinstance(key, str) or key not in sources:
            warn('reference', path, 'Brak źródła lub nieznany identyfikator.')
            return {}
        return sources[key]

    for group in ('days', 'sections', 'costs', 'places'):
        for i, row in enumerate(data.get(group) or []):
            path = f'{group}[{i}]'
            if 'source' in row:
                reference(row['source'], path)
            for j, text in enumerate(row.get('items') or []):
                for key in re.findall(r'\[([\w.-]+)\]', str(text)):
                    reference(key, f'{path}.items[{j}]')

    terms = list(data.get('terms') or [data])
    base_count = len(terms)
    starts = state.get('customStarts', [])
    if not isinstance(starts, list) or len(starts)>30:
        raise ValueError('Nieprawidłowa lista dat')
    if starts:
        first, last = (iso(terms[0].get(k)) for k in ('start','end'))
        seen = {t.get('start') for t in terms}
        for value in starts:
            day = iso(value)
            if not first or not last or not day or day.isoformat()!=value or value in seen or day.year<1000:
                raise ValueError('Nieprawidłowa lub powtórzona data')
            seen.add(value)
            terms.append(dict(start=value, end=(day+(last-first)).isoformat()))
    lodgings = data.get('lodgings') or []
    offers = state.get('offers') or {}
    guests = len(state.get('members') or []) or data.get('people')
    cars = state.get('cars', (data.get('calculator') or {}).get('cars'))
    limits = data.get('constraints') or {}
    valid_keys = set()
    for j, term in enumerate(terms):
        start, end = iso(term.get('start')), iso(term.get('end'))
        nights = (end-start).days if start and end else None
        if nights is None or nights < 0:
            warn('period', f'terms[{j}]', 'Ustal poprawny zakres dat.')
        for i, hotel in enumerate(lodgings):
            key = f'{i}:{j}'
            valid_keys.add(key)
            path = f'lodgings[{i}].terms[{j}]'
            prices, refs = hotel.get('prices') or [], hotel.get('priceSources') or []
            # Legacy one-week documents put the main lodging in calculator.rows.
            if not data.get('terms') and 'prices' not in hotel and nights == 7:
                prices = hotel.get(f'weekly{guests}') or []
                calc = data.get('calculator') or {}
                if i == 0 and not prices and calc.get('nights') == nights:
                    prices = [v[1] * nights for v in calc.get('rows', [])
                              if len(v) > 1 and v[0] == guests and number(v[1])]
            if 'prices' in hotel and len(prices) != base_count and not j:
                warn('price_count', path, 'Liczba pozycji cennika nie odpowiada liczbie terminów.')
            rate = prices[j] if j < min(base_count,len(prices)) else None
            source = reference(refs[j] if j < len(refs) else hotel.get('source'), path)
            if rate is not None:
                if not number(rate) or rate <= 0:
                    warn('rate', path, 'Nieprawidłowa cena pobytu.')
                for field, expected in [('people', guests), ('nights', nights)]:
                    if expected and source.get(field) not in (None, expected):
                        warn('scope', path, 'Taryfa dla innej liczby osób lub nocy.')
                for field, boundary in [('validFrom', start), ('validTo', end)]:
                    if field not in source:
                        continue
                    value = iso(source[field])
                    if not value or (boundary and (value > start if field == 'validFrom'
                            else value < end-timedelta(days=1))):
                        warn('season', path, 'Brak pokrycia wszystkich nocy przez taryfę.')
                if source.get('includesTax') is not True:
                    warn('tax', path, 'Sprawdź, czy podatek uwzględniono dokładnie raz.')
            entry = offers.get(key) or {}
            status = entry.get('status') or 'unknown'
            if status in ('unavailable', 'rejected'):
                if state.get('hotel') == i and state.get('term') == j:
                    warn('excluded', path, 'Wybrano niedostępny lub odrzucony obiekt.')
                continue
            price = entry.get('price')
            if price is not None and (not number(price) or price <= 0):
                warn('price', path, 'Nieprawidłowa wycena grupowa.')
            if price is None and (rate is None or status == 'quoted'):
                warn('missing_price', path, 'Brak wyceny całej grupy.')
            if status in ('quoted', 'available', 'booked') or price is not None:
                checked(entry, path)
            expiry = entry.get('expires')
            if status != 'booked' and expiry and (not iso(expiry) or iso(expiry) < today):
                warn('expired', path, 'Zweryfikuj termin ważności oferty.')
            if status not in ('available', 'booked'):
                warn('availability', path, 'Brak potwierdzenia dostępności dla grupy.')

            if status == 'booked' and (not iso(entry.get('checked'))):
                warn('booking', path, 'Sprawdź dokument potwierdzający rezerwację.')
            missing, failed = [], []
            verified = {**hotel, **(hotel.get('verified') or {})}
            values = {**verified, **{k: v for k, v in entry.items() if v is not None and v != ''}}
            for field, needed in [('beds', guests), ('parking', cars), ('walk', limits.get('maxWalk'))]:
                if not number(needed) or needed <= 0:
                    continue
                actual = values.get(field)
                if not number(actual) or actual < 0:
                    missing.append(field)
                elif (actual > needed if field == 'walk' else actual < needed):
                    failed.append(field)
            for field in ('noSofa', 'singles'):
                if limits.get(field) is True:
                    actual = values.get(field)
                    if actual is False:
                        failed.append(field)
                    elif actual is not True:
                        missing.append(field)
            if missing:
                warn('unknown', path, 'Niepotwierdzone: '+', '.join(missing))
            if failed:
                warn('constraint', path, 'Niespełnione: '+', '.join(failed))

    for key in offers:
        if key not in valid_keys:
            warn('orphan', 'offers', 'Oferta nie pasuje do żadnej pary obiekt–termin.')
    return findings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan', type=Path)
    parser.add_argument('--state', type=Path)
    parser.add_argument('--as-of', type=date.fromisoformat, default=date.today())
    parser.add_argument('--max-age', type=int, default=30)
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    try:
        raw = json.loads(args.plan.read_text(encoding='utf-8'))
        extra = json.loads(args.state.read_text(encoding='utf-8')) if args.state else raw
        state = extra.get('state', extra if args.state else None)
        results = audit(raw.get('data', raw), state, args.as_of, args.max_age)
    except (OSError, ValueError, TypeError, AttributeError, KeyError, OverflowError) as exc:
        parser.error(f'Niepoprawny plik lub struktura planu: {type(exc).__name__}')
    if args.json:
        print(json.dumps(results, ensure_ascii=False))
    else:
        print(f'Kontrola lokalna: {len(results)} ostrzeżeń. Nie potwierdza dostępności.')
        for item in results:
            print('{path} [{code}] {message}'.format(**item))


if __name__ == '__main__':
    main()
