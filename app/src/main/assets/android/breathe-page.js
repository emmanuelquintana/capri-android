// Respirar juntas (1.18.0): the breathing page (breathe.html). Pick an exercise and a time, then follow the ring: it grows on the
// breath in and shrinks on the breath out, with the word and the seconds in text. Capri's calm face sits beside it. Optional: a soft
// vibration per phase (default on) and a very soft sine tone per phase (default off, WebAudio, no files). No text-to-speech.
// The tally (localStorage capri.breathe, the last 200 sessions) is only minutes: no streaks, no scores. Not sensitive: nothing
// personal is written here. With reduced motion the ring is replaced by a number and a bar that changes width.
// Test by hand: open the page from the app; run a short session (1 min) and stop it at 10 s (nothing is kept); run it to the end.
import { KINDS, EXERCISES, exercise, isKind, phaseAt, minutesOf, clampMinutes, MINUTE_OPTIONS, addSession, weekMinutes, MIN_SAVED_SEC } from './breathe-core.js';
import { loadBook, saveBook, PICK_KEY } from './breathe.js';
import { exerciseName } from './breathe-words.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const I18N = {
  es: { title: 'Respirar juntas', kicker: '// RESPIRAR JUNTAS', intro: 'Respiramos al ritmo de la pantalla: el círculo crece al inhalar y baja al exhalar. Tú solo sigue las palabras.', how: 'También por voz: «respiremos», «tengo ansiedad», «técnica 4-7-8».', disclaimer: 'Es una pausa para calmarte, no un tratamiento ni un consejo médico.', back: 'Volver', pickTitle: 'Elige un ejercicio', minTitle: 'Cuánto tiempo', optTitle: 'Opciones', haptic: 'Vibración suave: sí', hapticOff: 'Vibración suave: no', sound: 'Sonido suave: no', soundOn: 'Sonido suave: sí', start: 'Empezar', pause: 'Pausa', resume: 'Seguir', finish: 'Terminar', again: 'Otra vez', home: 'Volver', sessionTitle: 'Respiramos', ring: 'Círculo de respiración', remain: 'Quedan {t}', close: 'Bien hecho. Respiraste {n} {min} conmigo.', week: '{n} {min} juntas esta semana', noneYet: 'Aún no hemos respirado juntas. Cuando quieras, empezamos.', shortMsg: 'Vale, otra vez cuando quieras. (Si paras antes de 30 segundos no se guarda.)', cueIn: 'Inhala', cueHold: 'Sostén', cueOut: 'Exhala', cueUp: 'Sube los hombros', cueDrop: 'Suéltalos', guided: 'Sin contar: sigue las pistas a tu ritmo.', minOne: 'minuto', minMany: 'minutos', why_box: 'Calma la mente en cuatro tiempos iguales.', why_478: 'Ayuda a bajar el ritmo antes de dormir.', why_sigh: 'Alivio rápido: un minuto.', why_coherent: 'Ritmo parejo para concentrarte.', why_shoulders: 'Suelta la tensión del cuello y los hombros.' },
  en: { title: 'Breathe together', kicker: '// BREATHE TOGETHER', intro: 'We breathe to the screen’s rhythm: the circle grows as you breathe in and shrinks as you breathe out. Just follow the words.', how: 'By voice too: “let’s breathe”, “I have anxiety”, “4-7-8 technique”.', disclaimer: 'It’s a pause to calm down, not a treatment or medical advice.', back: 'Back', pickTitle: 'Pick an exercise', minTitle: 'How long', optTitle: 'Options', haptic: 'Gentle vibration: on', hapticOff: 'Gentle vibration: off', sound: 'Soft sound: off', soundOn: 'Soft sound: on', start: 'Start', pause: 'Pause', resume: 'Resume', finish: 'Finish', again: 'Again', home: 'Back', sessionTitle: 'Breathing', ring: 'Breathing circle', remain: '{t} left', close: 'Well done. You breathed {n} {min} with me.', week: '{n} {min} together this week', noneYet: 'We haven’t breathed together yet. Whenever you want, we start.', shortMsg: 'Okay, another time. (Stopping before 30 seconds doesn’t save it.)', cueIn: 'Breathe in', cueHold: 'Hold', cueOut: 'Breathe out', cueUp: 'Lift the shoulders', cueDrop: 'Let them drop', guided: 'No counting: follow the cues at your pace.', minOne: 'minute', minMany: 'minutes', why_box: 'Calms the mind in four equal beats.', why_478: 'Slows things down before sleep.', why_sigh: 'Quick relief: one minute.', why_coherent: 'An even rhythm to focus.', why_shoulders: 'Releases tension in the neck and shoulders.' },
  fr: { title: 'Respirer ensemble', kicker: '// RESPIRER ENSEMBLE', intro: 'On respire au rythme de l’écran : le cercle grandit quand tu inspires et se rétracte quand tu expires. Suis simplement les mots.', how: 'Aussi à la voix : « respirons », « j’ai de l’anxiété », « technique 4-7-8 ».', disclaimer: 'C’est une pause pour te calmer, pas un traitement ni un conseil médical.', back: 'Retour', pickTitle: 'Choisis un exercice', minTitle: 'Combien de temps', optTitle: 'Options', haptic: 'Vibration douce : oui', hapticOff: 'Vibration douce : non', sound: 'Son doux : non', soundOn: 'Son doux : oui', start: 'Commencer', pause: 'Pause', resume: 'Reprendre', finish: 'Terminer', again: 'Encore', home: 'Retour', sessionTitle: 'On respire', ring: 'Cercle de respiration', remain: 'Reste {t}', close: 'Bien joué. Tu as respiré {n} {min} avec moi.', week: '{n} {min} ensemble cette semaine', noneYet: 'On n’a pas encore respiré ensemble. Quand tu veux, on commence.', shortMsg: 'D’accord, une autre fois. (Arrêter avant 30 secondes ne l’enregistre pas.)', cueIn: 'Inspire', cueHold: 'Retiens', cueOut: 'Expire', cueUp: 'Monte les épaules', cueDrop: 'Relâche-les', guided: 'Sans compter : suis les repères à ton rythme.', minOne: 'minute', minMany: 'minutes', why_box: 'Apaise l’esprit en quatre temps égaux.', why_478: 'Ralentit avant de dormir.', why_sigh: 'Soulagement rapide : une minute.', why_coherent: 'Un rythme régulier pour te concentrer.', why_shoulders: 'Relâche les tensions du cou et des épaules.' },
  pt: { title: 'Respirar juntas', kicker: '// RESPIRAR JUNTAS', intro: 'Respiramos no ritmo da tela: o círculo cresce ao inspirar e diminui ao expirar. Você só segue as palavras.', how: 'Também por voz: «vamos respirar», «tenho ansiedade», «técnica 4-7-8».', disclaimer: 'É uma pausa para se acalmar, não um tratamento nem um conselho médico.', back: 'Voltar', pickTitle: 'Escolha um exercício', minTitle: 'Quanto tempo', optTitle: 'Opções', haptic: 'Vibração suave: sim', hapticOff: 'Vibração suave: não', sound: 'Som suave: não', soundOn: 'Som suave: sim', start: 'Começar', pause: 'Pausa', resume: 'Continuar', finish: 'Terminar', again: 'De novo', home: 'Voltar', sessionTitle: 'Respirando', ring: 'Círculo de respiração', remain: 'Faltam {t}', close: 'Muito bem. Você respirou {n} {min} comigo.', week: '{n} {min} juntas esta semana', noneYet: 'Ainda não respiramos juntas. Quando quiser, começamos.', shortMsg: 'Certo, outra vez. (Parar antes de 30 segundos não salva.)', cueIn: 'Inspire', cueHold: 'Segure', cueOut: 'Expire', cueUp: 'Levante os ombros', cueDrop: 'Solte', guided: 'Sem contar: siga as pistas no seu ritmo.', minOne: 'minuto', minMany: 'minutos', why_box: 'Acalma a mente em quatro tempos iguais.', why_478: 'Desacelera antes de dormir.', why_sigh: 'Alívio rápido: um minuto.', why_coherent: 'Ritmo constante para se concentrar.', why_shoulders: 'Solta a tensão do pescoço e dos ombros.' },
  ru: { title: 'Дышим вместе', kicker: '// ДЫШИМ ВМЕСТЕ', intro: 'Дышим в ритме экрана: круг растёт на вдохе и сжимается на выдохе. Просто следуй подсказкам.', how: 'Можно и голосом: «подышим», «у меня тревога», «техника 4-7-8».', disclaimer: 'Это пауза, чтобы успокоиться, а не лечение и не медицинский совет.', back: 'Назад', pickTitle: 'Выбери упражнение', minTitle: 'Сколько времени', optTitle: 'Настройки', haptic: 'Мягкая вибрация: да', hapticOff: 'Мягкая вибрация: нет', sound: 'Мягкий звук: нет', soundOn: 'Мягкий звук: да', start: 'Начать', pause: 'Пауза', resume: 'Продолжить', finish: 'Завершить', again: 'Ещё раз', home: 'Назад', sessionTitle: 'Дышим', ring: 'Круг дыхания', remain: 'Осталось {t}', close: 'Отлично. Ты подышала {n} {min} со мной.', week: 'Вместе за эту неделю: {n} {min}', noneYet: 'Мы ещё не дышали вместе. Когда захочешь, начнём.', shortMsg: 'Ладно, в другой раз. (Если остановить раньше 30 секунд, не сохранится.)', cueIn: 'Вдох', cueHold: 'Задержи', cueOut: 'Выдох', cueUp: 'Подними плечи', cueDrop: 'Опусти их', guided: 'Без счёта: следуй подсказкам в своём ритме.', minOne: 'мин', minMany: 'мин', why_box: 'Успокаивает ум четырьмя равными фазами.', why_478: 'Замедляет перед сном.', why_sigh: 'Быстрое облегчение: одна минута.', why_coherent: 'Ровный ритм для концентрации.', why_shoulders: 'Снимает напряжение в шее и плечах.' },
  vi: { title: 'Thở cùng nhau', kicker: '// THỞ CÙNG NHAU', intro: 'Mình thở theo nhịp màn hình: vòng tròn lớn lên khi hít vào và nhỏ lại khi thở ra. Bạn chỉ cần làm theo lời.', how: 'Cũng có thể nói: «hãy thở», «mình lo lắng», «kỹ thuật 4-7-8».', disclaimer: 'Đây là lúc nghỉ để bình tĩnh, không phải liệu pháp hay lời khuyên y tế.', back: 'Quay lại', pickTitle: 'Chọn một bài tập', minTitle: 'Bao lâu', optTitle: 'Tùy chọn', haptic: 'Rung nhẹ: bật', hapticOff: 'Rung nhẹ: tắt', sound: 'Âm thanh nhẹ: tắt', soundOn: 'Âm thanh nhẹ: bật', start: 'Bắt đầu', pause: 'Tạm dừng', resume: 'Tiếp tục', finish: 'Kết thúc', again: 'Làm lại', home: 'Quay lại', sessionTitle: 'Đang thở', ring: 'Vòng thở', remain: 'Còn {t}', close: 'Giỏi lắm. Bạn đã thở {n} {min} cùng mình.', week: 'Cùng nhau tuần này: {n} {min}', noneYet: 'Chúng mình chưa thở cùng nhau. Khi nào bạn muốn, mình bắt đầu.', shortMsg: 'Được, lần sau nhé. (Dừng trước 30 giây sẽ không được lưu.)', cueIn: 'Hít vào', cueHold: 'Giữ', cueOut: 'Thở ra', cueUp: 'Nhấc vai lên', cueDrop: 'Thả xuống', guided: 'Không đếm: làm theo gợi ý theo nhịp của bạn.', minOne: 'phút', minMany: 'phút', why_box: 'Làm dịu đầu óc bằng bốn nhịp đều.', why_478: 'Giúp chậm lại trước khi ngủ.', why_sigh: 'Nhẹ nhõm nhanh: một phút.', why_coherent: 'Nhịp đều để tập trung.', why_shoulders: 'Thả lỏng căng thẳng ở cổ và vai.' },
  ja: { title: '一緒に呼吸', kicker: '// 一緒に呼吸', intro: '画面のリズムで呼吸するよ。吸うと円が大きくなって、吐くと小さくなるよ。言葉に合わせてね。', how: '声でも話しかけてね：「一緒に深呼吸しよう」「不安があるの」「4-7-8の呼吸」。', disclaimer: '気持ちを落ち着けるための一休みで、治療や医療的なアドバイスではありません。', back: '戻る', pickTitle: '練習を選んでね', minTitle: '時間', optTitle: 'オプション', haptic: 'やさしい振動：オン', hapticOff: 'やさしい振動：オフ', sound: 'やさしい音：オフ', soundOn: 'やさしい音：オン', start: 'はじめる', pause: '一時停止', resume: '再開', finish: '終わる', again: 'もう一度', home: '戻る', sessionTitle: '呼吸中', ring: '呼吸のサークル', remain: 'あと{t}', close: 'よくできたね。{n}分、一緒に呼吸したよ。', week: '今週は一緒に{n}分', noneYet: 'まだ一緒に呼吸してないね。いつでもはじめよう。', shortMsg: 'うん、また今度ね。（30秒より前に止めると保存されないよ。）', cueIn: '吸って', cueHold: '止めて', cueOut: '吐いて', cueUp: '肩を上げて', cueDrop: '力を抜いて', guided: '数えなくていいよ。ヒントに合わせて自分のペースでね。', minOne: '分', minMany: '分', why_box: '同じ4拍で心を落ち着けるよ。', why_478: '寝る前にゆっくりにするよ。', why_sigh: 'すぐ楽になる、1分のやり方。', why_coherent: '一定のリズムで集中できるよ。', why_shoulders: '首と肩の緊張をゆるめるよ。' },
  de: { title: 'Gemeinsam atmen', kicker: '// GEMEINSAM ATMEN', intro: 'Wir atmen im Takt des Bildschirms: Der Kreis wächst beim Einatmen und wird beim Ausatmen kleiner. Folg einfach den Worten.', how: 'Auch per Sprache: „atmen wir“, „ich muss mich beruhigen“, „4-7-8-Technik“.', disclaimer: 'Das ist eine Pause zum Beruhigen, keine Behandlung und kein medizinischer Rat.', back: 'Zurück', pickTitle: 'Wähle eine Übung', minTitle: 'Wie lange', optTitle: 'Optionen', haptic: 'Sanfte Vibration: an', hapticOff: 'Sanfte Vibration: aus', sound: 'Leiser Ton: aus', soundOn: 'Leiser Ton: an', start: 'Starten', pause: 'Pause', resume: 'Weiter', finish: 'Beenden', again: 'Nochmal', home: 'Zurück', sessionTitle: 'Wir atmen', ring: 'Atemkreis', remain: 'Noch {t}', close: 'Gut gemacht. Du hast {n} {min} mit mir geatmet.', week: '{n} {min} gemeinsam diese Woche', noneYet: 'Wir haben noch nicht zusammen geatmet. Wann immer du willst, fangen wir an.', shortMsg: 'Okay, ein andermal. (Vor 30 Sekunden gestoppt wird nichts gespeichert.)', cueIn: 'Einatmen', cueHold: 'Halten', cueOut: 'Ausatmen', cueUp: 'Schultern hoch', cueDrop: 'Lass sie fallen', guided: 'Ohne Zählen: folge den Hinweisen in deinem Tempo.', minOne: 'Minute', minMany: 'Minuten', why_box: 'Beruhigt den Kopf in vier gleichen Takten.', why_478: 'Verlangsamt vor dem Schlafen.', why_sigh: 'Schnelle Erleichterung: eine Minute.', why_coherent: 'Ein gleichmäßiger Rhythmus zum Konzentrieren.', why_shoulders: 'Löst Spannung in Nacken und Schultern.' },
  it: { title: 'Respiriamo insieme', kicker: '// RESPIRIAMO INSIEME', intro: 'Respiriamo al ritmo dello schermo: il cerchio cresce quando inspiri e si restringe quando espiri. Segui solo le parole.', how: 'Anche a voce: «respiriamo», «ho ansia», «tecnica 4-7-8».', disclaimer: 'È una pausa per calmarti, non una terapia né un consiglio medico.', back: 'Indietro', pickTitle: 'Scegli un esercizio', minTitle: 'Quanto tempo', optTitle: 'Opzioni', haptic: 'Vibrazione leggera: sì', hapticOff: 'Vibrazione leggera: no', sound: 'Suono leggero: no', soundOn: 'Suono leggero: sì', start: 'Inizia', pause: 'Pausa', resume: 'Riprendi', finish: 'Termina', again: 'Ancora', home: 'Indietro', sessionTitle: 'Respiriamo', ring: 'Cerchio di respiro', remain: 'Mancano {t}', close: 'Bravissima. Hai respirato {n} {min} con me.', week: '{n} {min} insieme questa settimana', noneYet: 'Non abbiamo ancora respirato insieme. Quando vuoi, cominciamo.', shortMsg: 'Va bene, un’altra volta. (Se fermi prima di 30 secondi non si salva.)', cueIn: 'Inspira', cueHold: 'Trattieni', cueOut: 'Espira', cueUp: 'Alza le spalle', cueDrop: 'Lasciale andare', guided: 'Senza contare: segui le indicazioni al tuo ritmo.', minOne: 'minuto', minMany: 'minuti', why_box: 'Calma la mente in quattro tempi uguali.', why_478: 'Rallenta prima di dormire.', why_sigh: 'Sollievo rapido: un minuto.', why_coherent: 'Un ritmo costante per concentrarti.', why_shoulders: 'Scioglie la tensione di collo e spalle.' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const minWord = (n) => (n === 1 ? W.minOne : W.minMany);
const PREFS_KEY = 'capri.breathe.prefs';
const REDUCE = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const CUE = { in: W.cueIn, hold: W.cueHold, out: W.cueOut, up: W.cueUp, drop: W.cueDrop };

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#back').addEventListener('click', () => leave());
$('#pickTitle').textContent = W.pickTitle;
$('#minTitle').textContent = W.minTitle;
$('#optTitle').textContent = W.optTitle;
$('#start').textContent = W.start;
$('#sessionTitle').textContent = W.sessionTitle;
$('#ring').setAttribute('aria-label', W.ring);
$('#finishBtn').textContent = W.finish;
$('#again').textContent = W.again;
$('#home').textContent = W.home;
$('#home').addEventListener('click', () => leave());
$('#again').addEventListener('click', () => showChoose());
if (REDUCE) document.body.classList.add('calm');

// ---------- her preferences (on this phone only; the vibration is on by default, the sound is off) ----------
let prefs = { haptic: true, sound: false };
try {
  const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  if (typeof p.haptic === 'boolean') prefs.haptic = p.haptic;
  if (typeof p.sound === 'boolean') prefs.sound = p.sound;
} catch { /* no storage: the defaults */ }
const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* not kept */ } };
function paintPrefs() {
  const h = $('#hapticBtn');
  h.textContent = prefs.haptic ? W.haptic : W.hapticOff;
  h.setAttribute('aria-pressed', String(prefs.haptic));
  const s = $('#soundBtn');
  s.textContent = prefs.sound ? W.soundOn : W.sound;
  s.setAttribute('aria-pressed', String(prefs.sound));
}
$('#hapticBtn').addEventListener('click', () => { prefs.haptic = !prefs.haptic; savePrefs(); paintPrefs(); });
$('#soundBtn').addEventListener('click', () => { prefs.sound = !prefs.sound; savePrefs(); paintPrefs(); });
paintPrefs();

