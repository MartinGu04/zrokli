"""Print current bank counts for the PR description (markdown table rows)."""
import json, glob, collections
qs = [q for p in glob.glob('content/questions/*.json') for q in json.load(open(p))]
live = [q for q in qs if q['status'] == 'published']
st = collections.Counter(q.get('style') for q in live)
retired = sum(1 for q in qs if q.get('retiredReason'))
new = sum(1 for q in live if q.get('reviewed') == 'v1.1-he' and q['id'] not in set())
n = len(live)
pct = lambda k: round(100 * st[k] / n)
print(f"LIVE={n} RETIRED={retired} absurd={st['absurd']}({pct('absurd')}%) surprising={st['surprising']}({pct('surprising')}%) everyday={st['everyday']}({pct('everyday')}%) other={st['other']}({pct('other')}%)")
