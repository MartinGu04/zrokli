"""Set a field on a question: python3 scripts/setq.py <id> <key> <json-value>"""
import json, glob, sys
qid, key, val = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
for p in glob.glob('content/questions/*.json'):
    qs = json.load(open(p))
    for q in qs:
        if q['id'] == qid:
            q[key] = val
            json.dump(qs, open(p, 'w'), ensure_ascii=False, indent=2); open(p, 'a').write('\n')
            print('ok', qid, key); sys.exit()
print('not found', qid)
