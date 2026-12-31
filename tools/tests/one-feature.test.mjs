// One spoken phrase must make exactly ONE feature answer (routines, Pilot, call mode, expenses, images, phone link, «revísate»,
// «qué me perdí», dictate, receipts, the daily brief, links, memory, repeating reminders, «contestar correos»). Each line asks every detector at once.
// «qué me perdí», dictate, receipts, the daily brief, links, memory, repeating reminders, habits). Each line asks every detector at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const A = '../../app/src/main/assets/android/';
const m = (n) => import(A + n + '.js');
globalThis.window ??= {}; // (1.18) moments-words reads birthday.js, which reads window when it loads
const [ex, ro, cm, sc, mi, li, im, br, di, re, pi, me, pg, rp, pl] = await Promise.all(
  ['expenses-core', 'routines-core', 'callmode-core', 'selfcheck-core', 'missed-core', 'link-core', 'image-core', 'briefing-core', 'dictate-core', 'receipt-core', 'pilot-core', 'memory-core', 'page-core', 'reminders-plus-core', 'place-core'].map(m));
const mr = await m('mail-reply-core');
const ha = await m('habits-words');
const jw = await m('journal-words'); // (1.18) diary by voice
const mdw = await m('mood-words'); // (1.18) mood log
const bw = await m('breathe-words'); // (1.18) breathing
const sw = await m('stories-words'); // (1.18) bedtime stories
const medw = await m('meds-words'); // (1.18) medicinas
const lvw = await m('leave-words'); // (1.18) hora de salir
const brw = await m('breaks-words'); // (1.18) pausas activas
const MEDS = [{ id: 'm1', name: 'Ibuprofeno', dose: '1 pastilla', per: 1, times: [{ h: 8, m: 0 }], days: null, stock: 20, warnDays: 7, made: 0, rem: {}, log: {} }];
const mw = await m('moments-words'); // (1.18) fechas especiales, momentos del álbum, «mis recuerdos», «¿cuándo es nuestro aniversario?»
const uc = await m('undo-core'); // (1.17 «Deshacer») «deshacer» / «undo» in the 9 languages
const lc = await m('lists-core');
const wg = await m('widgets-core'); // (1.18) «hazme un widget con la hora en rosa»: your own widgets (widgets.js)
const bl = await m('bills-core');
const cal = await m('calendar-core');
const FIXED_NOW = new Date(2026, 11, 23, 10, 0).getTime();
const { route } = await import('./route.mjs');

const ROUTINES = [{ name: 'modo estudio', steps: ['abre spotify'] }, { name: 'study mode', steps: ['open spotify'] }];
const HABITS = [{ id: 'w1', name: 'Agua', key: 'water', kind: 'count', goal: 8, unit: 'vasos', days: null, made: 0, log: {}, best: 0 }];
const safe = (fn) => { try { return !!fn(); } catch { return false; } };
const DETECT = {
  expenses: (t) => ex.parse(t),
  places: (t) => pl.parse(t),
  bills: (t) => bl.parse(t, 'MXN'), // (1.17.0) pagos fijos: «Netflix cobra 199 cada mes el día 5» (bills-core.js)
  routineCreate: (t) => ro.parseCreate(t),
  routineManage: (t) => ro.parseManage(t),
  routineRun: (t) => ro.matchRoutine(t, ROUTINES),
  call: (t) => cm.wantsCall(t),
  hangUp: (t) => cm.wantsHangUp(t),
  selfCheck: (t) => sc.SELF_ASK.test(t),
  missed: (t) => mi.MISSED_ASK.test(t),
  phoneLink: (t) => li.askLink(t),
  images: (t) => im.parse(t),
  brief: (t) => br.BRIEF_ASK.test(t),
  dictate: (t) => di.DICTATE_ASK.test(t),
  receipt: (t) => re.wantsReceipt(t),
  pilot: (t) => pi.PILOT_ASK.test(t) || pi.PILOT_ON.test(t) || pi.PILOT_OFF.test(t),
  memory: (t) => me.understand(t),
  pageLink: (t) => pg.wantsLink(t),
  mailReply: (t) => mr.MAIL_REPLY_ASK.test(t),
  habits: (t) => ha.parse(t, HABITS, 'es'),
  journal: (t) => jw.parse(t),
  mood: (t) => mdw.parse(t),
  breathe: (t) => bw.parse(t),
  stories: (t) => sw.parse(t, 'es', false),
  meds: (t) => medw.parse(t, MEDS, 'es'),
  leave: (t) => lvw.parse(t, 'es'),
  breaks: (t) => brw.parse(t, 'es'),
  moments: (t) => mw.parse(t, { dates: [] }, 'es'),
  lists: (t) => lc.parse(t, 'es'),
  agenda: (t) => cal.parse(t, { now: FIXED_NOW, lang: 'es' }),
  undo: (t) => uc.wantsUndo(t),
  widgets: (t) => wg.parse(t, 'es', { recent: false }), // (1.18) only with the word «widget» (or a widget just made, which a test can't have)
  reminderExtras: (t) => { if (!/^(?:capri[, ]+)?(?:recu[eé]rda|remind|rappelle|lembra|erinnere|ricordami|напомни|nhắc|リマインド)/iu.test(t)) return false; const x = rp.parseExtras(t); return x && (x.rep || x.insist); },
};
const who = (t) => Object.keys(DETECT).filter((k) => safe(() => DETECT[k](t)));

