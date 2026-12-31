// (1.17.0) The page where your routines are made and edited (routines.html): a name and its steps, one per line. The same list she runs
// by voice (routines.js, localStorage capri.routines). Each step is something she already does without her AI.
import { fold, isRisky, reservedName, nameKey, MAX_ROUTINES, MAX_STEPS, MAX_NAME } from './routines-core.js';
import { loadRoutines, saveRoutines, KEY } from './routines.js';
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s
import { routineStore, wordsFor, shareProblem, shareUrl } from './routine-store-page.js'; // (1.18) la tienda de la comunidad

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const I18N = {
  es: { title: 'Rutinas', kicker: '// TUS RUTINAS', intro: 'Dale un nombre a varias cosas seguidas y Capri las hace cuando lo dices: «Capri, modo estudio».', how: 'Un paso por línea, como se lo dirías: «baja el volumen al 20», «pon música lofi», «temporizador de 25 minutos». También por voz: «Capri, crea la rutina modo estudio».', add: '+ Nueva rutina', name: 'Nombre', steps: 'Pasos (uno por línea)', save: 'Guardar', del: 'Borrar', sure: '¿Borrar la rutina?', say: 'Dilo así: «Capri, {name}»', saved: 'Guardada.', deleted: 'Borrada.', needName: 'Ponle un nombre.', needSteps: 'Escribe al menos un paso.', reserved: 'Ese nombre ya es un modo de Capri. Elige otro.', exists: 'Ya tienes una rutina con ese nombre.', max: 'Ya tienes el máximo de rutinas. Borra una.', risky: '⚠ Pedirá tu permiso antes de enviar, llamar, borrar o comprar.', examples: 'Ejemplos para empezar', newName: 'Nueva rutina' },
  en: { title: 'Routines', kicker: '// YOUR ROUTINES', intro: 'Name several things in a row and Capri does them when you say it: “Capri, study mode”.', how: 'One step per line, as you’d tell her: “lower the volume to 20”, “play lofi music”, “25 minute timer”. Also by voice: “Capri, create the routine study mode”.', add: '+ New routine', name: 'Name', steps: 'Steps (one per line)', save: 'Save', del: 'Delete', sure: 'Delete this routine?', say: 'Say it like this: “Capri, {name}”', saved: 'Saved.', deleted: 'Deleted.', needName: 'Give it a name.', needSteps: 'Write at least one step.', reserved: 'That name is already one of Capri’s modes. Pick another.', exists: 'You already have a routine with that name.', max: 'You have the maximum number of routines. Delete one.', risky: '⚠ It will ask your permission before sending, calling, deleting or buying.', examples: 'Examples to start', newName: 'New routine' },
  fr: { title: 'Routines', kicker: '// TES ROUTINES', intro: 'Donne un nom à plusieurs actions à la suite et Capri les fait quand tu le dis : « Capri, mode étude ».', how: 'Une étape par ligne, comme tu le lui dirais : « baisse le volume à 20 », « mets de la musique lofi », « minuteur de 25 minutes ». Aussi à la voix : « Capri, crée la routine mode étude ».', add: '+ Nouvelle routine', name: 'Nom', steps: 'Étapes (une par ligne)', save: 'Enregistrer', del: 'Supprimer', sure: 'Supprimer la routine ?', say: 'Dis : « Capri, {name} »', saved: 'Enregistrée.', deleted: 'Supprimée.', needName: 'Donne-lui un nom.', needSteps: 'Écris au moins une étape.', reserved: 'Ce nom est déjà un mode de Capri. Choisis-en un autre.', exists: 'Tu as déjà une routine avec ce nom.', max: 'Tu as le maximum de routines. Supprime-en une.', risky: '⚠ Elle demandera ta permission avant d’envoyer, d’appeler, de supprimer ou d’acheter.', examples: 'Exemples pour commencer', newName: 'Nouvelle routine' },
  pt: { title: 'Rotinas', kicker: '// SUAS ROTINAS', intro: 'Dê um nome a várias coisas em sequência e a Capri as faz quando você disser: «Capri, modo estudo».', how: 'Um passo por linha, como você diria a ela: «abaixa o volume para 20», «toca música lofi», «timer de 25 minutos». Também por voz: «Capri, crie a rotina modo estudo».', add: '+ Nova rotina', name: 'Nome', steps: 'Passos (um por linha)', save: 'Salvar', del: 'Apagar', sure: 'Apagar a rotina?', say: 'Diga assim: «Capri, {name}»', saved: 'Salva.', deleted: 'Apagada.', needName: 'Dê um nome.', needSteps: 'Escreva pelo menos um passo.', reserved: 'Esse nome já é um modo da Capri. Escolha outro.', exists: 'Você já tem uma rotina com esse nome.', max: 'Você tem o máximo de rotinas. Apague uma.', risky: '⚠ Ela pedirá sua permissão antes de enviar, ligar, apagar ou comprar.', examples: 'Exemplos para começar', newName: 'Nova rotina' },
  ru: { title: 'Рутины', kicker: '// ТВОИ РУТИНЫ', intro: 'Дай имя нескольким действиям подряд, и Capri сделает их, когда скажешь: «Капри, режим учёбы».', how: 'Один шаг в строке, как сказал(а) бы ей: «сделай громкость 20», «включи музыку лофи», «таймер на 25 минут». Или голосом: «Капри, создай рутину режим учёбы».', add: '+ Новая рутина', name: 'Название', steps: 'Шаги (по одному в строке)', save: 'Сохранить', del: 'Удалить', sure: 'Удалить рутину?', say: 'Скажи так: «Капри, {name}»', saved: 'Сохранено.', deleted: 'Удалено.', needName: 'Дай ей имя.', needSteps: 'Напиши хотя бы один шаг.', reserved: 'Это имя уже занято режимом Capri. Выбери другое.', exists: 'Рутина с таким именем уже есть.', max: 'Достигнут максимум рутин. Удали одну.', risky: '⚠ Она спросит разрешения перед отправкой, звонком, удалением или покупкой.', examples: 'Примеры для начала', newName: 'Новая рутина' },
  vi: { title: 'Quy trình', kicker: '// QUY TRÌNH CỦA BẠN', intro: 'Đặt tên cho nhiều việc liên tiếp và Capri sẽ làm khi bạn nói: «Capri, chế độ học».', how: 'Mỗi dòng một bước, như bạn nói với cô ấy: «giảm âm lượng xuống 20», «mở nhạc lofi», «hẹn giờ 25 phút». Cũng có thể nói: «Capri, tạo quy trình chế độ học».', add: '+ Quy trình mới', name: 'Tên', steps: 'Các bước (mỗi dòng một bước)', save: 'Lưu', del: 'Xoá', sure: 'Xoá quy trình này?', say: 'Hãy nói: «Capri, {name}»', saved: 'Đã lưu.', deleted: 'Đã xoá.', needName: 'Hãy đặt tên.', needSteps: 'Viết ít nhất một bước.', reserved: 'Tên này đã là một chế độ của Capri. Chọn tên khác.', exists: 'Bạn đã có quy trình tên này.', max: 'Bạn đã có tối đa quy trình. Hãy xoá một cái.', risky: '⚠ Cô ấy sẽ hỏi phép trước khi gửi, gọi, xoá hoặc mua.', examples: 'Ví dụ để bắt đầu', newName: 'Quy trình mới' },
  ja: { title: 'ルーティン', kicker: '// あなたのルーティン', intro: 'いくつかのことに名前をつけると、言ったときにCapriが続けてやるよ：「Capri、勉強モード」。', how: '1行に1ステップ、話しかけるように書いてね：「音量を20に」「ローファイの音楽をかけて」「25分のタイマー」。声でも作れるよ：「Capri、勉強モードのルーティンを作って」。', add: '+ 新しいルーティン', name: '名前', steps: 'ステップ（1行に1つ）', save: '保存', del: '削除', sure: 'このルーティンを削除する？', say: 'こう言ってね：「Capri、{name}」', saved: '保存したよ。', deleted: '削除したよ。', needName: '名前をつけてね。', needSteps: 'ステップを1つは書いてね。', reserved: 'その名前はCapriのモードで使われているよ。別の名前にしてね。', exists: '同じ名前のルーティンがあるよ。', max: 'ルーティンが上限だよ。1つ削除してね。', risky: '⚠ 送信・通話・削除・購入の前に許可を聞くよ。', examples: 'はじめの例', newName: '新しいルーティン' },
  de: { title: 'Routinen', kicker: '// DEINE ROUTINEN', intro: 'Gib mehreren Dingen hintereinander einen Namen und Capri macht sie, wenn du ihn sagst: „Capri, Lernmodus“.', how: 'Ein Schritt pro Zeile, so wie du es ihr sagen würdest: „Lautstärke auf 20“, „spiel Lofi-Musik“, „25-Minuten-Timer“. Auch per Sprache: „Capri, erstelle die Routine Lernmodus“.', add: '+ Neue Routine', name: 'Name', steps: 'Schritte (einer pro Zeile)', save: 'Speichern', del: 'Löschen', sure: 'Routine löschen?', say: 'Sag: „Capri, {name}“', saved: 'Gespeichert.', deleted: 'Gelöscht.', needName: 'Gib ihr einen Namen.', needSteps: 'Schreib mindestens einen Schritt.', reserved: 'Dieser Name ist schon ein Modus von Capri. Wähle einen anderen.', exists: 'Du hast schon eine Routine mit diesem Namen.', max: 'Du hast die Höchstzahl an Routinen. Lösche eine.', risky: '⚠ Sie fragt nach deiner Erlaubnis, bevor sie sendet, anruft, löscht oder kauft.', examples: 'Beispiele zum Start', newName: 'Neue Routine' },
  it: { title: 'Routine', kicker: '// LE TUE ROUTINE', intro: 'Dai un nome a più cose di seguito e Capri le fa quando lo dici: «Capri, modalità studio».', how: 'Un passo per riga, come glielo diresti: «abbassa il volume a 20», «metti musica lofi», «timer di 25 minuti». Anche a voce: «Capri, crea la routine modalità studio».', add: '+ Nuova routine', name: 'Nome', steps: 'Passi (uno per riga)', save: 'Salva', del: 'Elimina', sure: 'Eliminare la routine?', say: 'Di’ così: «Capri, {name}»', saved: 'Salvata.', deleted: 'Eliminata.', needName: 'Dalle un nome.', needSteps: 'Scrivi almeno un passo.', reserved: 'Quel nome è già una modalità di Capri. Scegline un altro.', exists: 'Hai già una routine con quel nome.', max: 'Hai il massimo di routine. Eliminane una.', risky: '⚠ Chiederà il tuo permesso prima di inviare, chiamare, cancellare o comprare.', examples: 'Esempi per iniziare', newName: 'Nuova routine' },
};
const W = I18N[lang];
const EXAMPLES = {
  es: [['Modo estudio', ['baja el volumen al 20', 'pon música lofi', 'temporizador de 25 minutos']], ['Dormir', ['baja el volumen al 10', 'modo sueño']], ['Concentrarme', ['modo zen 30 minutos', 'baja el volumen al 15']]],
  en: [['Study mode', ['lower the volume to 20', 'play lofi music', '25 minute timer']], ['Sleep', ['lower the volume to 10', 'sleep mode']], ['Focus', ['zen mode 30 minutes', 'lower the volume to 15']]],
  fr: [['Mode étude', ['baisse le volume à 20', 'mets de la musique lofi', 'minuteur de 25 minutes']], ['Dormir', ['baisse le volume à 10', 'mode sommeil']], ['Concentration', ['mode zen 30 minutes', 'baisse le volume à 15']]],
  pt: [['Modo estudo', ['abaixa o volume para 20', 'toca música lofi', 'timer de 25 minutos']], ['Dormir', ['abaixa o volume para 10', 'modo sono']], ['Foco', ['modo zen 30 minutos', 'abaixa o volume para 15']]],
  ru: [['Режим учёбы', ['сделай громкость 20', 'включи музыку лофи', 'таймер на 25 минут']], ['Сон', ['сделай громкость 10', 'режим сна']], ['Фокус', ['режим дзен 30 минут', 'сделай громкость 15']]],
  vi: [['Chế độ học', ['giảm âm lượng xuống 20', 'mở nhạc lofi', 'hẹn giờ 25 phút']], ['Ngủ', ['giảm âm lượng xuống 10', 'chế độ ngủ']], ['Tập trung', ['chế độ zen 30 phút', 'giảm âm lượng xuống 15']]],
  ja: [['勉強モード', ['音量を20に', 'ローファイの音楽をかけて', '25分のタイマー']], ['おやすみ', ['音量を10に', 'スリープモード']], ['集中', ['禅モード30分', '音量を15に']]],
  de: [['Lernmodus', ['Lautstärke auf 20', 'spiel Lofi-Musik', '25-Minuten-Timer']], ['Schlafen', ['Lautstärke auf 10', 'Schlafmodus']], ['Fokus', ['Zen-Modus 30 Minuten', 'Lautstärke auf 15']]],
  it: [['Modalità studio', ['abbassa il volume a 20', 'metti musica lofi', 'timer di 25 minuti']], ['Dormire', ['abbassa il volume a 10', 'modalità sonno']], ['Concentrazione', ['modalità zen 30 minuti', 'abbassa il volume a 15']]],
};
const $ = (s) => document.querySelector(s);
const notice = (text) => { $('#notice').textContent = text; };
document.documentElement.lang = lang;
$('#title').textContent = W.title; $('#kicker').textContent = W.kicker; $('#intro').textContent = W.intro; $('#how').textContent = W.how; $('#add').textContent = W.add; $('#examplesTitle').textContent = W.examples;
document.title = W.title;

