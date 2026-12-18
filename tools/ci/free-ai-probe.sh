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
sleep 65
echo "== blockrun raw (non-stream) per model: model field + raw content start"
for m in nvidia/nemotron-3.5-lightning nvidia/nemotron-3.5-bolt nvidia/minimax-m3.1-flash nvidia/nemotron-3-super-120b poolside/laguna-xs-2.1 stepfun/step-5-preview thinkingmachines/inkling-2-small nvidia/nemotron-3-nano-omni-30b-a3b-reasoning nvidia/nemotron-3-ultra-550b; do
  curl -s --max-time 60 -H 'content-type: application/json' -d "{\"model\":\"$m\",\"max_tokens\":300,\"messages\":[{\"role\":\"system\",\"content\":\"Eres Capri. Responde breve en español.\"},{\"role\":\"user\",\"content\":\"¿Cuánto es 17*23? y dime un dato curioso de Marte\"}]}" https://blockrun.ai/api/v1/chat/completions | python3 -c "
import json,sys
raw=sys.stdin.read()
try:
  d=json.loads(raw); c=d['choices'][0]['message']; print('$m ->', d.get('model'), '| reasoning:', bool(c.get('reasoning_content') or c.get('reasoning')), '|', repr((c.get('content') or '')[:260]))
except Exception: print('$m RAW', raw[:300])"
  sleep 7
done
sleep 30
echo "== blockrun vision (red square)"
img=$(python3 -c "
import zlib,struct,base64
w=h=64
raw=b''.join(b'\x00'+b'\xdd\x11\x11'*w for _ in range(h))
def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')
print(base64.b64encode(png).decode())")
for m in nvidia/nemotron-3-nano-omni-30b-a3b-reasoning nvidia/minimax-m3.1-flash stepfun/step-5-preview thinkingmachines/inkling-2-small; do
python3 -c "
import json,sys
print(json.dumps({'model':sys.argv[1],'max_tokens':300,'messages':[{'role':'user','content':[{'type':'text','text':'What color is this image? One word.'},{'type':'image_url','image_url':{'url':'data:image/png;base64,'+sys.argv[2]}}]}]}))" $m "$img" > /tmp/v.json
echo "-- $m"; curl -s --max-time 90 -w '\nHTTP %{http_code}\n' -H 'content-type: application/json' -d @/tmp/v.json https://blockrun.ai/api/v1/chat/completions | head -c 500; echo
sleep 7
done
echo "== llm7 models (non-pro)"
curl -s --max-time 20 -H "authorization: Bearer unused" https://api.llm7.io/v1/models > /tmp/l.json; python3 -c "
import json
d=json.load(open('/tmp/l.json'))['data']
for m in d:
  if m.get('model_type')=='chat': print(m['id'], m.get('tier'), m.get('usage_based_only'), m.get('capabilities',{}).get('vision'))" || head -c 300 /tmp/l.json
