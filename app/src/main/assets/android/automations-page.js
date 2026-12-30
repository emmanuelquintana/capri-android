// (1.18.0, Emma: «automatizaciones con tu voz») The page where your automations are made and edited (automations.html): "when X
// happens, do Y". The same list she runs (automations.js, localStorage capri.automations). Y is one of your routines or a few steps.
import { MAX_AUTOMATIONS, DEFAULT_LEVEL, describe, newAutomation } from './automations-core.js';
import { loadAutomations, saveAutomations, KEY } from './automations.js';
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s
import { loadRoutines } from './routines.js';
import { isRisky, nameKey } from './routines-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const DAYS = {
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], fr: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'], pt: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], ja: ['日', '月', '火', '水', '木', '金', '土'], de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], it: ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'],
};
const I18N = {
  es: { title: 'Automatizaciones', kicker: '// TUS AUTOMATIZACIONES', intro: 'Cuando pasa algo, Capri hace lo que le pidas: «cuando conecte los audífonos, pon mi música».', how: 'También por voz: «Capri, cuando enchufe el cargador de noche, no molestar». Puedes pausarlas o borrarlas aquí o diciendo «pausa la automatización de los audífonos».', add: '+ Nueva automatización', trig: 'Cuando', level: 'Si la batería baja de (%)', time: 'A esta hora', days: 'Días (sin marcar = todos)', night: 'Solo de noche (21:00 a 06:00)', act: 'Entonces', stepsOpt: 'Pasos escritos…', steps: 'Pasos (uno por línea)', save: 'Guardar', cancel: 'Cancelar', pause: 'Pausar', resume: 'Reanudar', del: 'Borrar', sure: '¿Borrar la automatización?', active: 'Activa', paused: 'En pausa', empty: 'Aún no tienes automatizaciones.', saved: 'Guardada.', deleted: 'Borrada.', resumed: 'Reanudada.', paused2: 'En pausa.', needTime: 'Pon la hora.', needSteps: 'Escribe al menos un paso.', needRoutine: 'Elige una rutina o escribe pasos.', max: 'Ya tienes el máximo de automatizaciones. Borra una.', exists: 'Ya tienes esa automatización.', risky: '⚠ Pedirá tu permiso antes de enviar, llamar, borrar o comprar.', headNote: 'Solo funcionan mientras Capri esté encendida en el teléfono.', noRoutines: 'No tienes rutinas: escribe los pasos.', trigs: { headphones: 'Al conectar audífonos', headphones_off: 'Al desconectar audífonos', charger: 'Al enchufar el cargador', charger_off: 'Al desenchufar el cargador', battery_low: 'Cuando la batería baje de…', time: 'A una hora' } },
  en: { title: 'Automations', kicker: '// YOUR AUTOMATIONS', intro: 'When something happens, Capri does what you ask: “when my headphones connect, play my music”.', how: 'Also by voice: “Capri, when I plug in the charger at night, do not disturb”. Pause or delete them here, or say “pause the headphones automation”.', add: '+ New automation', trig: 'When', level: 'If the battery drops below (%)', time: 'At this time', days: 'Days (none marked = every day)', night: 'Only at night (21:00 to 06:00)', act: 'Then', stepsOpt: 'Written steps…', steps: 'Steps (one per line)', save: 'Save', cancel: 'Cancel', pause: 'Pause', resume: 'Resume', del: 'Delete', sure: 'Delete this automation?', active: 'Active', paused: 'Paused', empty: 'You have no automations yet.', saved: 'Saved.', deleted: 'Deleted.', resumed: 'Resumed.', paused2: 'Paused.', needTime: 'Set the time.', needSteps: 'Write at least one step.', needRoutine: 'Pick a routine or write steps.', max: 'You have the maximum number of automations. Delete one.', exists: 'You already have that automation.', risky: '⚠ It will ask your permission before sending, calling, deleting or buying.', headNote: 'They only work while Capri is on, on this phone.', noRoutines: 'You have no routines: write the steps.', trigs: { headphones: 'When headphones connect', headphones_off: 'When headphones disconnect', charger: 'When the charger is plugged in', charger_off: 'When the charger is unplugged', battery_low: 'When the battery drops below…', time: 'At a time' } },
  fr: { title: 'Automatisations', kicker: '// TES AUTOMATISATIONS', intro: 'Quand quelque chose se passe, Capri fait ce que tu demandes : « quand je branche mes écouteurs, mets ma musique ».', how: 'Aussi à la voix : « Capri, quand je branche le chargeur la nuit, ne pas déranger ». Mets-les en pause ou supprime-les ici.', add: '+ Nouvelle automatisation', trig: 'Quand', level: 'Si la batterie descend sous (%)', time: 'À cette heure', days: 'Jours (aucun coché = tous)', night: 'Seulement la nuit (21 h à 6 h)', act: 'Alors', stepsOpt: 'Étapes écrites…', steps: 'Étapes (une par ligne)', save: 'Enregistrer', cancel: 'Annuler', pause: 'Pause', resume: 'Reprendre', del: 'Supprimer', sure: 'Supprimer l’automatisation ?', active: 'Active', paused: 'En pause', empty: 'Tu n’as pas encore d’automatisations.', saved: 'Enregistrée.', deleted: 'Supprimée.', resumed: 'Reprise.', paused2: 'En pause.', needTime: 'Indique l’heure.', needSteps: 'Écris au moins une étape.', needRoutine: 'Choisis une routine ou écris des étapes.', max: 'Tu as le maximum d’automatisations. Supprimes-en une.', exists: 'Tu as déjà cette automatisation.', risky: '⚠ Elle demandera ta permission avant d’envoyer, d’appeler, de supprimer ou d’acheter.', headNote: 'Elles ne marchent que pendant que Capri est allumée sur ce téléphone.', noRoutines: 'Tu n’as pas de routine : écris les étapes.', trigs: { headphones: 'Quand les écouteurs se connectent', headphones_off: 'Quand les écouteurs se déconnectent', charger: 'Quand le chargeur est branché', charger_off: 'Quand le chargeur est débranché', battery_low: 'Quand la batterie descend sous…', time: 'À une heure' } },
  pt: { title: 'Automações', kicker: '// SUAS AUTOMAÇÕES', intro: 'Quando algo acontece, a Capri faz o que você pedir: «quando conectar os fones, toca minha música».', how: 'Também por voz: «Capri, quando eu plugar o carregador à noite, não perturbe». Pause ou apague aqui.', add: '+ Nova automação', trig: 'Quando', level: 'Se a bateria cair para (%)', time: 'A esta hora', days: 'Dias (nenhum marcado = todos)', night: 'Só à noite (21h às 6h)', act: 'Então', stepsOpt: 'Passos escritos…', steps: 'Passos (um por linha)', save: 'Salvar', cancel: 'Cancelar', pause: 'Pausar', resume: 'Retomar', del: 'Apagar', sure: 'Apagar a automação?', active: 'Ativa', paused: 'Em pausa', empty: 'Você ainda não tem automações.', saved: 'Salva.', deleted: 'Apagada.', resumed: 'Retomada.', paused2: 'Em pausa.', needTime: 'Informe a hora.', needSteps: 'Escreva pelo menos um passo.', needRoutine: 'Escolha uma rotina ou escreva passos.', max: 'Você tem o máximo de automações. Apague uma.', exists: 'Você já tem essa automação.', risky: '⚠ Ela pedirá sua permissão antes de enviar, ligar, apagar ou comprar.', headNote: 'Só funcionam enquanto a Capri estiver ligada neste celular.', noRoutines: 'Você não tem rotinas: escreva os passos.', trigs: { headphones: 'Ao conectar os fones', headphones_off: 'Ao desconectar os fones', charger: 'Ao plugar o carregador', charger_off: 'Ao desplugar o carregador', battery_low: 'Quando a bateria cair abaixo de…', time: 'Em um horário' } },
  ru: { title: 'Автоматизации', kicker: '// ТВОИ АВТОМАТИЗАЦИИ', intro: 'Когда что-то происходит, Capri делает то, что ты попросил: «когда подключу наушники, включи мою музыку».', how: 'Или голосом: «Капри, когда ночью подключу зарядку, не беспокоить». Приостановить или удалить можно здесь.', add: '+ Новая автоматизация', trig: 'Когда', level: 'Если батарея упадёт до (%)', time: 'В это время', days: 'Дни (ничего не отмечено = каждый день)', night: 'Только ночью (с 21:00 до 06:00)', act: 'Тогда', stepsOpt: 'Написать шаги…', steps: 'Шаги (по одному в строке)', save: 'Сохранить', cancel: 'Отмена', pause: 'Пауза', resume: 'Продолжить', del: 'Удалить', sure: 'Удалить автоматизацию?', active: 'Активна', paused: 'На паузе', empty: 'Автоматизаций пока нет.', saved: 'Сохранено.', deleted: 'Удалено.', resumed: 'Продолжено.', paused2: 'На паузе.', needTime: 'Укажи время.', needSteps: 'Напиши хотя бы один шаг.', needRoutine: 'Выбери рутину или напиши шаги.', max: 'Достигнут максимум автоматизаций. Удали одну.', exists: 'Такая автоматизация уже есть.', risky: '⚠ Она спросит разрешения перед отправкой, звонком, удалением или покупкой.', headNote: 'Работают, только пока Capri включена на этом телефоне.', noRoutines: 'Рутин нет: напиши шаги.', trigs: { headphones: 'Когда подключаю наушники', headphones_off: 'Когда отключаю наушники', charger: 'Когда подключаю зарядку', charger_off: 'Когда отключаю зарядку', battery_low: 'Когда батарея падает ниже…', time: 'В определённое время' } },
  vi: { title: 'Tự động hóa', kicker: '// TỰ ĐỘNG HÓA CỦA BẠN', intro: 'Khi có việc xảy ra, Capri làm việc bạn yêu cầu: «khi cắm tai nghe thì mở nhạc của tôi».', how: 'Cũng có thể nói: «Capri, khi cắm sạc ban đêm thì không làm phiền». Tạm dừng hoặc xoá ở đây.', add: '+ Tự động hóa mới', trig: 'Khi', level: 'Nếu pin xuống dưới (%)', time: 'Vào lúc', days: 'Các ngày (không chọn = mọi ngày)', night: 'Chỉ ban đêm (21:00 đến 06:00)', act: 'Thì', stepsOpt: 'Các bước tự viết…', steps: 'Các bước (mỗi dòng một bước)', save: 'Lưu', cancel: 'Huỷ', pause: 'Tạm dừng', resume: 'Tiếp tục', del: 'Xoá', sure: 'Xoá tự động hóa này?', active: 'Đang bật', paused: 'Đang tạm dừng', empty: 'Bạn chưa có tự động hóa nào.', saved: 'Đã lưu.', deleted: 'Đã xoá.', resumed: 'Đã tiếp tục.', paused2: 'Đã tạm dừng.', needTime: 'Hãy đặt giờ.', needSteps: 'Viết ít nhất một bước.', needRoutine: 'Chọn một quy trình hoặc viết các bước.', max: 'Bạn đã có tối đa tự động hóa. Hãy xoá một cái.', exists: 'Bạn đã có tự động hóa này.', risky: '⚠ Sẽ hỏi phép bạn trước khi gửi, gọi, xoá hoặc mua.', headNote: 'Chỉ chạy khi Capri đang bật trên điện thoại này.', noRoutines: 'Bạn chưa có quy trình: hãy viết các bước.', trigs: { headphones: 'Khi cắm tai nghe', headphones_off: 'Khi rút tai nghe', charger: 'Khi cắm sạc', charger_off: 'Khi rút sạc', battery_low: 'Khi pin xuống dưới…', time: 'Vào một giờ' } },
  ja: { title: 'オートメーション', kicker: '// あなたのオートメーション', intro: '何かが起きたら、Capriが頼んだことをするよ：「イヤホンをつないだら音楽をかけて」。', how: '声でも作れるよ：「Capri、夜に充電器をつないだらおやすみモードにして」。ここで止めたり消したりもできるよ。', add: '+ 新しいオートメーション', trig: 'とき', level: 'バッテリーが次より下がったら（%）', time: 'この時刻に', days: '曜日（選ばない＝毎日）', night: '夜だけ（21:00〜6:00）', act: 'そのとき', stepsOpt: 'ステップを書く…', steps: 'ステップ（1行に1つ）', save: '保存', cancel: 'やめる', pause: '止める', resume: '再開', del: '削除', sure: 'このオートメーションを削除する？', active: '動いてる', paused: '止まってる', empty: 'まだオートメーションがないよ。', saved: '保存したよ。', deleted: '削除したよ。', resumed: '再開したよ。', paused2: '止めたよ。', needTime: '時刻を決めてね。', needSteps: 'ステップを1つは書いてね。', needRoutine: 'ルーティンを選ぶか、ステップを書いてね。', max: 'オートメーションが上限だよ。1つ消してね。', exists: 'そのオートメーションはもうあるよ。', risky: '⚠ 送信・通話・削除・購入の前に許可を聞くよ。', headNote: 'このスマホでCapriがオンのときだけ動くよ。', noRoutines: 'ルーティンがないよ：ステップを書いてね。', trigs: { headphones: 'イヤホンをつないだとき', headphones_off: 'イヤホンを外したとき', charger: '充電器をつないだとき', charger_off: '充電器を外したとき', battery_low: 'バッテリーが下がったとき', time: '決めた時刻に' } },
  de: { title: 'Automatisierungen', kicker: '// DEINE AUTOMATISIERUNGEN', intro: 'Wenn etwas passiert, macht Capri, was du willst: „Wenn die Kopfhörer verbunden werden, spiel meine Musik“.', how: 'Auch per Sprache: „Capri, wenn ich nachts das Ladegerät anschließe, bitte nicht stören“. Hier kannst du sie pausieren oder löschen.', add: '+ Neue Automatisierung', trig: 'Wenn', level: 'Wenn der Akku unter (%) fällt', time: 'Zu dieser Uhrzeit', days: 'Tage (keiner markiert = jeden Tag)', night: 'Nur nachts (21:00 bis 06:00)', act: 'Dann', stepsOpt: 'Geschriebene Schritte…', steps: 'Schritte (einer pro Zeile)', save: 'Speichern', cancel: 'Abbrechen', pause: 'Pausieren', resume: 'Fortsetzen', del: 'Löschen', sure: 'Automatisierung löschen?', active: 'Aktiv', paused: 'Pausiert', empty: 'Du hast noch keine Automatisierungen.', saved: 'Gespeichert.', deleted: 'Gelöscht.', resumed: 'Fortgesetzt.', paused2: 'Pausiert.', needTime: 'Gib die Uhrzeit an.', needSteps: 'Schreib mindestens einen Schritt.', needRoutine: 'Wähle eine Routine oder schreib Schritte.', max: 'Du hast die Höchstzahl an Automatisierungen. Lösche eine.', exists: 'Du hast diese Automatisierung schon.', risky: '⚠ Sie fragt nach deiner Erlaubnis, bevor sie sendet, anruft, löscht oder kauft.', headNote: 'Sie funktionieren nur, solange Capri auf diesem Telefon an ist.', noRoutines: 'Du hast keine Routinen: schreib die Schritte.', trigs: { headphones: 'Wenn Kopfhörer verbunden werden', headphones_off: 'Wenn Kopfhörer getrennt werden', charger: 'Wenn das Ladegerät angeschlossen wird', charger_off: 'Wenn das Ladegerät abgezogen wird', battery_low: 'Wenn der Akku unter … fällt', time: 'Zu einer Uhrzeit' } },
  it: { title: 'Automazioni', kicker: '// LE TUE AUTOMAZIONI', intro: 'Quando succede qualcosa, Capri fa quello che chiedi: «quando collego le cuffie, metti la mia musica».', how: 'Anche a voce: «Capri, quando collego il caricatore di notte, non disturbare». Qui puoi metterle in pausa o cancellarle.', add: '+ Nuova automazione', trig: 'Quando', level: 'Se la batteria scende sotto (%)', time: 'A quest’ora', days: 'Giorni (nessuno segnato = tutti)', night: 'Solo di notte (21:00 - 06:00)', act: 'Allora', stepsOpt: 'Passi scritti…', steps: 'Passi (uno per riga)', save: 'Salva', cancel: 'Annulla', pause: 'Pausa', resume: 'Riprendi', del: 'Elimina', sure: 'Eliminare l’automazione?', active: 'Attiva', paused: 'In pausa', empty: 'Non hai ancora automazioni.', saved: 'Salvata.', deleted: 'Eliminata.', resumed: 'Ripresa.', paused2: 'In pausa.', needTime: 'Imposta l’ora.', needSteps: 'Scrivi almeno un passo.', needRoutine: 'Scegli una routine o scrivi i passi.', max: 'Hai il massimo di automazioni. Eliminane una.', exists: 'Hai già questa automazione.', risky: '⚠ Chiederà il tuo permesso prima di inviare, chiamare, cancellare o comprare.', headNote: 'Funzionano solo mentre Capri è accesa su questo telefono.', noRoutines: 'Non hai routine: scrivi i passi.', trigs: { headphones: 'Quando collego le cuffie', headphones_off: 'Quando scollego le cuffie', charger: 'Quando collego il caricatore', charger_off: 'Quando scollego il caricatore', battery_low: 'Quando la batteria scende sotto…', time: 'A un’ora' } },
};
const W = I18N[lang];
const NIGHT_TRIG = (t) => t === 'headphones' || t === 'headphones_off' || t === 'charger' || t === 'charger_off';
const TRIGS = ['headphones', 'headphones_off', 'charger', 'charger_off', 'battery_low', 'time'];
const $ = (s) => document.querySelector(s);
const notice = (text) => { $('#notice').textContent = text; };
document.documentElement.lang = lang;
$('#title').textContent = W.title; $('#kicker').textContent = W.kicker; $('#intro').textContent = W.intro; $('#how').textContent = W.how; $('#add').textContent = W.add;
$('#lTrig').textContent = W.trig; $('#lLevel').textContent = W.level; $('#lTime').textContent = W.time; $('#lDays').textContent = W.days;
$('#lNight').textContent = W.night; $('#lAct').textContent = W.act; $('#lSteps').textContent = W.steps; $('#save').textContent = W.save; $('#cancel').textContent = W.cancel;
$('#formWarn').textContent = ''; $('#headNote').textContent = W.headNote;
document.title = W.title;

