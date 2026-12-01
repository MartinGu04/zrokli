#!/usr/bin/env bash
# Multi-peek: each arg pair "Title|regex" against en.wikipedia (prefix he: for Hebrew wiki, or full https URL)
while IFS='|' read -r t re; do
  [ -z "$t" ] && continue
  if [[ "$t" == https* ]]; then u="$t"; elif [[ "$t" == he:* ]]; then u="https://he.wikipedia.org/wiki/${t#he:}"; else u="https://en.wikipedia.org/wiki/$t"; fi
  echo "## $t /$re/"
  NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 node --experimental-strip-types "$(dirname "$0")/peek.ts" "$u" "$re" ${CTX:-70} | grep -v '^HTTP 200' | grep -v '^$' | head -${N:-2}
done
