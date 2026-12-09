// stdin: one JSON per line {lang, text}; stdout: the same with {route}. Used by tools/ci/asr_bench.py
import { createInterface } from 'node:readline';
import { route } from './route.mjs';
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  console.log(JSON.stringify({ ...o, route: route(o.text, o.lang) }));
}