let list = loadAutomations();
// (1.18) what she saved by voice while this page was open is added before this page saves; what this page deleted stays deleted
const seen = new Set(list.map((x) => x.id));
function mergeStored() {
  for (const x of loadAutomations()) if (!seen.has(x.id)) { list.push(x); seen.add(x.id); }
}
const linesOf = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 8);

// the trigger and the action choices
const trig = $('#trig');
for (const k of TRIGS) { const o = document.createElement('option'); o.value = k; o.textContent = W.trigs[k]; trig.append(o); }
const act = $('#act');
{ const o = document.createElement('option'); o.value = '__steps'; o.textContent = W.stepsOpt; act.append(o); }
for (const r of loadRoutines()) { const o = document.createElement('option'); o.value = nameKey(r.name); o.textContent = r.name; act.append(o); }
if (!loadRoutines().length) $('#noRoutines').textContent = W.noRoutines;
const dayBtns = DAYS[lang].map((label, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.textContent = label; b.dataset.day = String(i); b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
  return b;
});
$('#days').replaceChildren(...dayBtns);

function refreshForm() {
  const k = trig.value;
  $('#levelBox').hidden = k !== 'battery_low';
  $('#timeBox').hidden = k !== 'time';
  $('#nightBox').hidden = !NIGHT_TRIG(k);
  $('#stepsBox').hidden = act.value !== '__steps';
  $('#formWarn').textContent = act.value === '__steps' && linesOf($('#steps').value).some(isRisky) ? W.risky : '';
}
trig.addEventListener('change', refreshForm);
act.addEventListener('change', refreshForm);
$('#steps').addEventListener('input', refreshForm);