// ---------- the choice: an exercise and a time ----------
let kind = 'box';
let minutes;
try {
  // the exercise the voice named (breathe.js stores it for this page, read once)
  const pick = sessionStorage.getItem(PICK_KEY);
  sessionStorage.removeItem(PICK_KEY);
  if (isKind(pick)) kind = pick;
} catch { /* no session storage: the default */ }
minutes = EXERCISES[kind].defMin;

const notice = (text) => { $('#notice').textContent = text; };
const patternText = (ex) => ex.pattern.map((p) => p.sec).join(' · ');

function renderChoice() {
  const cards = $('#kinds');
  cards.replaceChildren();
  for (const k of KINDS) {
    const ex = exercise(k);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bbtn card';
    b.setAttribute('aria-pressed', String(k === kind));
    const name = document.createElement('span'); name.className = 'cname'; name.textContent = exerciseName(k, lang);
    const why = document.createElement('span'); why.className = 'cwhy'; why.textContent = W['why_' + k];
    const pat = document.createElement('span'); pat.className = 'cpat'; pat.textContent = patternText(ex);
    b.append(name, why, pat);
    b.addEventListener('click', () => { kind = k; minutes = ex.defMin; renderChoice(); });
    cards.append(b);
  }
  const mins = $('#mins');
  mins.replaceChildren();
  for (const m of MINUTE_OPTIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bbtn';
    b.textContent = `${m} ${minWord(m)}`;
    b.setAttribute('aria-pressed', String(m === minutes));
    b.addEventListener('click', () => { minutes = clampMinutes(m, minutes); renderChoice(); });
    mins.append(b);
  }
}