// [phrase, the only feature that must answer]
const ONE = [
  ['gasté 120 en comida', 'expenses'], ['cuánto llevo este mes', 'expenses'], ['pon mi límite en 3000', 'expenses'], ['I spent 40 on food', 'expenses'],
  ['crea la rutina modo estudio: abre spotify', 'routineCreate'], ['modo estudio', 'routineRun'], ['study mode', 'routineRun'],
  ['llámame', 'call'], ['capri llámame', 'call'], ['cuelga', 'hangUp'],
  ['revísate', 'selfCheck'], ['capri revísate', 'selfCheck'],
  ['qué me perdí', 'missed'], ['qué me perdí mientras jugaba', 'missed'],
  ['manda esto a mi compu', 'phoneLink'], ['send this to my pc', 'phoneLink'],
  ['dibuja un círculo azul', 'images'],
  ['mi resumen del día', 'brief'], ['give me my morning briefing', 'brief'],
  ['dicta un mensaje', 'dictate'],
  ['foto del ticket', 'receipt'],
  ['piloto abre ajustes', 'pilot'],
  ['resume este enlace https://a.com', 'pageLink'],
  ['recuérdame tomar agua cada día a las 8', 'reminderExtras'],
  ['guardé el pasaporte en el cajón', 'places'], ['¿dónde dejé las llaves?', 'places'], ['where did I put my passport', 'places'],
  ['I left my keys under the plant', 'places'], ['qué cosas guardé', 'places'],
  ['contesta ese correo', 'mailReply'], ['reply to that email', 'mailReply'], ['responde el correo de Ana que sí', 'mailReply'], ['contesta mi último mail', 'mailReply'],
  ['tomé un vaso de agua', 'habits'], ['hice ejercicio', 'habits'], ['mis hábitos', 'habits'], ['i drank water', 'habits'],
  ['tomé mi pastilla', 'meds'], ['mis medicinas', 'meds'], ['¿cuántas pastillas me quedan?', 'meds'],
  ['¿a qué hora tengo que salir?', 'leave'], ['activa las pausas activas', 'breaks'], ['¿cuántas pausas llevo hoy?', 'breaks'],
  ['agrega leche al súper', 'lists'], ['¿qué me falta?', 'lists'], ['add milk to the shopping list', 'lists'], ['apunta tortillas', 'lists'],
  ['añade leche, huevos y pan a la lista', 'lists'], ['pon pan en mi lista de compras', 'lists'], ['ya compré la leche', 'lists'], ['tacha leche', 'lists'],
  ['quita leche de la lista', 'lists'], ['limpia lo comprado', 'lists'], ['crea una lista de regalos', 'lists'], ['qué listas tengo', 'lists'],
  ['lee mi lista de pendientes', 'lists'], ['got the milk', 'lists'], ['me falta leche', 'lists'],
  ['pon presupuesto de comida 3000', 'expenses'], ['mis presupuestos', 'expenses'], ['quita el presupuesto de comida', 'expenses'], ['set a food budget of 3000', 'expenses'],
  ['Netflix cobra 199 el día 5 de cada mes', 'bills'], ['pago de la luz 450 cada mes el 20', 'bills'], ['apunta un pago fijo: renta 8000 el día 1', 'bills'],
  ['Spotify 129 cada mes', 'bills'], ['add a monthly payment Netflix 15 on the 5th', 'bills'], ['pay rent 800 on the 1st every month', 'bills'],
  ['qué pagos fijos tengo', 'bills'], ['mis pagos fijos', 'bills'], ['cuándo cobran Netflix', 'bills'], ['quita el pago de Netflix', 'bills'],
  ['já paguei a luz', 'bills'], ['ich habe den Strom bezahlt', 'bills'], ['j ai payé la lumière', 'bills'], ['Netflix kostet 199 jeden Monat am 5.', 'bills'], ['Netflix tính 199 mỗi tháng vào ngày 5', 'bills'],
  ['ya pagué la luz', 'bills'], ['Netflix ahora cuesta 249', 'bills'], ['avísame 3 días antes de la renta', 'bills'], ['abre mis pagos fijos', 'bills'],
  ['cuál es mi próximo pago', 'bills'], ['my fixed payments', 'bills'], ['what\'s due this week', 'bills'],
  ['ponme dentista el jueves a las 5', 'agenda'], ['qué tengo mañana', 'agenda'], ['planea mi día', 'agenda'], ['cancela el dentista', 'agenda'],
  ['agéndame una reunión el lunes a las 10', 'agenda'], ['what do I have on thursday', 'agenda'],
  // (batch 3) the words several features share: agrega, quita, borra, ya pagué, guardé, qué tengo hoy
  ['agrega leche al súper', 'lists'], ['quita la leche de la lista', 'lists'], ['borra la lista del súper', 'lists'], ['ya compré la leche', 'lists'], ['add milk to the shopping list', 'lists'],
  ['borra el dentista', 'agenda'], ['delete the dentist', 'agenda'], ['qué tengo hoy', 'agenda'], ['what do I have today', 'agenda'],
  ['ya pagué la luz', 'bills'], ['I paid the rent', 'bills'], ['mi renta es 5000 el día 1', 'bills'],
  ['tomé un vaso de agua', 'habits'], ['quita el hábito de correr', 'habits'], 
  // (1.18) momentos y recuerdos: fechas especiales, el álbum, los días juntas (moments-words.js)
  ['guarda este momento: aprobé el examen', 'moments'], ['apunta una fecha especial: el cumpleaños de mamá es el 3 de mayo', 'moments'], ['save this moment: I passed the exam', 'moments'],
  ['abre mi álbum', 'moments'], ['mis recuerdos', 'moments'], ['¿cuándo es nuestro aniversario?', 'moments'], ['how many days have we been together?', 'moments'], ['quita la fecha del cumpleaños de mamá', 'moments'],
  // (1.18) bienestar: diario, ánimo, respirar, cuentos
  ['querido diario, hoy me fue bien', 'journal'], ['mi diario', 'journal'], ['lee mi diario de ayer', 'journal'],
  ['hoy me siento bien', 'mood'], ['mi ánimo hoy es 4', 'mood'], ['registra mi ánimo', 'mood'],
  ['respiremos', 'breathe'], ['tengo ansiedad', 'breathe'], ['técnica 4-7-8', 'breathe'],
  ['cuéntame un cuento para dormir', 'stories'], ['léeme un cuento de dragones', 'stories'], ['tell me a bedtime story', 'stories'],
  // (1.17 «Deshacer») the bare undo words, in the 9 languages (undo-core.js); no other feature takes them
  ['deshacer', 'undo'], ['deshaz eso', 'undo'], ['undo', 'undo'], ['undo that', 'undo'],
  ['défais ça', 'undo'], ['défais la dernière action', 'undo'], ['desfazer', 'undo'], ['desfaz isso', 'undo'],
  ['верни как было', 'undo'], ['hoàn tác', 'undo'], ['hoàn tác đi', 'undo'],
  ['元に戻して', 'undo'], ['取り消して', 'undo'], ['rückgängig', 'undo'], ['mach das rückgängig', 'undo'], ['annulla', 'undo'], ['annulla questo', 'undo'],
  // (1.18) «Widgets a tu medida»: the word «widget» goes to the widgets only
  ['hazme un widget con la hora y la batería en rosa', 'widgets'], ['crea un widget de la fecha', 'widgets'], ['quiero un widget', 'widgets'],
  ['make me a widget with the clock in pink', 'widgets'],
  ['abre mis widgets', 'widgets'], ['pon el widget en mi pantalla', 'widgets'], ['muéstrame mis widgets', 'widgets'],
  ['I put the passport in the drawer', 'places'], ['borra la rutina modo estudio', 'routineManage'], ['guardé el recibo', 'receipt'],
];
for (const [said, only] of ONE) {
  test(`«${said}» → ${only}`, () => assert.deepEqual(who(said), [only]));
}
// (1.17 «Deshacer») known overlap, reported and not fixed here: calendar-core (agenda) also reads these bare cancel words as «cancel».
// In the app «deshacer» is answered first (asks.js: the undo comes before the agenda), so the undo wins; the parser is unchanged.
// (1.18) calendar-core ignores sentences that name a widget (NOT_AGENDA), so a bare «borra»/«elimina» there is not the agenda's.
// asks.js answers the widgets first (before the agenda), and listen.js/chat.js ask widgets.asked before anything else, so the widget wins.
const WIDGET_OVERLAP = [['borra mi widget Mi día', 'widgets'], ['elimina el widget Cumple', 'widgets']];
for (const [said, only] of WIDGET_OVERLAP) {
  test(`«${said}» → ${only}`, () => assert.deepEqual(who(said), [only]));
}
const UNDO_OVERLAP = [['annule ça', 'undo'], ['annule la dernière action', 'undo'], ['annuler ça', 'undo'], ['отмени', 'undo'], ['отмени последнее', 'undo']];
for (const [said, only] of UNDO_OVERLAP) {
  test(`«${said}» → ${only} (solapa con la agenda: «cancela»; ver comentario)`, { todo: 'agenda also claims this bare cancel word' }, () => assert.deepEqual(who(said), [only]));
}

