// (1.18, idea 16) The page for the active breaks (breaks.html): one big switch, how often (15–180 min, steps of 5), from–to,
// which breaks she may remind you of (each with its icon), «Probar ahora», today's count and the last seven days. The same book
// Capri uses by voice (breaks.js, localStorage capri.breaks). Off by default; nothing here is medical advice.
import { loadBook, saveBook } from './breaks.js';
import { nextDue, setEvery, setWindow, windowOf, anyKind, pickKind, lineFor, today, week, KINDS, MIN_EVERY, MAX_EVERY, EVERY_STEP, DEFAULT_KINDS } from './breaks-core.js';
import { lineExplain, lineNoKinds, lineBadWindow, lineOn } from './breaks-words.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const ICON = { stretch: '🤸', eyes: '👀', water: '💧', posture: '🪑', walk: '🚶' };
const I18N = {
  es: { title: 'Pausas activas', kicker: '// PAUSAS ACTIVAS', intro: 'Te recuerdo, de vez en cuando, estirarte, beber agua, descansar la vista o caminar un poco.', how: 'También por voz: «Capri, activa las pausas activas», «pausas cada 45 minutos», «¿cuántas pausas llevo hoy?».', disclaimer: 'Solo recuerda y cuenta. No es un dispositivo médico ni da consejos de salud.', back: 'Volver', swTitle: 'Estado', swOn: 'Encendidas', swOff: 'Apagadas', offText: 'Apagadas: al encenderlas, te aviso de vez en cuando para estirarte, beber agua o descansar la vista.', setTitle: 'Ajustes', every: 'Cada', minutes: 'min', down: 'Cada 5 minutos menos', up: 'Cada 5 minutos más', from: 'Desde', to: 'Hasta', kindsLabel: 'Qué te recuerdo', kinds: { stretch: 'Estirar', eyes: 'Descansar la vista', water: 'Beber agua', posture: 'Postura', walk: 'Caminar 2 min' }, test: 'Probar ahora', todayTitle: 'Hoy', todayText: '{done} hechas · {later} pospuestas · {skipped} saltadas', weekTitle: 'Últimos 7 días', weekLabel: 'Pausas hechas por día', saved: 'Listo, guardado.', off: 'Pausas apagadas. Tu cuenta se queda guardada.', noneOn: 'Elige al menos una pausa.', footer: 'Solo recuerda y cuenta. No es un dispositivo médico.' },
  en: { title: 'Active breaks', kicker: '// ACTIVE BREAKS', intro: 'Now and then I remind you to stretch, drink water, rest your eyes or take a short walk.', how: 'By voice too: “Capri, turn on the active breaks”, “breaks every 45 minutes”, “how many breaks have I had today?”.', disclaimer: 'It only reminds and counts. It is not a medical device and gives no health advice.', back: 'Back', swTitle: 'Status', swOn: 'On', swOff: 'Off', offText: 'Off: when you turn them on, I’ll nudge you now and then to stretch, drink water or rest your eyes.', setTitle: 'Settings', every: 'Every', minutes: 'min', down: 'Five minutes less', up: 'Five minutes more', from: 'From', to: 'Until', kindsLabel: 'What I remind you of', kinds: { stretch: 'Stretch', eyes: 'Rest your eyes', water: 'Drink water', posture: 'Posture', walk: 'Walk 2 min' }, test: 'Try now', todayTitle: 'Today', todayText: '{done} done · {later} postponed · {skipped} skipped', weekTitle: 'Last 7 days', weekLabel: 'Breaks done per day', saved: 'Done, saved.', off: 'Breaks are off. Your settings are kept.', noneOn: 'Pick at least one break.', footer: 'It only reminds and counts. It is not a medical device.' },
  fr: { title: 'Pauses actives', kicker: '// PAUSES ACTIVES', intro: 'De temps en temps, je te rappelle de t’étirer, boire un verre d’eau, reposer tes yeux ou marcher un peu.', how: 'Aussi à la voix : « Capri, active les pauses actives », « pauses toutes les 45 minutes », « combien de pauses aujourd’hui ? ».', disclaimer: 'Je rappelle et je compte, seulement. Ce n’est pas un dispositif médical et ce n’est pas un conseil de santé.', back: 'Retour', swTitle: 'État', swOn: 'Activées', swOff: 'Désactivées', offText: 'Désactivées : quand tu les actives, je te préviens de temps en temps pour t’étirer, boire ou reposer tes yeux.', setTitle: 'Réglages', every: 'Toutes les', minutes: 'min', down: '5 minutes de moins', up: '5 minutes de plus', from: 'De', to: 'À', kindsLabel: 'Ce que je te rappelle', kinds: { stretch: 'S’étirer', eyes: 'Reposer les yeux', water: 'Boire de l’eau', posture: 'Posture', walk: 'Marcher 2 min' }, test: 'Essayer maintenant', todayTitle: 'Aujourd’hui', todayText: '{done} faites · {later} reportées · {skipped} sautées', weekTitle: '7 derniers jours', weekLabel: 'Pauses faites par jour', saved: 'C’est fait, enregistré.', off: 'Pauses désactivées. Tes réglages sont gardés.', noneOn: 'Choisis au moins une pause.', footer: 'Je rappelle et je compte, seulement. Ce n’est pas un dispositif médical.' },
  pt: { title: 'Pausas ativas', kicker: '// PAUSAS ATIVAS', intro: 'De vez em quando, eu lembro você de alongar, beber água, descansar a vista ou dar uma volta.', how: 'Também por voz: «Capri, ativa as pausas ativas», «pausas a cada 45 minutos», «quantas pausas eu fiz hoje?».', disclaimer: 'Só lembra e conta. Não é um dispositivo médico nem dá conselhos de saúde.', back: 'Voltar', swTitle: 'Estado', swOn: 'Ligadas', swOff: 'Desligadas', offText: 'Desligadas: ao ligar, eu aviso de vez em quando para alongar, beber água ou descansar a vista.', setTitle: 'Ajustes', every: 'A cada', minutes: 'min', down: '5 minutos a menos', up: '5 minutos a mais', from: 'Das', to: 'Até', kindsLabel: 'O que eu lembro', kinds: { stretch: 'Alongar', eyes: 'Descansar a vista', water: 'Beber água', posture: 'Postura', walk: 'Caminhar 2 min' }, test: 'Testar agora', todayTitle: 'Hoje', todayText: '{done} feitas · {later} adiadas · {skipped} puladas', weekTitle: 'Últimos 7 dias', weekLabel: 'Pausas feitas por dia', saved: 'Pronto, salvo.', off: 'Pausas desligadas. Seus ajustes ficam salvos.', noneOn: 'Escolha pelo menos uma pausa.', footer: 'Só lembra e conta. Não é um dispositivo médico.' },
  ru: { title: 'Активные паузы', kicker: '// АКТИВНЫЕ ПАУЗЫ', intro: 'Время от времени я напоминаю размяться, выпить воды, дать отдых глазам или немного пройтись.', how: 'Можно и голосом: «Капри, включи активные паузы», «паузы каждые 45 минут», «сколько пауз сегодня?».', disclaimer: 'Я только напоминаю и считаю. Это не медицинское устройство и не медицинские советы.', back: 'Назад', swTitle: 'Состояние', swOn: 'Включены', swOff: 'Выключены', offText: 'Выключены: когда включишь, я время от времени напомню размяться, выпить воды или дать отдых глазам.', setTitle: 'Настройки', every: 'Каждые', minutes: 'мин', down: 'На 5 минут меньше', up: 'На 5 минут больше', from: 'С', to: 'До', kindsLabel: 'Что я напоминаю', kinds: { stretch: 'Размяться', eyes: 'Отдых глазам', water: 'Пить воду', posture: 'Осанка', walk: 'Пройтись 2 мин' }, test: 'Попробовать сейчас', todayTitle: 'Сегодня', todayText: 'Сделано {done} · отложено {later} · пропущено {skipped}', weekTitle: 'Последние 7 дней', weekLabel: 'Пауз сделано за день', saved: 'Готово, сохранено.', off: 'Паузы выключены. Настройки сохранены.', noneOn: 'Выбери хотя бы одну паузу.', footer: 'Я только напоминаю и считаю. Это не медицинское устройство.' },
  vi: { title: 'Nghỉ giải lao', kicker: '// NGHỈ GIẢI LAO', intro: 'Thỉnh thoảng mình nhắc bạn duỗi người, uống nước, nghỉ mắt hoặc đi bộ một chút.', how: 'Cũng có thể nói: «Capri, bật nghỉ giải lao», «nghỉ mỗi 45 phút», «hôm nay nghỉ mấy lần rồi?».', disclaimer: 'Mình chỉ nhắc và đếm thôi. Không phải thiết bị y tế và không đưa ra lời khuyên sức khỏe.', back: 'Quay lại', swTitle: 'Trạng thái', swOn: 'Đang bật', swOff: 'Đang tắt', offText: 'Đang tắt: khi bật lên, mình sẽ thỉnh thoảng nhắc duỗi người, uống nước hoặc nghỉ mắt.', setTitle: 'Cài đặt', every: 'Mỗi', minutes: 'phút', down: 'Bớt 5 phút', up: 'Thêm 5 phút', from: 'Từ', to: 'Đến', kindsLabel: 'Mình nhắc điều gì', kinds: { stretch: 'Duỗi người', eyes: 'Nghỉ mắt', water: 'Uống nước', posture: 'Tư thế', walk: 'Đi bộ 2 phút' }, test: 'Thử ngay', todayTitle: 'Hôm nay', todayText: 'Xong {done} · hoãn {later} · bỏ qua {skipped}', weekTitle: '7 ngày gần đây', weekLabel: 'Số lần nghỉ mỗi ngày', saved: 'Xong, đã lưu.', off: 'Đã tắt nghỉ giải lao. Cài đặt vẫn được giữ.', noneOn: 'Chọn ít nhất một kiểu nghỉ.', footer: 'Chỉ nhắc và đếm. Không phải thiết bị y tế.' },
  ja: { title: '休憩のお知らせ', kicker: '// 休憩のお知らせ', intro: 'ときどき、ストレッチ・水分補給・目を休める・ちょっと歩く、をおすすめするよ。', how: '声でも話しかけてね：「Capri、休憩をオンにして」「45分ごとに休憩」「今日は何回休憩した？」。', disclaimer: 'お知らせと記録だけだよ。医療機器ではなく、健康のアドバイスもしないよ。', back: '戻る', swTitle: '状態', swOn: 'オン', swOff: 'オフ', offText: 'オフ：オンにすると、ときどきストレッチや水分補給、目を休めるようお知らせするよ。', setTitle: '設定', every: '間隔', minutes: '分ごと', down: '5分短く', up: '5分長く', from: '開始', to: '終了', kindsLabel: 'お知らせの内容', kinds: { stretch: 'ストレッチ', eyes: '目を休める', water: '水を飲む', posture: '姿勢', walk: '2分歩く' }, test: '今すぐ試す', todayTitle: '今日', todayText: '達成{done}・あとで{later}・スキップ{skipped}', weekTitle: '直近7日間', weekLabel: '1日ごとの休憩数', saved: '保存したよ。', off: '休憩のお知らせはオフだよ。設定はそのまま残るよ。', noneOn: '休憩の種類を1つ以上選んでね。', footer: 'お知らせと記録だけだよ。医療機器ではありません。' },
  de: { title: 'Aktive Pausen', kicker: '// AKTIVE PAUSEN', intro: 'Ab und zu erinnere ich dich ans Dehnen, ans Wassertrinken, ans Augenausruhen oder an einen kurzen Spaziergang.', how: 'Auch per Sprache: „Capri, aktiviere die aktiven Pausen“, „Pausen alle 45 Minuten“, „wie viele Pausen habe ich heute?“.', disclaimer: 'Ich erinnere und zähle nur. Das ist kein Medizinprodukt und keine Gesundheitsberatung.', back: 'Zurück', swTitle: 'Status', swOn: 'An', swOff: 'Aus', offText: 'Aus: wenn du sie einschaltest, erinnere ich dich ab und zu ans Dehnen, Wassertrinken oder Augenausruhen.', setTitle: 'Einstellungen', every: 'Alle', minutes: 'Min', down: '5 Minuten weniger', up: '5 Minuten mehr', from: 'Von', to: 'Bis', kindsLabel: 'Woran ich erinnere', kinds: { stretch: 'Dehnen', eyes: 'Augen ausruhen', water: 'Wasser trinken', posture: 'Haltung', walk: '2 Min gehen' }, test: 'Jetzt testen', todayTitle: 'Heute', todayText: '{done} erledigt · {later} verschoben · {skipped} übersprungen', weekTitle: 'Letzte 7 Tage', weekLabel: 'Pausen erledigt pro Tag', saved: 'Fertig, gespeichert.', off: 'Pausen sind aus. Deine Einstellungen bleiben gespeichert.', noneOn: 'Wähl mindestens eine Pause.', footer: 'Ich erinnere und zähle nur. Kein Medizinprodukt.' },
  it: { title: 'Pause attive', kicker: '// PAUSE ATTIVE', intro: 'Ogni tanto ti ricordo di allungarti, bere un bicchiere d’acqua, riposare gli occhi o fare due passi.', how: 'Anche a voce: «Capri, attiva le pause attive», «pause ogni 45 minuti», «quante pause ho fatto oggi?».', disclaimer: 'Ricordo e conto soltanto. Non è un dispositivo medico e non danno consigli sulla salute.', back: 'Indietro', swTitle: 'Stato', swOn: 'Accese', swOff: 'Spente', offText: 'Spente: quando le accendi, ogni tanto ti avviso per allungarti, bere o riposare gli occhi.', setTitle: 'Impostazioni', every: 'Ogni', minutes: 'min', down: '5 minuti in meno', up: '5 minuti in più', from: 'Dalle', to: 'Alle', kindsLabel: 'Cosa ti ricordo', kinds: { stretch: 'Allungarti', eyes: 'Riposare gli occhi', water: 'Bere acqua', posture: 'Postura', walk: 'Camminare 2 min' }, test: 'Prova ora', todayTitle: 'Oggi', todayText: '{done} fatte · {later} rimandate · {skipped} saltate', weekTitle: 'Ultimi 7 giorni', weekLabel: 'Pause fatte al giorno', saved: 'Fatto, salvata.', off: 'Pause spente. Le impostazioni restano salvate.', noneOn: 'Scegli almeno una pausa.', footer: 'Ricordo e conto soltanto. Non è un dispositivo medico.' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

let book = loadBook();
let shown = 0;
const notice = (text) => { $('#notice').textContent = text; };

function commit(next, msg = '') {
  book = next;
  saveBook(book);
  if (msg) notice(msg);
  render();
}

// on/off: turning on needs a kind and a window that runs; the first time, Capri says what the breaks are
function setOn(on) {
  const now = Date.now();
  if (!on) return commit({ ...book, on: false, next: 0 }, W.off);
  if (!anyKind(book)) return notice(lineNoKinds(lang));
  if (!windowOf(book)) return notice(lineBadWindow(lang));
  const nb = { ...book, on: true, next: nextDue({ ...book, on: true }, now) };
  let first = false;
  try { first = localStorage.getItem('capri.breaks.said') !== '1'; localStorage.setItem('capri.breaks.said', '1'); } catch { /* ignore */ }
  const args = { n: nb.everyMin, from: nb.from, to: nb.to };
  commit(nb, first ? lineExplain(lang, args) : lineOn(lang, args));
}

function restartClock(next) {
  return { ...next, next: next.on ? nextDue(next, Date.now()) : 0 };
}

// «Probar ahora»: one line in this page, never a notice on Capri's panel (the page has no panel)
function test() {
  const kind = pickKind(book, [], Date.now());
  if (!kind) return notice(anyKind(book) ? W.noneOn : lineNoKinds(lang));
  notice(lineFor(kind, lang, shown % 3));
  shown++;
}

// ---- render
function render() {
  const now = Date.now();
  $('#switch').setAttribute('aria-pressed', String(book.on));
  $('#switch').textContent = book.on ? W.swOn : W.swOff;
  const off = $('#offText');
  off.hidden = book.on;
  off.textContent = W.offText;

  $('#everyOut').textContent = `${book.everyMin} ${W.minutes}`;
  $('#everyDown').disabled = book.everyMin <= MIN_EVERY;
  $('#everyUp').disabled = book.everyMin >= MAX_EVERY;
  $('#fromIn').value = book.from;
  $('#toIn').value = book.to;

  $('#kinds').replaceChildren(...KINDS.map((k) => {
    const b = el('button', 'btn bk-kind');
    b.type = 'button';
    b.dataset.kind = k;
    const on = book.kinds[k] === true;
    b.setAttribute('aria-pressed', String(on));
    const ico = el('span', 'bk-ico');
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = ICON[k];
    b.append(ico, document.createTextNode(` ${W.kinds[k]}`));
    return b;
  }));

  const t = today(book, now);
  $('#todayCount').textContent = fill(W.todayText, { done: t.done, later: t.later, skipped: t.skipped });

  const counts = week(book, now);
  const max = Math.max(1, ...counts);
  const todayKey = new Date(now);
  $('#weekCols').setAttribute('aria-label', W.weekLabel);
  $('#weekCols').replaceChildren(...counts.map((c, i) => {
    const d = new Date(todayKey.getFullYear(), todayKey.getMonth(), todayKey.getDate() - (6 - i));
    const col = el('div', `bk-col${c === 0 ? ' zero' : ''}${i === 6 ? ' today' : ''}`);
    const bar = el('i');
    bar.style.height = `${Math.round((c / max) * 100)}%`;
    bar.setAttribute('aria-hidden', 'true');
    const lab = el('span');
    lab.textContent = `${d.toLocaleDateString(LOCALE, { weekday: 'narrow' })} ${c}`;
    col.append(bar, lab);
    return col;
  }));

  $('#test').disabled = !anyKind(book);
}

// ---- wiring
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#switch').addEventListener('click', () => setOn(!book.on));
$('#everyDown').addEventListener('click', () => commit(restartClock(setEvery(book, book.everyMin - EVERY_STEP))));
$('#everyUp').addEventListener('click', () => commit(restartClock(setEvery(book, book.everyMin + EVERY_STEP))));
const windowChanged = () => {
  const cand = setWindow(book, $('#fromIn').value, $('#toIn').value);
  if (!windowOf(cand)) {
    notice(lineBadWindow(lang));
    $('#fromIn').value = book.from;
    $('#toIn').value = book.to;
    return;
  }
  commit(restartClock(cand), W.saved);
};
$('#fromIn').addEventListener('change', windowChanged);
$('#toIn').addEventListener('change', windowChanged);
$('#kinds').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-kind]');
  if (!b) return;
  const k = b.dataset.kind;
  const kinds = { ...DEFAULT_KINDS, ...book.kinds, [k]: !(book.kinds[k] === true) };
  if (!Object.values(kinds).some((v) => v === true)) return notice(W.noneOn);
  commit({ ...book, kinds }, W.saved);
});
$('#test').addEventListener('click', test);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});

// the labels and the first paint
$('#title').textContent = W.title;
document.title = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#back').setAttribute('aria-label', W.back);
$('#swTitle').textContent = W.swTitle;
$('#setTitle').textContent = W.setTitle;
$('#everyLabel').textContent = `${W.every}…`;
$('#everyDown').textContent = '−';
$('#everyDown').setAttribute('aria-label', W.down);
$('#everyUp').textContent = '+';
$('#everyUp').setAttribute('aria-label', W.up);
$('#fromLabel').textContent = W.from;
$('#toLabel').textContent = W.to;
$('#kindsLabel').textContent = W.kindsLabel;
$('#test').textContent = W.test;
$('#todayTitle').textContent = W.todayTitle;
$('#weekTitle').textContent = W.weekTitle;
$('#footer').textContent = W.footer;
render();
