import json,sys
f=sys.argv[1]; start=int(sys.argv[2]) if len(sys.argv)>2 else 0; n=int(sys.argv[3]) if len(sys.argv)>3 else 999
qs=[q for q in json.load(open(f)) if q['status']!='rejected']
for q in qs[start:start+n]:
  print(f"{q['id']}|{q['kind'][0]}|{q['question']}|{q['explanation']}")
