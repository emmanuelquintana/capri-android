// Lists the models of keyless OpenAI-style hosts and asks each candidate one short question, timing the first word.
const hosts = [
  ['blockrun', 'https://blockrun.ai/api/v1', null],
  ['llm7', 'https://api.llm7.io/v1', 'unused'],
  ['airforce', 'https://api.airforce/v1', null],
  ['chat', 'https://ch.at/v1', null],
];
for (const [name, url, key] of hosts) {
  const h = { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) };
  let ids = [];
  try {
    const r = await fetch(`${url}/models`, { headers: h, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    ids = (j.data || j.models || []).map((m) => m.id || m.name);
    console.log(`## ${name} /models ${r.status}: ${ids.length} -> ${ids.slice(0, 80).join(', ')}`);
  } catch (e) { console.log(`## ${name} /models FAILED ${e.message}`); }
  const pick = name === 'chat' ? [''] : ids.filter((id) => /flash|nano|mini|small|lite|bolt|lightning|20b|gemma|llama|qwen|mistral|gpt|nemotron|deepseek/i.test(id)).slice(0, 30);
  for (const id of pick) {
    const t0 = Date.now(); let first = null;
    try {
      const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: h, body: JSON.stringify({ model: id || 'gpt-4o', messages: [{ role: 'user', content: 'Di hola en una palabra.' }], stream: true, max_tokens: 60 }), signal: AbortSignal.timeout(20000) });
      if (!r.ok) { console.log(`${name} ${id}: ${r.status} ${(await r.text()).slice(0, 90).replace(/\s+/g, ' ')}`); continue; }
      let out = '';
      for await (const c of r.body) { first ??= Date.now() - t0; out += Buffer.from(c).toString(); if (out.includes('[DONE]')) break; }
      console.log(`${name} ${id}: OK first ${first} ms total ${Date.now() - t0} | ${[...out.matchAll(/"content":"([^"]*)"/g)].map((m) => m[1]).join('').slice(0, 40)}`);
    } catch (e) { console.log(`${name} ${id}: FAIL ${e.message.slice(0, 80)}`); }
  }
}
