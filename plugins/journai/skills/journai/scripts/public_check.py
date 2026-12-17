"""Read-only preflight of a JournAI directory. Exit 1 for blockers, 0 with optional warnings."""
import argparse
import json
import os
from pathlib import Path
import re
import stat


ALLOWED = {
    'references': {'.md'},
    'scripts': {'.py', '.js', '.cjs', '.sh'},
    'agents': {'.yaml'},
    'assets': {'.css', '.js', '.html', '.json', '.svg', '.j2'},
    'runtime': {'.js', '.css', '.html'},
    'schemas': {'.json'},
    'tests': {'.py', '.js', '.cjs', '.json'},
}
MEDIA = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.mp4', '.pdf',
         '.svg', '.otf', '.ttf', '.woff', '.woff2', '.pbf', '.geojson'}
CACHES = {'__pycache__', '.cache', '.pytest_cache', '.mypy_cache', 'node_modules', '.venv'}
TOKEN = re.compile(
    r'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|'
    r'\b(?:gh[pousr]_[A-Za-z0-9]{28,}|github_pat_[A-Za-z0-9_]{40,}|'
    r'sk-(?:proj-)?[A-Za-z0-9_-]{32,}|AKIA[A-Z0-9]{16})\b|'
    r'https?://[^/\s:@]+:[^/\s@]+@'
)
ASSIGNMENT = re.compile(
    r'''(?i)\b(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][^"' \r\n]{8,}["']'''
)
LOCAL = re.compile(r'(?i)/(?:home|Users)/[^\s/]+/|[A-Z]:[\\/]+Users[\\/]+[^\\/\s]+[\\/]|'
                   r'/workspace/scratch/[a-zA-Z0-9]|file:///(?:private/)?(?:tmp|var)/|libfile_[\w-]{25,}')
CONTACT = re.compile(r'(?i)\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b')
EMBED = re.compile(r'data:(?:image|video|font|audio)/[^;, ]+;base64,[a-zA-Z0-9+/]{64}')
TRIP_HTML = re.compile(r'''(?s)(?:\b(?:const|var|let)\s+data\s*=\s*|<script[^>]*>)\s*\{.{0,4000}?"(?:days|terms|lodgings|people)"\s*:\s*[\[1-9]''')


def has_trip(obj):
    if not isinstance(obj, dict):
        return False
    if isinstance(obj.get('data'), dict):
        obj = obj['data']
    state = obj.get('state') if isinstance(obj.get('state'), dict) else obj
    if state.get('members') or state.get('offers'):
        return True
    return bool(obj.get('lodgings') or (obj.get('days') and
                (obj.get('start') or obj.get('people') or obj.get('terms'))))


def inspect(path, note):
    suffix = path.suffix.lower()
    name = path.name.lower()
    if name in {'.env', '.npmrc', '.netrc', 'credentials.json', 'id_rsa', 'id_ed25519'} or \
            (name.startswith('.env.') and name != '.env.example') or suffix in {'.p12', '.pfx', '.key'}:
        note('block', 'credential-file')
        return
    if suffix in {'.pyc', '.pyo'} or set(path.parts) & CACHES:
        note('warn', 'remove-cache')
        return
    if suffix in {'.exe', '.dll', '.so', '.dylib', '.wasm', '.zip', '.tgz', '.gz'}:
        note('block', 'binary-or-archive')
        return
    if suffix in MEDIA:
        note('warn', 'review-media-license')
        if suffix not in {'.svg', '.geojson'}:
            return
    if path.as_posix() not in {'SKILL.md', '.gitignore', 'LICENSE', 'LICENSE.md'} and \
            suffix not in ALLOWED.get(path.parts[0], set()) and suffix not in MEDIA:
        note('warn', 'review-unexpected-file')


def inspect_content(path, payload, note):
    if payload.startswith((b'\x7fELF', b'MZ\x90\x00', b'PK\x03\x04')):
        note('block', 'binary-or-archive')
        return
    try:
        text = payload.decode('utf-8-sig')
    except UnicodeDecodeError:
        if path.suffix.lower() not in MEDIA:
            note('warn', 'unreadable-binary')
        return
    if TOKEN.search(text):
        note('block', 'secret-pattern')
    if ASSIGNMENT.search(text):
        note('warn', 'review-credential-literal')
    if LOCAL.search(text):
        note('warn', 'review-personal-path')
    if any(not email.lower().endswith(('@example.com', '@example.org', '@example.net', '.invalid'))
           for email in CONTACT.findall(text)):
        note('warn', 'review-contact')
    if EMBED.search(text):
        note('warn', 'review-embedded-media')
    if path.suffix.lower() == '.json':
        try:
            obj = json.loads(text)
        except (ValueError, RecursionError):
            note('warn', 'invalid-json')
        else:
            if has_trip(obj):
                note('warn' if path.parts[0] == 'tests' else 'block', 'trip-or-state')
    if path.suffix.lower() in {'.htm', '.html'} and TRIP_HTML.search(text):
        note('block', 'generated-trip-html')


def scan(root):
    issues = []
    def error(_exc):
        issues.append(dict(level='block', path='.', reason='unreadable-directory'))

    for folder, dirs, files in os.walk(root, followlinks=False, onerror=error):
        for name in sorted(dirs+files):
            full = Path(folder)/name
            path = full.relative_to(root)
            if name == '.git':
                if name in dirs:
                    dirs.remove(name)
                continue

            def note(level, reason):
                issues.append(dict(level=level, path=path.as_posix(), reason=reason))

            try:
                info = full.lstat()
                if stat.S_ISLNK(info.st_mode):
                    note('block', 'symlink')
                    continue
                if stat.S_ISDIR(info.st_mode):
                    if name in CACHES:
                        note('warn', 'remove-cache')
                        dirs.remove(name)
                    continue
                if not stat.S_ISREG(info.st_mode):
                    note('block', 'special-file')
                    continue
                inspect(path, note)
                if info.st_size > 8 * 1024 * 1024:
                    note('block', 'too-large-for-review')
                elif name not in {'.env', '.npmrc', '.netrc'}:
                    inspect_content(path, full.read_bytes(), note)
            except OSError:
                note('block', 'unreadable-file')
    if (root/'SKILL.md').is_symlink() or not (root/'SKILL.md').is_file():
        issues.append(dict(level='block', path='SKILL.md', reason='missing-entrypoint'))
    return sorted(issues, key=lambda x: (x['level'], x['path'], x['reason']))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path, nargs='?', default=Path(__file__).resolve().parents[1])
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    if not args.root.is_dir() or args.root.is_symlink():
        parser.error('Wskaż katalog pakietu, nie dowiązanie.')
    findings = scan(args.root)
    count = sum(x['level'] == 'block' for x in findings)
    if args.json:
        print(json.dumps(findings, ensure_ascii=False))
    else:
        for issue in findings:
            print('{level} [{reason}] {path}'.format(**issue))
        print(f'Blokady: {count}; do przeglądu: {len(findings)-count}. '
              'Sprawdź ręcznie prawa do zasobów i prywatność. Niczego nie opublikowano.')
    return int(bool(count))


if __name__ == '__main__':
    raise SystemExit(main())
