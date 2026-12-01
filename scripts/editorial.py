"""Apply an editorial review file to the question bank.

Line format (one per question, '#' comments allowed):
  id|action|style|new question|new explanation
action: keep | rewrite | retire ; style: absurd | surprising | everyday | other
Empty question/explanation fields leave the text unchanged. Prints a summary.
"""
import json, glob, sys
path = sys.argv[1]
files = {f: json.load(open(f)) for f in glob.glob('content/questions/*.json')}
by = {q['id']: q for qs in files.values() for q in qs}
stats = {'keep': 0, 'rewrite': 0, 'retire': 0}
for line in open(path, encoding='utf8'):
    line = line.rstrip('\n')
    if not line.strip() or line.startswith('#'):
        continue
    parts = line.split('|')
    parts += [''] * (5 - len(parts))
    qid, action, style, nq, ne = [p.strip() for p in parts[:5]]
    q = by.get(qid)
    if not q:
        print('unknown id', qid); continue
    if action not in stats:
        print('bad action', line); continue
    stats[action] += 1
    if style:
        q['style'] = style
    if action == 'retire':
        q['status'] = 'rejected'
        q['retiredReason'] = 'v1.1 editorial: textbook/boring or repetitive'
        continue
    if nq:
        q['question'] = nq
    if ne:
        q['explanation'] = ne
    q['reviewed'] = 'v1.1-he'
for f, qs in files.items():
    json.dump(qs, open(f, 'w'), ensure_ascii=False, indent=2)
    open(f, 'a').write('\n')
print(stats)
