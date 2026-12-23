// Regresiones de las guías de configuración con voz (assets/android/guides.json): 9 idiomas completos, ids únicos,
// destinos conocidos por Tour.kt, frases habladas cortas y el mismo archivo en la versión de PC.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ANDROID = join(here, '../../app/src/main/assets/android/guides.json');
const PC = join(here, '../../../pc/web/app/guides.json'); // solo existe en el monorepo local; en CI se omite

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const GROUPS = ['personal', 'voice', 'perms', 'ai', 'persona', 'her', 'screen', 'modes', 'news', 'phone', 'home', 'report', 'player'];
const TABS = ['chat', 'news', 'games', 'funcs', 'style', 'music', 'settings'];
const VOICE = ['get', 'test', 'engines', 'answers'];
const GUIDE_IDS = ['primeros', 'ia', 'voz', 'oidos', 'permisos', 'musica', 'cuenta', 'pantalla'];
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u200D]/u;

const data = JSON.parse(readFileSync(ANDROID, 'utf8'));

function validTarget(t) {
  const [kind, name = ''] = String(t).split(':');
  if (kind === 'settings') return GROUPS.includes(name);
  if (kind === 'voice') return VOICE.includes(name);
  if (kind === 'tab') return TABS.includes(name);
  return false;
}

function checkText(label, obj, max) {
  assert.ok(obj && typeof obj === 'object', `${label}: falta el objeto de textos`);
  for (const lang of LANGS) {
    const s = obj[lang];
    assert.equal(typeof s, 'string', `${label}: falta ${lang}`);
    assert.ok(s.trim().length > 0, `${label} ${lang}: vacío`);
    if (max) assert.ok(s.length <= max, `${label} ${lang}: ${s.length} caracteres (máx ${max})`);
    assert.equal(EMOJI.test(s), false, `${label} ${lang}: lleva emoji`);
  }
}

test('guides: ocho guías en el orden de la especificación, ids únicos', () => {
  assert.equal(data.version, 1);
  assert.deepEqual(data.guides.map((g) => g.id), GUIDE_IDS);
  assert.equal(new Set(data.guides.map((g) => g.id)).size, data.guides.length);
});

test('guides: título y «cómo» en los 9 idiomas, tiempo y color', () => {
  for (const g of data.guides) {
    checkText(`${g.id} title`, g.title);
    checkText(`${g.id} how`, g.how);
    assert.ok(Number.isInteger(g.time) && g.time > 0, `${g.id}: time`);
    assert.ok(['CYAN', 'MANE', 'YELLOW', 'GREEN', 'RED'].includes(g.color), `${g.id}: color ${g.color}`);
    assert.equal(typeof g.icon, 'string', `${g.id}: icon`);
  }
});

test('guides: cada paso tiene destino real, textos completos y frase corta', () => {
  const sayIds = new Set();
  for (const g of data.guides) {
    assert.ok(g.steps.length > 0, `${g.id}: sin pasos`);
    g.steps.forEach((s, i) => {
      const label = `${g.id} paso ${i + 1}`;
      assert.ok(validTarget(s.target), `${label}: target desconocido «${s.target}»`);
      if (s.go !== undefined) assert.ok(GROUPS.includes(s.go), `${label}: go desconocido «${s.go}»`);
      if (s.pc !== undefined && s.pc !== 'skip') {
        assert.match(s.pc, /^(tab|settings):[A-Za-z]+$/, `${label}: pc «${s.pc}»`);
      }
      checkText(`${label} title`, s.title);
      checkText(`${label} text`, s.text, 220);
      assert.ok(s.say && typeof s.say === 'object', `${label}: falta say`);
      for (const lang of ['es', 'en']) {
        const say = s.say[lang];
        assert.ok(say && say.trim().length > 0, `${label} say ${lang}: vacío`);
        assert.ok(say.length <= 90, `${label} say ${lang}: ${say.length} caracteres (máx 90)`);
        assert.equal(EMOJI.test(say), false, `${label} say ${lang}: lleva emoji`);
        assert.equal(say.includes('  '), false, `${label} say ${lang}: espacios dobles`);
      }
      const sid = `${g.id}.s${i + 1}`;
      assert.equal(sayIds.has(sid), false, `${label}: id de frase repetido`);
      sayIds.add(sid);
    });
  }
});

test('guides: permisos solo para Android y la voz arranca con los pasos de tour-voz', () => {
  const perms = data.guides.find((g) => g.id === 'permisos');
  assert.deepEqual(perms.platforms, ['android']);
  const tourVoz = JSON.parse(readFileSync(join(here, '../../app/src/main/assets/android/tour-voz.json'), 'utf8'));
  const voz = data.guides.find((g) => g.id === 'voz');
  assert.deepEqual(voz.steps.slice(0, tourVoz.steps.length).map((s) => s.target), tourVoz.steps.map((s) => s.target));
});

test('guides: la versión de PC es el mismo archivo', (t) => {
  if (!existsSync(PC)) return t.skip('sin copia de PC en este checkout');
  assert.equal(readFileSync(PC, 'utf8'), readFileSync(ANDROID, 'utf8'));
});
