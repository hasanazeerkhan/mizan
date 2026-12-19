"""Build an Assist Cricket import file from public CricHeroes scorecard pages.

usage: python -I cricheroes_import.py <saved matches page .html> <out.json> [cache dir]

Reads every /scorecard/<id>/... link from the saved player "Matches" page, opens each
public scorecard (cached, 1.5 s apart), finds PLAYER_ID's batting line and writes
{"source": "cricheroes", "matches": [...]} in the Cricket app's match shape.
"""
import json, os, re, sys, time, urllib.request
from datetime import datetime, timedelta

PLAYER_ID = 13198010
PREFER = ['G Corner']  # spellings to keep when scorers' variants are merged
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'
dec = json.JSONDecoder()


def payload(html):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, re.S)
    return ''.join(json.loads('"' + c + '"') for c in chunks)


def enclosing(p, pos, test):
    """Smallest JSON object around pos that satisfies test."""
    k = pos
    while k > 0:
        k = p.rfind('{', 0, k)
        try:
            o, end = dec.raw_decode(p, k)
        except ValueError:
            continue
        if end > pos and isinstance(o, dict) and test(o):
            return o
    return None


def friendly_out(t):
    """Just the mode of dismissal, no names: Caught, Bowled, Run out, ..."""
    t = re.sub(r'\s+', ' ', (t or '').replace('\u2020', '')).strip().lower()
    for pattern, label in [
        (r'c ?& ?b\b.*', 'Caught & bowled'),
        (r'c \S.*', 'Caught'),
        (r'st \S.*', 'Stumped'),
        (r'lbw\b.*', 'LBW'),
        (r'hit wicket\b.*', 'Hit wicket'),
        (r'b \S.*', 'Bowled'),
        (r'run out\b.*', 'Run out'),
        (r'retired out\b.*', 'Retired out'),
        (r'obstruct.*', 'Obstructing the field'),
        (r'handled.*', 'Handled the ball'),
        (r'timed out\b.*', 'Timed out'),
    ]:
        if re.fullmatch(pattern, t):
            return label
    return t[:1].upper() + t[1:]


# The app stores dismissals as fixed keys (+ catch position); see src/apps/cricket/logic.js.
DISMISSAL_KEYS = {
    'Caught': ('caught', None),
    'Caught & bowled': ('caught', 'Bowler'),
    'Bowled': ('bowled', None),
    'Run out': ('runOut', None),
    'Stumped': ('stumped', None),
    'Hit wicket': ('hitWicket', None),
}


def nice_ground(g):
    g = (g or '').strip()
    if 'ponmalai' in g.lower():
        return 'Ponmalai'
    return g.title() if g and (g == g.lower() or (g == g.upper() and len(g) > 3)) else g


def fetch(url, path):
    if os.path.exists(path):
        return open(path, encoding='utf-8').read()
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    html = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
    open(path, 'w', encoding='utf-8').write(html)
    time.sleep(1.5)
    return html


def convert(html, mid):
    p = payload(html)
    info = enclosing(p, p.find('"is_super_over"'), lambda o: 'ground_name' in o and 'start_datetime' in o)
    if info is None:
        return None, 'no match info'
    if (info.get('status') or '').lower() != 'past':
        return None, f"not played yet ({info.get('status')})"
    inn = me = None
    dnb = False
    for mt in re.finditer(r'"batting":\[', p):
        o = enclosing(p, mt.start(), lambda o: 'batting' in o and 'team_id' in o)
        if not o:
            continue
        hit = next((b for b in o['batting'] if b.get('player_id') == PLAYER_ID), None)
        if hit:
            inn, me = o, hit
            break
        if any(b.get('player_id') == PLAYER_ID for b in o.get('to_be_bat') or []):
            inn, me, dnb = o, {}, True
            break
    if inn is None:
        return None, 'not in either batting list'
    ist = datetime.strptime(info['start_datetime'][:19], '%Y-%m-%dT%H:%M:%S') + timedelta(hours=5, minutes=30)
    res = (info.get('match_result') or '').lower()
    team = (inn.get('teamName') or '').strip().lower()
    winner = (info.get('winning_team') or '').strip().lower()
    if res == 'resulted' and winner:
        result = 'won' if winner == team else 'lost'
    elif 'tie' in res:
        result = 'tie'
    elif res in ('abandoned', 'no result', 'draw'):
        result = 'nr'
    else:
        result = ''
    how = (me.get('how_to_out') or '').strip()
    not_out = not dnb and how.lower() in ('not out', 'retired hurt', 'retired not out', '')
    status = 'dnb' if dnb else 'notOut' if not_out else 'out'
    mode = friendly_out(how) if status == 'out' else ''
    dismissal, caught_at = DISMISSAL_KEYS.get(mode, (None, None))
    played = status != 'dnb'
    return {
        'id': f'ch-{mid}',
        'date': ist.strftime('%Y-%m-%d'),
        'ground': nice_ground(info.get('ground_name')),
        'overs': str(info.get('overs') or ''),
        'status': status,
        'runs': me.get('runs', 0) if played else None, 'balls': me.get('balls', 0) if played else None,
        'fours': me.get('4s', 0) if played else None, 'sixes': me.get('6s', 0) if played else None,
        'dismissal': dismissal,
        'caughtAt': caught_at,
        'result': result,
        # Modes outside the app's fixed list (LBW, retired out, ...) are kept as text here.
        'reflect': f'Out: {mode}' if mode and not dismissal else '',
        'createdAt': int(ist.timestamp() * 1000),
    }, None


