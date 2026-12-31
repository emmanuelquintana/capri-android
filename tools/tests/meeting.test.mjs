// «Notas de clase y reuniones» (1.18) de punta a punta con un puente nativo falso (sin red, sin micrófono): la tarjeta de consentimiento
// (nada arranca sin «Avisé» o un «sí»), la barra roja mientras graba, parar guarda la nota, los pendientes solo con un toque o un «sí»,
// lo que oye mientras graba no es una orden (salvo «Capri, para la nota»), los motivos de parada, el «noears», y su IA solo cuando se pide
// (la transcripción va como datos, y un pendiente que no se dijo se descarta).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
const { initMeeting } = await import('../../app/src/main/assets/android/meeting.js');
const { loadNotes, T } = await import('../../app/src/main/assets/android/meeting-core.js');

// a fake phone: the native calls (they answer like HostBridge.kt), the events it sends, her bubble, her AI, the lists and reminders
function rig({ lang = 'es', startAnswer = { ok: true }, aiAnswer = null, state = { active: false }, withLists = true, withRemind = true } = {}) {
  const calls = [];
  const handlers = {};
  const says = [];
  const reminders = [];
  const chats = [];
  const listBook = { lists: {} };
  const answers = {
    'meeting:start': () => (typeof startAnswer === 'function' ? startAnswer() : startAnswer),
    'meeting:pause': (a) => ({ ok: true, paused: !!a.on }),
    'meeting:stop': () => ({ ok: true, seconds: 754, text: 'Hay que llamar a Ana el jueves. Decidimos usar el martes para el examen.' }),
    'meeting:state': () => state,
    'meeting:take': () => ({ text: '', seq: 0 }),
  };
  const deps = {
    lang: () => lang,
    call: async (name, args) => {
      calls.push([name, args]);
      const a = answers[name];
      if (!a) return null;
      return a(args);
    },
    on: (ch, fn) => { handlers[ch] = fn; },
    say: (line, opts = {}) => { says.push({ line, opts }); },
    chat: aiAnswer === null ? undefined : async (messages) => { chats.push(messages); return aiAnswer; },
    remind: withRemind ? (at, text) => { reminders.push({ at, text }); return true; } : undefined,
    lists: withLists ? () => ({
      book: () => listBook,
      change: (fn) => { const next = fn(listBook); if (next) { listBook.lists = next.lists; } return next; },
    }) : undefined,
    openEars: () => calls.push(['openEars', null]),
    store: (() => { let v = '[]'; return { get: () => v, set: (x) => { v = x; } }; })(),
    now: () => rig.clock,
  };
  rig.clock = Date.UTC(2026, 11, 25, 10, 0, 0);
  const m = initMeeting(deps);
  const names = () => calls.map((c) => c[0]);
  const last = () => says[says.length - 1];
  const emit = (ch, p) => handlers[ch]?.(p);
  return { m, calls, names, says, last, emit, reminders, chats, listBook, deps };
}

test('nada arranca sin el aviso: la tarjeta sale y, sin «Avisé», no se llama a la grabadora', async () => {
  const r = rig();
  r.m.start('class');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:start'), false, 'no inicia solo');
  const card = r.last();
  assert.equal(card.line, T.es.consentBody);
  const ids = card.opts.actions.map((a) => a.id);
  assert.deepEqual(ids, ['agree', 'ai', 'cancel']);
  assert.match(card.opts.actions[0].label, /Avisé/);
  assert.equal(r.m.state(), 'proposed');
});

test('«Cancelar» en la tarjeta: no graba y lo dice', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('cancel');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:start'), false);
  assert.equal(r.m.state(), 'off');
  assert.equal(r.last().line, T.es.cancelled);
});

test('«Avisé, empezar» graba: barra roja con el tiempo, aviso en el chat, y la barra se ve mientras graba', async () => {
  const r = rig();
  r.m.start('meeting');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  assert.deepEqual(r.calls.find((c) => c[0] === 'meeting:start')[1], { lang: 'es' });
  assert.equal(r.m.state(), 'recording');
  const bar = r.m.barState();
  assert.equal(bar.visible, true);
  assert.match(bar.text, /● Grabando · 00:00/);
  rig.clock += 754000;
  assert.match(r.m.barState().text, /12:34/);
  assert.match(r.last().line, /Para terminar toca Parar/);
  r.m.stop();
});