function showChoose() {
  stopLoop();
  $('#choose').classList.remove('hidden');
  $('#session').classList.add('hidden');
  $('#done').classList.add('hidden');
  renderChoice();
  const wk = weekMinutes(loadBook(), Date.now());
  $('#weekline').textContent = wk > 0 ? fill(W.week, { n: wk, min: minWord(wk) }) : W.noneYet;
  notice('');
}

// ---------- the session ----------
let S = null; // { ex, kind, total, acc, segAt, paused, idx, cycle, scale, from, to, raf, ctx, guided }
const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, p)));
const mmss = (sec) => {
  const r = Math.max(0, Math.ceil(sec));
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
};
const elapsed = (now = Date.now()) => S.acc + (S.paused ? 0 : (now - S.segAt) / 1000);

function startSession() {
  const ex = exercise(kind);
  if (!ex) return;
  // the sound needs a user gesture to start: the context is made here, on the Start tap
  let ctx = null;
  if (prefs.sound) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { ctx = new AC(); ctx.resume?.(); }
    } catch { ctx = null; }
  }
  S = { ex, kind, total: minutes * 60, acc: 0, segAt: Date.now(), paused: false, idx: -1, cycle: -1, scale: 0.55, from: 0.55, to: 0.55, raf: 0, ctx, guided: ex.guided };
  $('#choose').classList.add('hidden');
  $('#done').classList.add('hidden');
  $('#session').classList.remove('hidden');
  $('#pauseBtn').textContent = W.pause;
  $('#pauseBtn').setAttribute('aria-pressed', 'false');
  $('#ring').style.transform = 'scale(0.55)';
  $('#ring').style.opacity = '0.6';
  $('#totalBar').style.width = '0%';
  $('#phaseBar').style.width = '0%';
  notice(ex.guided ? W.guided : '');
  loop();
}

