"""Print sentences with numbers+units from a cached/peeked page: python3 scripts/numsent.py <Title> [max]"""
import hashlib, re, sys, subprocess, os
title = sys.argv[1]; mx = int(sys.argv[2]) if len(sys.argv) > 2 else 40
from urllib.parse import quote
url = title if title.startswith('http') else ('https://he.wikipedia.org/wiki/' + quote(title[3:]) if title.startswith('he:') else 'https://en.wikipedia.org/wiki/' + title)
f = '.cache/sources/' + hashlib.sha1(url.encode()).hexdigest() + '.txt'
if not os.path.exists(f):
    subprocess.run(['node', '--experimental-strip-types', 'scripts/peek.ts', url, 'zzzz'], env={**os.environ, 'NODE_USE_ENV_PROXY': '1', 'NODE_NO_WARNINGS': '1'}, capture_output=True)
t = re.sub(r'\s+', ' ', open(f).read())
t = re.sub(r'&lt;.*?\}\]\}\'>', '', t)
t = t[t.find('from wikipedia, the free encyclopedia'):] if 'from wikipedia' in t else (t[t.find('האנציקלופדיה החופשית'):] if 'האנציקלופדיה החופשית' in t else t)
end = max(t.find(' references [ edit ]'), t.find(' הערות שוליים')); t = t[:end] if end > 0 else t
units = r'(km|kg|tonnes|tons|litres|liters|metres|meters|million|billion|trillion|per cent|percent|%|hours|days|years|times|km/h|mph|°c|calories|grams|cm|mm|seconds|minutes|ק"מ|קילומטר|טון|ליטר|מיליון|מיליארד|אחוז|שנים|מטר|ק"ג|קילוגרם|תושבים|דונם|שקל|ש"ח)'
n = 0
for s in re.split(r'(?<=[.!?]) ', t):
    if re.search(r'\d', s) and re.search(units, s) and 40 < len(s) < 320 and '{{' not in s and 'retrieved' not in s:
        print('-', s.strip()[:300]); n += 1
        if n >= mx: break