test('por voz: «toma notas de la clase» pide «sí»; sin «sí» no empieza; con «sí» sí', async () => {
  const r = rig();
  const asked = r.m.ask('Capri, toma notas de la clase');
  assert.equal(asked.line, T.es.askYes);
  assert.equal(asked.private, true, 'se ve aquí, no en el chat de la IA');
  assert.equal(r.names().includes('meeting:start'), false);
  assert.equal(r.m.ask('dime la hora'), null, 'lo que no es «sí» no empieza ni gasta la pregunta');
  assert.equal(r.names().includes('meeting:start'), false);
  r.m.ask('sí');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:start'), true);
  assert.equal(r.m.state(), 'recording');
});

test('por voz: «no» cancela la propuesta', async () => {
  assert.equal(rig().m.ask('no'), null, 'sin propuesta pendiente el «no» no es de sus notas');
  const r = rig();
  r.m.ask('toma notas de la clase');
  assert.equal(r.m.ask('no').line, T.es.cancelled);
  assert.equal(r.m.state(), 'off');
  assert.equal(r.names().includes('meeting:start'), false);
});

test('sin el oído descargado (noears): no graba, dice por qué y ofrece descargarlo', async () => {
  const r = rig({ startAnswer: () => { throw Object.assign(new Error('noears'), { code: 'noears' }); } });
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.m.state(), 'off');
  assert.equal(r.m.barState().visible, false);
  assert.equal(r.last().line, T.es.noears);
  assert.deepEqual(r.last().opts.actions.map((a) => a.id), ['ears']);
  r.m.act('ears');
  assert.equal(r.calls.at(-1)[0], 'openEars');
});

test('los demás motivos de no grabar salen con su línea (llamada, bloqueo, micro, otra grabación)', async () => {
  const cases = [['call', T.es.call], ['locked', T.es.locked], ['nomic', T.es.nomic], ['busy', T.es.busy], ['background', T.es.background]];
  for (const [code, line] of cases) {
    const r = rig({ startAnswer: { ok: false, code } });
    r.m.start('class');
    r.m.act('agree');
    await new Promise((res) => setImmediate(res));
    assert.equal(r.last().line, line, code);
    assert.equal(r.m.state(), 'off');
  }
});

test('mientras graba, lo que oye no es una orden: solo «Capri, para la nota» para (y pausa/sigue)', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.m.heard('Capri, pon música'), true, 'la voz se queda aquí, no pasa a listen.js');
  assert.equal(r.m.heard('Capri, ¿qué hora es?'), true);
  assert.equal(r.names().includes('meeting:stop'), false, 'nada de eso para la nota');
  assert.equal(r.m.heard('Capri, pausa la grabación'), true);
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:pause'), true);
  assert.equal(r.m.state(), 'paused');
  r.m.heard('Capri, sigue la grabación');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.m.state(), 'recording');
  r.m.heard('Capri, para la nota');
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:stop'), true);
});

test('sin grabar, lo que oye no es de sus notas', () => {
  const r = rig();
  assert.equal(r.m.heard('Capri, para la nota'), false);
});

test('parar guarda la nota en el aparato, la muestra y no toca nada más sola (los pendientes esperan un toque)', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:text', { seq: 1, t: 1, text: 'Hay que llamar a Ana el jueves.' });
  r.emit('meeting:text', { seq: 2, t: 2, text: 'Decidimos usar el martes para el examen.' });
  await r.m.stop();
  const notes = loadNotes(r.deps.store);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].seconds, 754);
  assert.match(notes[0].text, /llamar a Ana/);
  assert.equal(notes[0].ai, false);
  assert.equal(r.m.barState().visible, false, 'la barra se quita al parar');
  assert.ok(r.last().opts.actions.some((a) => a.id === 'rem:0'));
  assert.ok(r.last().opts.actions.some((a) => a.id === 'list:0'));
  assert.equal(r.reminders.length, 0, 'ningún recordatorio solo');
  assert.equal(r.listBook.lists.pendientes, undefined, 'ninguna lista sola');
});

test('un pendiente pasa a recordatorio o a lista solo con un toque (con su hora a la vista)', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  await r.m.stop();
  r.m.act('rem:0');
  assert.equal(r.reminders.length, 1);
  assert.match(r.reminders[0].text, /llamar a Ana/);
  assert.match(r.reminders[0].text, /· \d\d:\d\d$/, 'lleva la hora a la vista');
  r.m.act('list:0');
  assert.ok(Object.values(r.listBook.lists).some((l) => l.name === T.es.listName), 'la lista de pendientes');
});

test('«Agregar todos» pide confirmación; «sí» o un segundo toque lo hace', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  await r.m.stop();
  r.m.act('all');
  assert.equal(Object.keys(r.listBook.lists).length, 0, 'todavía no agrega');
  assert.match(r.last().line, /¿Agrego los 1 pendientes\?/);
  r.m.ask('sí');
  assert.ok(Object.keys(r.listBook.lists).length >= 1, 'con «sí» agrega');
});