function loop() {
  cancelAnimationFrame(S.raf);
  S.raf = requestAnimationFrame(frame);
}
function stopLoop() {
  if (S) cancelAnimationFrame(S.raf);
}

function frame() {
  if (!S || S.paused) return;
  const t = elapsed();
  if (t >= S.total) { finish(true); return; }
  const ph = phaseAt(S.ex.pattern, t);
  if (ph) {
    if (ph.index !== S.idx || ph.cycle !== S.cycle) enterPhase(ph);
    if (ph.ph === 'in' || ph.ph === 'out') {
      // the ring moves between its two sizes over the phase; hold keeps the size it reached
      S.scale = S.from + (S.to - S.from) * ease(ph.progress);
      if (!REDUCE) {
        const ring = $('#ring');
        ring.style.transform = `scale(${S.scale.toFixed(3)})`;
        ring.style.opacity = (0.6 + 0.4 * ((S.scale - 0.55) / 0.45)).toFixed(3);
      }
    }
    if (!S.guided) $('#count').textContent = String(Math.ceil(ph.left));
    $('#phaseBar').style.width = `${(ph.progress * 100).toFixed(1)}%`;
  }
  $('#totalBar').style.width = `${Math.min(100, (t / S.total) * 100).toFixed(2)}%`;
  $('#remain').textContent = fill(W.remain, { t: mmss(S.total - t) });
  S.raf = requestAnimationFrame(frame);
}

