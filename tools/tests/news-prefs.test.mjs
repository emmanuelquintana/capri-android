// (1.16.0) Ajustes › Noticias: news.js follows your topics, interests and sources (news-catalog.js).
// news.js is copied next to a fetch.js stub that records the feeds asked for and answers a small RSS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const assets = join(dirname(fileURLToPath(import.meta.url)), '../../app/src/main/assets/android');
const dir = mkdtempSync(join(tmpdir(), 'news-'));
for (const f of ['news.js', 'news-core.js', 'news-catalog.js']) copyFileSync(join(assets, f), join(dir, f));
writeFileSync(join(dir, 'fetch.js'), `export const urls = [];
export async function nativeFetch(u) { urls.push(decodeURIComponent(u)); const n = urls.length;
  return { ok: true, text: async () => '<rss><item><title>Story ' + n + 'a - Some Site</title></item><item><title>Story ' + n + 'b - Some Site</title></item><item><title>Same one - Other Site</title></item></rss>' }; }`);
globalThis.DOMParser = class { parseFromString(t) { return { querySelectorAll: () => [...t.matchAll(/<title>(.*?)<\/title>/g)].map((m) => ({ textContent: m[1] })) }; } };
const { urls } = await import(pathToFileURL(join(dir, 'fetch.js')).href);
const news = await import(pathToFileURL(join(dir, 'news.js')).href);

test('the catalog is strict JSON between its markers (Kotlin and Swift read it so)', () => {
  const s = readFileSync(join(assets, 'news-catalog.js'), 'utf8');
  const j = JSON.parse(s.slice(s.indexOf('/*JSON*/') + 8, s.indexOf('/*END*/')));
  const langs = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
  for (const t of j.topics) for (const l of langs) assert.ok(t.label[l], `${t.id} ${l}`);
  for (const s2 of j.sources) assert.ok(j.groups[s2.group], s2.site);
  assert.equal(new Set(j.sources.map((x) => x.site)).size, j.sources.length);
});

test('settings are cleaned', () => {
  assert.deepEqual(news.cleanNewsPrefs({ topics: ['geek', 'nope', 'geek'], interests: ['  Avengers  "Doomsday" ', 'x', 'avengers doomsday'], sources: ['https://www.IGN.com/', 'not a site'] }),
    { topics: ['geek'], interests: ['Avengers Doomsday'], sources: ['ign.com'] });
  assert.deepEqual(news.cleanNewsPrefs(null), { topics: [], interests: [], sources: [] });
});

test('nothing chosen: the day\'s top stories, as before', async () => {
  news.useNewsPrefs(() => undefined);
  urls.length = 0;
  const r = await news.newsLine('es', 'qué noticias hay');
  assert.ok(r.ok);
  assert.match(r.line, /^Lo más sonado de hoy:/);
  assert.deepEqual(urls, ['https://news.google.com/rss?hl=es-419&gl=MX&ceid=MX:es-419']);
});

test('topics, interests and sources become searches, dealt in turns', async () => {
  news.useNewsPrefs(() => ({ topics: ['geek', 'anime'], interests: ['Avengers Doomsday'], sources: ['ign.com', 'xataka.com'] }));
  urls.length = 0;
  const r = await news.newsLine('es', 'qué noticias hay');
  assert.match(r.line, /^Lo que te interesa hoy:\n• Story 1a\.\n• Story 2a\.\n• Story 3a\./);
  assert.equal(urls.length, 3);
  assert.ok(urls[0].includes('(Marvel OR DC OR superhéroes OR cómics) (site:ign.com OR site:xataka.com) when:2d'));
  assert.ok(urls[2].includes('"Avengers Doomsday" (site:ign.com OR site:xataka.com)'));
});

test('sections when every source is fine', async () => {
  news.useNewsPrefs(() => ({ topics: ['tech'] }));
  urls.length = 0;
  await news.newsLine('en', 'news');
  assert.deepEqual(urls, ['https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en']);
});

test('«noticias de anime» asks for that topic; «noticias de One Piece» for those words; «de hoy» is not a topic', async () => {
  news.useNewsPrefs(() => ({}));
  urls.length = 0;
  assert.match((await news.newsLine('es', 'Capri noticias de anime')).line, /^Noticias de Anime y manga:/);
  assert.ok(urls[0].includes('q=anime OR manga when:2d'));
  urls.length = 0;
  assert.match((await news.newsLine('es', 'noticias sobre One Piece?')).line, /^Noticias de One Piece:/);
  assert.ok(urls[0].includes('q="One Piece" when:2d'));
  assert.match((await news.newsLine('es', 'noticias de hoy')).line, /^Lo más sonado de hoy:/);
});