let list = loadRoutines();
// (1.18) what she saved by voice while this page was open is added before this page saves; what this page deleted stays deleted
const seen = new Set(list.map((x) => x.id));
function mergeStored() {
  for (const x of loadRoutines()) if (!seen.has(x.id)) { list.push(x); seen.add(x.id); }
}
const linesOf = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, MAX_STEPS);

function validate(name, steps, id) {
  if (!name) return W.needName;
  if (reservedName(name)) return W.reserved;
  if (list.some((r) => r.id !== id && nameKey(r.name) === nameKey(name))) return W.exists;
  if (!steps.length) return W.needSteps;
  return '';
}

function card(r) {
  const box = document.createElement('div');
  box.className = 'card';
  const lbl1 = document.createElement('label'); lbl1.textContent = W.name;
  const name = document.createElement('input'); name.value = r.name; name.maxLength = MAX_NAME;
  const lbl2 = document.createElement('label'); lbl2.textContent = W.steps;
  const steps = document.createElement('textarea'); steps.value = r.steps.join('\n');
  const say = document.createElement('p'); say.className = 'muted';
  const warn = document.createElement('p'); warn.className = 'warn';
  const refresh = () => {
    say.textContent = W.say.replace('{name}', name.value.trim() || '…');
    warn.textContent = linesOf(steps.value).some(isRisky) ? W.risky : '';
  };
  name.addEventListener('input', refresh); steps.addEventListener('input', refresh); refresh();
  const actions = document.createElement('div'); actions.className = 'actions';
  const save = document.createElement('button'); save.type = 'button'; save.className = 'btn primary'; save.textContent = W.save;
  const del = document.createElement('button'); del.type = 'button'; del.className = 'btn danger'; del.textContent = W.del;
  save.addEventListener('click', () => {
    const n = name.value.trim().slice(0, MAX_NAME), s = linesOf(steps.value);
    const bad = validate(n, s, r.id);
    if (bad) return notice(bad);
    mergeStored();
    r.name = n; r.steps = s; r.at = Date.now();
    saveRoutines(list); notice(W.saved); render();
  });
  let armed = 0;
  del.addEventListener('click', () => {
    // two taps (a system dialog may not show in this page): the first asks, the second deletes
    if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = W.sure; notice(W.sure); return; }
    mergeStored();
    const before = localStorage.getItem(KEY);
    list = list.filter((x) => x.id !== r.id);
    saveRoutines(list); notice(W.deleted); render();
    offerUndo(W.deleted, lang, () => { try { localStorage.setItem(KEY, before ?? '[]'); } catch { /* full */ } list = loadRoutines(); list.forEach((x) => seen.add(x.id)); render(); });
  });
  actions.append(save, del);
  // (1.18) «Compartir en la tienda»: opens the site's form with this routine written in (nothing is sent from here; she reads it and sends it)
  const SW = wordsFor(lang);
  const share = document.createElement('button'); share.type = 'button'; share.className = 'btn'; share.textContent = SW.share;
  share.addEventListener('click', () => {
    const now = { name: name.value.trim().slice(0, MAX_NAME), steps: linesOf(steps.value) };
    const why = shareProblem(now, lang);
    if (why) return notice(`${SW.cant} ${why}.`);
    const url = shareUrl(now, lang);
    let opened = false;
    try { opened = Boolean(bridge?.openUrl?.(url)); } catch { opened = false; }
    notice(opened ? SW.shareHint : `${SW.cant} …`);
  });
  actions.append(share);
  box.append(lbl1, name, lbl2, steps, say, warn, actions);
  return box;
}