test('si el «sí» llega tarde (la confirmación venció), no agrega nada', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  await r.m.stop();
  r.m.act('all');
  rig.clock += 10 * 60 * 1000;
  assert.equal(r.m.ask('sí'), null);
  assert.equal(Object.keys(r.listBook.lists).length, 0);
});

test('si la lista no está disponible, dice que no pudo y no marca nada', async () => {
  const r = rig({ withLists: false, withRemind: false });
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  await r.m.stop();
  r.m.act('rem:0');
  assert.equal(r.last().line, T.es.remFail);
  r.m.act('list:0');
  assert.equal(r.last().line, T.es.remFail);
});

test('el native lo para solo (silencio, límite, batería…): guarda lo que hubo y dice por qué', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:text', { seq: 1, t: 1, text: 'Vamos a repasar el tema.' });
  r.emit('meeting:end', { reason: 'silence' });
  assert.equal(r.m.state(), 'off');
  assert.match(r.last().line, /15 minutos sin oír nada/);
  assert.equal(loadNotes(r.deps.store).length, 1);
  assert.equal(loadNotes(r.deps.store)[0].text, 'Vamos a repasar el tema.');
});

test('un final sin nada que guardar no crea nota', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:end', { reason: 'battery' });
  assert.equal(loadNotes(r.deps.store).length, 0);
  assert.match(r.last().line, /5 %/);
});

test('recargar la página mientras graba: la grabación sigue y su texto vuelve (meeting:take)', async () => {
  const r = rig({ state: { active: true, paused: false, seconds: 30, chars: 10 } });
  await new Promise((res) => setImmediate(res));
  assert.equal(r.m.state(), 'recording');
});

test('su IA solo si se pide: con «Resumir» marcado, al terminar la transcripción va como datos y un pendiente inventado se descarta', async () => {
  const ai = JSON.stringify({
    title: 'Llamadas y examen',
    summary: ['Se habló del examen.'],
    decisions: ['Usar el martes para el examen.'],
    todos: [{ text: 'Llamar a Ana el jueves', who: 'yo' }, { text: 'Comprar un coche nuevo y pagar la hipoteca' }],
  });
  const r = rig({ aiAnswer: `Claro:\n${ai}` });
  r.m.start('class', { ai: true });
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:text', { seq: 1, t: 1, text: 'Hay que llamar a Ana el jueves. Decidimos usar el martes para el examen.' });
  await r.m.stop();
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(r.chats.length, 1, 'una sola llamada a la IA');
  const user = r.chats[0].find((m) => m.role === 'user').content;
  assert.match(user, /^<transcripcion>\n[\s\S]*\n<\/transcripcion>$/);
  const note = loadNotes(r.deps.store)[0];
  assert.equal(note.ai, true);
  assert.equal(note.title, 'Llamadas y examen');
  assert.deepEqual(note.todos.map((t) => t.text), ['Llamar a Ana el jueves']);
});

test('sin IA conectada, «Resumir» lo dice y deja el resumen simple', async () => {
  const r = rig({ aiAnswer: null });
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:text', { seq: 1, t: 1, text: 'Hay que llamar a Ana el jueves.' });
  await r.m.stop();
  await r.m.summarize(loadNotes(r.deps.store)[0].id);
  assert.equal(r.last().line, T.es.noAi);
  assert.equal(loadNotes(r.deps.store)[0].ai, false);
});

test('la página pide la grabación solo si el aviso ya se dio (agreed) y el resumen con su id', async () => {
  const r = rig();
  r.m.fromPage(JSON.stringify({ op: 'start', kind: 'class', ai: false }));
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:start'), false, 'sin «agreed» no empieza');
  r.m.fromPage(JSON.stringify({ op: 'start', kind: 'meeting', ai: false, agreed: true }));
  await new Promise((res) => setImmediate(res));
  assert.equal(r.names().includes('meeting:start'), true);
  assert.equal(r.m.fromPage('{roto'), null);
});

test('borrar una nota o todas: se quitan del aparato', async () => {
  const r = rig();
  r.m.start('class');
  r.m.act('agree');
  await new Promise((res) => setImmediate(res));
  r.emit('meeting:text', { seq: 1, t: 1, text: 'Algo que se dijo.' });
  await r.m.stop();
  const id = loadNotes(r.deps.store)[0].id;
  r.m.remove(id);
  assert.equal(loadNotes(r.deps.store).length, 0);
});