function buildWhen() {
  const k = trig.value;
  if (k === 'battery_low') {
    const n = Math.round(Number($('#level').value));
    return { type: k, level: Number.isFinite(n) ? Math.min(50, Math.max(5, n)) : DEFAULT_LEVEL };
  }
  if (k === 'time') {
    const m = /^(\d{1,2}):(\d{2})$/.exec($('#time').value);
    if (!m) return null;
    const days = dayBtns.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => Number(b.dataset.day));
    return { type: k, minute: Number(m[1]) * 60 + Number(m[2]), ...(days.length && days.length < 7 ? { days } : {}) };
  }
  return { type: k, ...(NIGHT_TRIG(k) && $('#night').checked ? { night: true } : {}) };
}

$('#add').addEventListener('click', () => {
  if (list.length >= MAX_AUTOMATIONS) return notice(W.max);
  $('#form').hidden = false; refreshForm();
});
$('#cancel').addEventListener('click', () => { $('#form').hidden = true; });
$('#save').addEventListener('click', () => {
  if (list.length >= MAX_AUTOMATIONS) return notice(W.max);
  const when = buildWhen();
  if (!when) return notice(W.needTime);
  let then;
  if (act.value === '__steps') {
    const steps = linesOf($('#steps').value);
    if (!steps.length) return notice(W.needSteps);
    then = { steps };
  } else {
    if (!act.value) return notice(W.needRoutine);
    then = { routine: act.value };
  }
  const auto = newAutomation(when, then, Date.now());
  if (list.some((a) => describe(a, lang) === describe(auto, lang))) return notice(W.exists);
  mergeStored();
  list.push(auto);
  seen.add(auto.id);
  saveAutomations(list);
  $('#form').hidden = true;
  notice(then.steps?.some(isRisky) ? `${W.saved} ${W.risky}` : W.saved);
  render();
});