function render() {
  const box = $('#list');
  box.replaceChildren(...list.map(card));
}

function addRoutine(name, steps) {
  if (list.length >= MAX_ROUTINES) return notice(W.max);
  const n = name.slice(0, MAX_NAME);
  let final = n, i = 2;
  while (list.some((r) => nameKey(r.name) === nameKey(final)) || reservedName(final)) final = `${n} ${i++}`.slice(0, MAX_NAME);
  mergeStored();
  const made = { id: `r${Date.now().toString(36)}`, name: final, steps, at: Date.now() };
  list.push(made); seen.add(made.id);
  saveRoutines(list); render();
  document.querySelector('#list .card:last-child input')?.focus();
}

$('#add').addEventListener('click', () => addRoutine(W.newName, ['']));
for (const [name, steps] of EXAMPLES[lang]) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = `+ ${name}`;
  b.addEventListener('click', () => addRoutine(name, steps));
  $('#examples').append(b);
}
// (1.18) la tienda de la comunidad: se abre con un toque y se carga entonces (no antes)
{
  const SW = wordsFor(lang);
  const host = $('#store'), btn = $('#storeOpen');
  $('#storeTitle').textContent = SW.title; btn.textContent = SW.open;
  let store = null;
  btn.addEventListener('click', () => {
    const open = host.hidden;
    host.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? SW.close : SW.open;
    if (open && !store) {
      store = routineStore({ host, lang, bridge, load: () => list, add: (clean) => {
        if (list.length >= MAX_ROUTINES) { notice(W.max); return null; }
        const saved = { id: `r${Date.now().toString(36)}`, name: clean.name, steps: clean.steps, at: Date.now() };
        mergeStored(); list.push(saved); seen.add(saved.id); saveRoutines(list); render();
        return saved;
      }, say: notice });
      store.open();
    }
  });
}
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
render();