function enterPhase(ph) {
  S.idx = ph.index;
  S.cycle = ph.cycle;
  $('#cue').textContent = CUE[ph.cue] || CUE[ph.ph] || '';
  if (ph.ph === 'in' || ph.ph === 'out') {
    S.from = S.scale;
    S.to = ph.ph === 'in' ? 1 : 0.55;
  }
  if (!REDUCE && prefs.haptic && ph.ph !== 'hold') {
    try { navigator.vibrate?.(ph.ph === 'in' ? 20 : 35); } catch { /* no vibration here */ }
  }
  if (S.ctx && prefs.sound) tone(S.ctx, ph.ph);
}

// a very soft sine per phase: 0.04 gain with 300 ms fades, no file
function tone(ctx, ph) {
  try {
    const f = ph === 'in' ? 392 : ph === 'hold' ? 330 : 262;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.04, t0 + 0.3);
    g.gain.setValueAtTime(0.04, t0 + 0.9);
    g.gain.linearRampToValueAtTime(0, t0 + 1.2);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + 1.25);
  } catch { /* no audio here: the session goes on silently */ }
}

function pauseToggle() {
  if (!S) return;
  if (S.paused) {
    S.paused = false;
    S.segAt = Date.now();
    $('#pauseBtn').textContent = W.pause;
    $('#pauseBtn').setAttribute('aria-pressed', 'false');
    loop();
  } else {
    S.acc = elapsed();
    S.paused = true;
    stopLoop();
    $('#pauseBtn').textContent = W.resume;
    $('#pauseBtn').setAttribute('aria-pressed', 'true');
  }
}
$('#pauseBtn').addEventListener('click', pauseToggle);
$('#finishBtn').addEventListener('click', () => finish(false));
$('#start').addEventListener('click', startSession);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && S && !S.paused) pauseToggle();
});