def main():
    src, out = sys.argv[1], sys.argv[2]
    cache = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(out) or '.', 'sc-cache')
    os.makedirs(cache, exist_ok=True)
    page = open(src, encoding='utf-8', errors='replace').read()
    links = []
    for m in re.finditer(r'/scorecard/(\d+)/[^"\'\s\\<>]*', page):
        mid = m[1]
        if mid not in [l[0] for l in links]:
            path = re.sub(r'/(summary|scorecard|commentary|analysis|mvp|teams|live)$', '', m[0])
            links.append((mid, 'https://cricheroes.com' + path + '/scorecard'))
    print(f'{len(links)} matches found in {os.path.basename(src)}')
    matches, skipped = [], []
    for mid, url in links:
        try:
            m, why = convert(fetch(url, os.path.join(cache, mid + '.html')), mid)
        except Exception as e:  # keep going; report at the end
            m, why = None, f'error: {e}'
        if m:
            matches.append(m)
            score = 'DNB' if m['status'] == 'dnb' else f"{m['runs']}{'*' if m['status'] == 'notOut' else ''}({m['balls']})"
            how = m['dismissal'] or m['reflect'] or m['status']
            print(f"  {m['date']}  {score}  {m['result'] or '-':4}  {m['ground']}  |  {how}{' @ ' + m['caughtAt'] if m['caughtAt'] else ''}")
        else:
            skipped.append((mid, why))
    # Scorers spell the same ground differently ("G Coner", "Gcorner"): merge near-identical names
    # into the most used spelling.
    def key(g): return re.sub(r'[^a-z]', '', g.lower())
    def close(a, b):
        if abs(len(a) - len(b)) > 2: return False
        d = list(range(len(b) + 1))
        for i, ca in enumerate(a, 1):
            prev, d[0] = d[0], i
            for j, cb in enumerate(b, 1):
                prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (ca != cb))
        return d[-1] <= 2
    counts = {}
    for m in matches:
        if m['ground']: counts[m['ground']] = counts.get(m['ground'], 0) + 1
    for g in PREFER:
        if any(close(key(g), key(c)) for c in counts): counts[g] = counts.get(g, 0) + 1000
    names = sorted(counts, key=lambda g: (-counts[g], -(' ' in g), g))
    canon = {}
    for g in names:
        canon[g] = next((c for c in names if c in canon.values() and close(key(c), key(g))), g)
    for m in matches:
        if m['ground'] in canon and canon[m['ground']] != m['ground']:
            print(f"  ground: {m['ground']} -> {canon[m['ground']]}")
            m['ground'] = canon[m['ground']]
    matches.sort(key=lambda m: (m['date'], m['createdAt']), reverse=True)
    for mid, why in skipped:
        print(f'  skipped {mid}: {why}')
    json.dump({'source': 'cricheroes', 'player': PLAYER_ID, 'matches': matches}, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'wrote {len(matches)} matches to {out}')


if __name__ == '__main__':
    main()
