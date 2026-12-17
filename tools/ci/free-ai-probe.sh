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
echo "== pollinations aliases"
for m in openai openai-fast gpt-oss gpt-oss-20b ""; do ask pollinations "https://text.pollinations.ai/openai/chat/completions" "$m"; done
curl -s --max-time 60 -w '\nHTTP %{http_code}\n' "https://text.pollinations.ai/hola%20capri%20que%20haces" | head -c 300; echo
echo "== blockrun free models, one each"
for m in nvidia/nemotron-3.5-lightning nvidia/nemotron-3.5-bolt nvidia/minimax-m3.1-flash nvidia/nemotron-3-super-120b poolside/laguna-xs-2.1 stepfun/step-5-preview thinkingmachines/inkling-2-small nvidia/nemotron-3-nano-omni-30b-a3b-reasoning; do
  ask blockrun https://blockrun.ai/api/v1/chat/completions $m; done
echo "== blockrun burst x12 back to back"
for i in $(seq 12); do ask blockrun https://blockrun.ai/api/v1/chat/completions nvidia/nemotron-3.5-lightning; done
echo "== blockrun 6 at once"
for i in $(seq 6); do ask blockrun https://blockrun.ai/api/v1/chat/completions nvidia/minimax-m3.1-flash & done; wait
echo "== blockrun response model field"
curl -s --max-time 60 -H 'content-type: application/json' -d '{"model":"nvidia/nemotron-3.5-lightning","messages":[{"role":"user","content":"di hola"}]}' https://blockrun.ai/api/v1/chat/completions | head -c 600; echo
echo "== blockrun vision (red square)"
img=$(python3 -c "
import zlib,struct,base64
w=h=64
raw=b''.join(b'\x00'+b'\xdd\x11\x11'*w for _ in range(h))
def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')
print(base64.b64encode(png).decode())")
for m in nvidia/nemotron-3-nano-omni-30b-a3b-reasoning nvidia/minimax-m3.1-flash; do
python3 -c "
import json,sys
print(json.dumps({'model':sys.argv[1],'messages':[{'role':'user','content':[{'type':'text','text':'What color is this image? One word.'},{'type':'image_url','image_url':{'url':'data:image/png;base64,'+sys.argv[2]}}]}]}))" $m "$img" > /tmp/v.json
curl -s --max-time 90 -w '\nHTTP %{http_code}\n' -H 'content-type: application/json' -d @/tmp/v.json https://blockrun.ai/api/v1/chat/completions | head -c 700; echo
done
echo "== llm7 models free tier"
curl -s --max-time 20 -H "authorization: Bearer unused" https://api.llm7.io/v1/models | python3 -c "import json,sys; d=json.load(sys.stdin)['data']; print([ (m['id'],m.get('tier')) for m in d if m.get('tier')!='pro' or not m.get('usage_based_only')])"