/** Ends the session: a finished one is kept; one stopped early is kept only from 30 seconds on. */
function finish(completed, leaving = false) {
  if (!S) return;
  const t = Math.min(S.total, elapsed());
  stopLoop();
  try { S.ctx?.close?.(); } catch { /* already closed */ }
  const kept = t >= MIN_SAVED_SEC;
  if (kept) {
    const book = addSession(loadBook(), { at: Date.now(), kind: S.kind, sec: Math.round(t) }, Date.now());
    saveBook(book);
  }
  S = null;
  if (leaving) { bridgeDone(); return; }
  if (!completed && !kept) { showChoose(); notice(W.shortMsg); return; }
  showDone(t);
}

function showDone(t) {
  $('#session').classList.add('hidden');
  $('#choose').classList.add('hidden');
  $('#done').classList.remove('hidden');
  const n = minutesOf(t);
  $('#closeLine').textContent = fill(W.close, { n, min: minWord(n) });
  const wk = weekMinutes(loadBook(), Date.now());
  $('#doneWeek').textContent = fill(W.week, { n: wk, min: minWord(wk) });
}

function bridgeDone() {
  try { if (bridge?.done) bridge.done(); else history.back(); } catch { /* nothing to go back to */ }
}
function leave() {
  if (S) { finish(false, true); return; }
  bridgeDone();
}

renderChoice();
const wk0 = weekMinutes(loadBook(), Date.now());
$('#weekline').textContent = wk0 > 0 ? fill(W.week, { n: wk0, min: minWord(wk0) }) : W.noneYet;