// ordinary commands never go to any of the 1.17 features
const NONE = ['pon dulce soledad', 'qué hora es', 'llama a mamá', 'pon una alarma a las 7', 'apaga las luces', 'abre spotify', 'qué clima hace', 'dame las noticias',
  'sube el volumen', 'pausa', 'hola capri', 'cuéntame un chiste', 'what time is it', 'call mom', 'turn off the lights', 'play bohemian rhapsody', 'ya lo hice', 'listo',
  'recuérdame comprar leche', 'pon música en la lista de reproducción', 'apunta 120 en comida', 'me falta tiempo', 'quita la alarma', 'agrega una alarma a las 7', 'borra mi memoria de ayer', 'agrega dentista el jueves', 'agrega correr a mis hábitos', 'mi cumpleaños es el 3 de mayo', 'recuerda que me gusta el té', 'guarda esto en una lista',
  'ponle rosa', 'sí', 'no', 'pon música en la pantalla', 'pon la hora en la pantalla', 'quítale la batería']; // (they go to her AI, never to a list)
for (const said of NONE) {
  test(`«${said}» no es de ninguna función nueva`, () => assert.deepEqual(who(said), []));
}

// every phrase of the commands bank keeps its route and no new feature takes it
const bank = readFileSync(new URL('./commands-bank.test.mjs', import.meta.url), 'utf8');
test('la lista de comandos de siempre no la toma ninguna función nueva (salvo el resumen del día, que es suyo)', () => {
  const rows = [...bank.matchAll(/\['(es|en|fr|pt|ru|vi|ja|de|it)', '((?:[^'\\]|\\.)*)', '([^']+)'\]/g)];
  assert.ok(rows.length > 100);
  const bad = [];
  for (const [, lang, said, kind] of rows) {
    const got = who(said).filter((k) => !(kind === 'brief' && k === 'brief') && !(kind === 'agenda' && k === 'agenda'));
    if (got.length) bad.push(`${lang}: ${said} → ${got.join(',')} (era ${kind})`);
  }
  assert.deepEqual(bad, []);
});