function card(a) {
  const box = document.createElement('div');
  box.className = 'card';
  const p = document.createElement('p'); p.textContent = describe(a, lang);
  const st = document.createElement('p'); st.className = 'muted'; st.textContent = a.on === false ? W.paused : W.active;
  const actions = document.createElement('div'); actions.className = 'actions';
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'btn';
  toggle.textContent = a.on === false ? W.resume : W.pause;
  toggle.addEventListener('click', () => {
    mergeStored();
    a.on = a.on === false;
    saveAutomations(list);
    notice(a.on ? W.resumed : W.paused2);
    render();
  });
  const del = document.createElement('button'); del.type = 'button'; del.className = 'btn danger'; del.textContent = W.del;
  // two taps (a system dialog may not show in this page): the first asks, the second deletes
  let armed = 0;
  del.addEventListener('click', () => {
    if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = W.sure; notice(W.sure); return; }
    mergeStored();
    const before = localStorage.getItem(KEY);
    list = list.filter((x) => x.id !== a.id);
    saveAutomations(list);
    notice(W.deleted);
    render();
    offerUndo(W.deleted, lang, () => { try { localStorage.setItem(KEY, before ?? '[]'); } catch { /* full */ } list = loadAutomations(); render(); });
  });
  actions.append(toggle, del);
  box.append(p, st, actions);
  return box;
}

function render() {
  const box = $('#list');
  if (!list.length) { const e = document.createElement('p'); e.className = 'muted'; e.textContent = W.empty; box.replaceChildren(e); return; }
  box.replaceChildren(...list.map(card));
}

$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('#form').hidden) { mergeStored(); render(); } });
render();
