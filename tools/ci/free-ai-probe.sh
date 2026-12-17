#!/usr/bin/env bash
# Which keyless free AIs answer, how fast, and what they do when asked several times in a row
# (for the free AI rotation in host.js). Run from CI: the sandbox can't reach them.
set -u
sys=$(python3 -c "print('You are Capri, a playful cyberpunk desktop companion. Answer in Spanish, short. ' * 60)")
list() { echo "== $1 models"; curl -s --max-time 20 ${3:+-H "authorization: Bearer $3"} "$2" | head -c 2500; echo; }
ask() { # name url model key
  local body; body=$(python3 -c "
import json,sys
print(json.dumps({'model': sys.argv[1], 'stream': True, 'max_tokens': 200, 'messages': [{'role': 'system', 'content': sys.argv[2]}, {'role': 'user', 'content': 'hola capri, que haces? ' + sys.argv[3]}]}))" "$3" "$sys" "$RANDOM")
  local start; start=$(date +%s.%N)
  curl -sN --max-time 60 -w '\nHTTP %{http_code}\n' -H 'content-type: application/json' ${4:+-H "authorization: Bearer $4"} -d "$body" "$2" \
  | python3 -c "
import sys,time,json
t0=float(sys.argv[1]); first=None; words=None; text=''; head=''; code=''
for line in sys.stdin:
    if first is None: first=time.time()-t0
    if line.startswith('HTTP '): code=line.strip(); continue
    if len(head)<200: head+=line.strip()[:200]
    try: d=json.loads(line[5:]).get('choices',[{}])[0].get('delta',{})
    except Exception: continue
    if d.get('content'):
        if words is None: words=time.time()-t0
        text+=d['content']
r=lambda x: None if x is None else round(x,1)
print(sys.argv[2], code, 'first byte', r(first), 'first word', r(words), 'total', round(time.time()-t0,1), '|', (text or head)[:140].replace('\n',' '))
" "$start" "$1 $3"
}
list pollinations https://text.pollinations.ai/models
list llm7 https://api.llm7.io/v1/models unused
list blockrun https://blockrun.ai/api/v1/models
for round in 1 2 3; do
  echo "== round $round"
  ask pollinations https://text.pollinations.ai/openai/chat/completions openai-fast
  ask pollinations-gen https://gen.pollinations.ai/v1/chat/completions openai-fast
  ask llm7 https://api.llm7.io/v1/chat/completions gpt-oss:20b unused
  ask llm7 https://api.llm7.io/v1/chat/completions mistral-nemo-instruct-2407 unused
  ask llm7 https://api.llm7.io/v1/chat/completions codestral-latest unused
  ask llm7 https://api.llm7.io/v1/chat/completions default unused
  ask blockrun https://blockrun.ai/api/v1/chat/completions nvidia/nemotron-3.5-lightning
  ask blockrun https://blockrun.ai/api/v1/chat/completions nvidia/minimax-m3.1-flash
done
echo "== burst llm7 x6"
for i in 1 2 3 4 5 6; do ask llm7 https://api.llm7.io/v1/chat/completions gpt-oss:20b unused; done
