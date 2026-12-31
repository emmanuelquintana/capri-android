// (1.18) The page of «Cuentos para dormir» (stories.html): pick a theme, a length and a sleep timer, then «Contar cuento». The
// story is shown in a dim, large reading view with the current sentence lit, and it can go to a near-black «Pantalla apagada»
// while Capri keeps reading. Play, pause and stop; save the stories you like (max 10) and replay them later with no AI.
// The page never talks to the voice itself: it writes a command to localStorage (capri.stories.cmd) that stories.js reads, and
// it reads what is happening (capri.stories.now). The saved stories are kept in capri.stories, on this device only.
// Privacy: nothing about you goes into the page except your theme and length choices. Stories are never sent anywhere from here.
// Test by hand: open the page, pick «sorpréndeme», tap «Contar cuento», try pause, dim, stop, save and replay.
import { THEMES, LENGTHS, TIMERS, MAX_SAVED, readBook, addSaved, removeSaved, flatten, timeLeft } from './stories-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
// the keys the runtime (stories.js) reads; written here, never imported (stories.js loads the native bridge)
const KEY = 'capri.stories';
const NOW_KEY = 'capri.stories.now';
const CMD_KEY = 'capri.stories.cmd';
const POLL_MS = 500;
const ARM_MS = 4000;

const I18N = {
  es: { title: 'Cuentos para dormir', kicker: '// ANTES DE DORMIR', intro: 'Invento un cuento suave y te lo leo con mi voz. Luego me apago sola.', how: 'También por voz: «Capri, cuéntame un cuento para dormir» o «léeme un cuento de dragones». Para parar: «ya no».', disclaimer: 'Los cuentos son inventados. No se guarda nada de tu diario ni de tu ánimo, y el cuento no sale del teléfono salvo para pedírmelo a mi IA.', themeLabel: 'Tema', lengthLabel: 'Largo', timerLabel: 'Apagarme', lengths: { short: 'Corto', medium: 'Medio', long: 'Largo' }, timers: { 15: '15 min', 30: '30 min', 45: '45 min', 0: 'Al terminar' }, go: 'Contar cuento', aiNote: 'Si mi IA no contesta, leo uno de los cuentos guardados en el teléfono.', making: 'Preparando el cuento…', reading: 'Leyendo', paused: 'En pausa', stopped: 'Parado.', done: 'Fin. Buenas noches.', offline: 'Sin IA ahora: es un cuento guardado en el teléfono.', left: 'Quedan {t}', pause: 'Pausa', resume: 'Seguir', stop: 'Parar', dimOn: 'Pantalla apagada', dimHint: 'Pantalla apagada. La lectura sigue. Toca para encenderla.', save: 'Guardar este cuento', saved: 'Guardado', savedTitle: 'Tus cuentos guardados', savedEmpty: 'Todavía no tienes cuentos guardados. Guarda uno cuando te guste y lo tendrás aquí.', listen: 'Escuchar', del: 'Borrar', delAsk: '¿Seguro? Toca otra vez', deleted: 'Cuento borrado.', full: 'Ya tienes {n} cuentos guardados. Borra uno para guardar otro.', savedNote: 'Guardado en tus cuentos.', empty: 'Elige un tema y toca «Contar cuento».', back: 'Volver', footer: 'Los cuentos se quedan en este teléfono. Ajusta el volumen de Capri como siempre.', playTitle: 'Cuento', sentence: 'Frase' },
  en: { title: 'Bedtime stories', kicker: '// BEFORE SLEEP', intro: 'I make up a gentle story and read it to you in my voice. Then I switch myself off.', how: 'By voice too: “Capri, tell me a bedtime story” or “read me a dragon story”. To stop: “stop the story”.', disclaimer: 'The stories are made up. Nothing from your diary or your mood is used, and the story only leaves the phone to ask my AI for it.', themeLabel: 'Theme', lengthLabel: 'Length', timerLabel: 'Switch off', lengths: { short: 'Short', medium: 'Medium', long: 'Long' }, timers: { 15: '15 min', 30: '30 min', 45: '45 min', 0: 'When it ends' }, go: 'Tell the story', aiNote: 'If my AI doesn’t answer, I read one of the stories saved on the phone.', making: 'Making the story…', reading: 'Reading', paused: 'Paused', stopped: 'Stopped.', done: 'The end. Good night.', offline: 'No AI right now: this is a story saved on the phone.', left: '{t} left', pause: 'Pause', resume: 'Continue', stop: 'Stop', dimOn: 'Screen off', dimHint: 'Screen off. The reading goes on. Tap to turn it on.', save: 'Save this story', saved: 'Saved', savedTitle: 'Your saved stories', savedEmpty: 'You have no saved stories yet. Save one you like and it will be here.', listen: 'Listen', del: 'Delete', delAsk: 'Sure? Tap again', deleted: 'Story deleted.', full: 'You already have {n} saved stories. Delete one to save another.', savedNote: 'Saved to your stories.', empty: 'Pick a theme and tap “Tell the story”.', back: 'Back', footer: 'The stories stay on this phone. Adjust Capri’s volume as usual.', playTitle: 'Story', sentence: 'Sentence' },
  fr: { title: 'Histoires pour dormir', kicker: '// AVANT DE DORMIR', intro: 'J’invente une histoire douce et je te la lis de ma voix. Ensuite je m’éteins toute seule.', how: 'Aussi à la voix : « Capri, raconte-moi une histoire pour dormir » ou « lis-moi une histoire de dragons ». Pour arrêter : « ça suffit ».', disclaimer: 'Les histoires sont inventées. Rien de ton journal ni de ton humeur n’est utilisé, et l’histoire ne quitte le téléphone que pour demander à mon IA.', themeLabel: 'Thème', lengthLabel: 'Longueur', timerLabel: 'M’éteindre', lengths: { short: 'Courte', medium: 'Moyenne', long: 'Longue' }, timers: { 15: '15 min', 30: '30 min', 45: '45 min', 0: 'À la fin' }, go: 'Raconter l’histoire', aiNote: 'Si mon IA ne répond pas, je lis une histoire enregistrée sur le téléphone.', making: 'Je prépare l’histoire…', reading: 'Lecture', paused: 'En pause', stopped: 'Arrêtée.', done: 'Fin. Bonne nuit.', offline: 'Pas d’IA pour l’instant : c’est une histoire enregistrée sur le téléphone.', left: 'Reste {t}', pause: 'Pause', resume: 'Reprendre', stop: 'Arrêter', dimOn: 'Écran éteint', dimHint: 'Écran éteint. La lecture continue. Touche pour le rallumer.', save: 'Garder cette histoire', saved: 'Gardée', savedTitle: 'Tes histoires gardées', savedEmpty: 'Tu n’as pas encore d’histoire gardée. Garde celle que tu aimes, elle sera ici.', listen: 'Écouter', del: 'Supprimer', delAsk: 'Sûr ? Touche encore', deleted: 'Histoire supprimée.', full: 'Tu as déjà {n} histoires gardées. Supprimes-en une pour en garder une autre.', savedNote: 'Gardée dans tes histoires.', empty: 'Choisis un thème et touche « Raconter l’histoire ».', back: 'Retour', footer: 'Les histoires restent sur ce téléphone. Règle le volume de Capri comme d’habitude.', playTitle: 'Histoire', sentence: 'Phrase' },
  pt: { title: 'Contos para dormir', kicker: '// ANTES DE DORMIR', intro: 'Invento um conto suave e leio para você com a minha voz. Depois eu me desligo sozinha.', how: 'Também por voz: «Capri, conta uma história para dormir» ou «lê um conto de dragões». Para parar: «chega».', disclaimer: 'Os contos são inventados. Nada do seu diário ou do seu ânimo é usado, e o conto só sai do celular para pedir à minha IA.', themeLabel: 'Tema', lengthLabel: 'Tamanho', timerLabel: 'Desligar-me', lengths: { short: 'Curto', medium: 'Médio', long: 'Longo' }, timers: { 15: '15 min', 30: '30 min', 45: '45 min', 0: 'Ao terminar' }, go: 'Contar conto', aiNote: 'Se a minha IA não responder, leio um dos contos guardados no celular.', making: 'Preparando o conto…', reading: 'Lendo', paused: 'Em pausa', stopped: 'Parado.', done: 'Fim. Boa noite.', offline: 'Sem IA agora: é um conto guardado no celular.', left: 'Faltam {t}', pause: 'Pausa', resume: 'Continuar', stop: 'Parar', dimOn: 'Tela apagada', dimHint: 'Tela apagada. A leitura continua. Toque para acender.', save: 'Guardar este conto', saved: 'Guardado', savedTitle: 'Seus contos guardados', savedEmpty: 'Você ainda não tem contos guardados. Guarde um de que gostar e ele aparece aqui.', listen: 'Ouvir', del: 'Apagar', delAsk: 'Tem certeza? Toque de novo', deleted: 'Conto apagado.', full: 'Você já tem {n} contos guardados. Apague um para guardar outro.', savedNote: 'Guardado nos seus contos.', empty: 'Escolha um tema e toque em «Contar conto».', back: 'Voltar', footer: 'Os contos ficam neste celular. Ajuste o volume da Capri como sempre.', playTitle: 'Conto', sentence: 'Frase' },
  ru: { title: 'Сказки на ночь', kicker: '// ПЕРЕД СНОМ', intro: 'Я придумываю мягкую сказку и читаю её тебе своим голосом. Потом сама выключаюсь.', how: 'Можно и голосом: «Капри, расскажи сказку на ночь» или «почитай сказку про драконов». Чтобы остановить: «хватит».', disclaimer: 'Сказки придуманные. Ничего из твоего дневника или настроения не используется, и сказка покидает телефон только когда я прошу мою ИИ.', themeLabel: 'Тема', lengthLabel: 'Длина', timerLabel: 'Выключить меня', lengths: { short: 'Короткая', medium: 'Средняя', long: 'Длинная' }, timers: { 15: '15 мин', 30: '30 мин', 45: '45 мин', 0: 'По окончании' }, go: 'Рассказать сказку', aiNote: 'Если моя ИИ не отвечает, я читаю одну из сказок, сохранённых в телефоне.', making: 'Придумываю сказку…', reading: 'Читаю', paused: 'На паузе', stopped: 'Остановлено.', done: 'Конец. Спокойной ночи.', offline: 'Сейчас без ИИ: это сказка, сохранённая в телефоне.', left: 'Осталось {t}', pause: 'Пауза', resume: 'Дальше', stop: 'Стоп', dimOn: 'Экран погашен', dimHint: 'Экран погашен. Чтение продолжается. Нажми, чтобы включить.', save: 'Сохранить сказку', saved: 'Сохранено', savedTitle: 'Твои сохранённые сказки', savedEmpty: 'Пока нет сохранённых сказок. Сохрани понравившуюся, и она будет здесь.', listen: 'Слушать', del: 'Удалить', delAsk: 'Точно? Нажми ещё раз', deleted: 'Сказка удалена.', full: 'Уже 10 сохранённых сказок. Удали одну, чтобы сохранить другую.', savedNote: 'Сохранено в твоих сказках.', empty: 'Выбери тему и нажми «Рассказать сказку».', back: 'Назад', footer: 'Сказки остаются на этом телефоне. Громкость Капри настраивай как обычно.', playTitle: 'Сказка', sentence: 'Фраза' },
  vi: { title: 'Chuyện ru ngủ', kicker: '// TRƯỚC GIỜ NGỦ', intro: 'Mình tự nghĩ một câu chuyện nhẹ nhàng và đọc cho bạn nghe bằng giọng của mình. Rồi mình tự tắt.', how: 'Cũng có thể nói: «Capri, kể chuyện ru ngủ cho mình» hoặc «đọc cho mình chuyện về rồng». Để dừng: «thôi».', disclaimer: 'Các chuyện đều do mình nghĩ ra. Không dùng gì từ nhật ký hay tâm trạng của bạn, và chuyện chỉ rời điện thoại khi hỏi AI của mình.', themeLabel: 'Chủ đề', lengthLabel: 'Độ dài', timerLabel: 'Tự tắt', lengths: { short: 'Ngắn', medium: 'Vừa', long: 'Dài' }, timers: { 15: '15 phút', 30: '30 phút', 45: '45 phút', 0: 'Khi hết chuyện' }, go: 'Kể chuyện', aiNote: 'Nếu AI của mình không trả lời, mình đọc một chuyện đã lưu trong điện thoại.', making: 'Đang chuẩn bị chuyện…', reading: 'Đang đọc', paused: 'Đang tạm dừng', stopped: 'Đã dừng.', done: 'Hết chuyện. Chúc ngủ ngon.', offline: 'Hiện không có AI: đây là chuyện đã lưu trong điện thoại.', left: 'Còn {t}', pause: 'Tạm dừng', resume: 'Tiếp tục', stop: 'Dừng', dimOn: 'Tắt màn hình', dimHint: 'Màn hình đã tắt. Vẫn đọc tiếp. Chạm để bật lại.', save: 'Lưu chuyện này', saved: 'Đã lưu', savedTitle: 'Các chuyện đã lưu', savedEmpty: 'Bạn chưa lưu chuyện nào. Lưu chuyện bạn thích và nó sẽ hiện ở đây.', listen: 'Nghe', del: 'Xoá', delAsk: 'Chắc chưa? Chạm lần nữa', deleted: 'Đã xoá chuyện.', full: 'Bạn đã lưu {n} chuyện rồi. Xoá một chuyện để lưu chuyện khác.', savedNote: 'Đã lưu vào các chuyện của bạn.', empty: 'Chọn một chủ đề rồi chạm «Kể chuyện».', back: 'Quay lại', footer: 'Các chuyện ở lại trên điện thoại này. Chỉnh âm lượng của Capri như thường lệ.', playTitle: 'Chuyện', sentence: 'Câu' },
  ja: { title: '寝る前のお話', kicker: '// おやすみ前に', intro: 'やさしいお話を考えて、私の声で読んであげるね。終わったら自分で消えるよ。', how: '声でも話しかけてね：「Capri、寝る前のお話して」「ドラゴンのお話を読んで」。止めるときは「もういい」。', disclaimer: 'お話は私が考えたものだよ。日記や気分の記録は使わないし、お話は私のAIに頼むときだけ端末の外に出るよ。', themeLabel: 'テーマ', lengthLabel: '長さ', timerLabel: '自動で消える', lengths: { short: '短め', medium: '普通', long: '長め' }, timers: { 15: '15分', 30: '30分', 45: '45分', 0: '終わったら' }, go: 'お話をする', aiNote: 'AIが答えないときは、端末に保存したお話を読むね。', making: 'お話を考えているよ…', reading: '読んでいるよ', paused: '一時停止中', stopped: '止めたよ。', done: 'おしまい。おやすみ。', offline: '今はAIなし：端末に保存したお話だよ。', left: 'あと {t}', pause: '一時停止', resume: '続ける', stop: '止める', dimOn: '画面を暗くする', dimHint: '画面は暗いままだよ。読み聞かせは続くよ。タップで戻すね。', save: 'このお話を保存', saved: '保存したよ', savedTitle: '保存したお話', savedEmpty: 'まだ保存したお話がないよ。気に入ったものを保存すると、ここに並ぶよ。', listen: '聞く', del: '消す', delAsk: 'いい？もう一度タップ', deleted: 'お話を消したよ。', full: '保存したお話がもう {n} 個あるよ。1つ消してから保存してね。', savedNote: 'お話の一覧に保存したよ。', empty: 'テーマを選んで「お話をする」をタップしてね。', back: '戻る', footer: 'お話はこの端末に残るよ。Capriの音量はいつもどおり調整してね。', playTitle: 'お話', sentence: '文' },
  de: { title: 'Gute-Nacht-Geschichten', kicker: '// VOR DEM SCHLAFEN', intro: 'Ich erfinde eine sanfte Geschichte und lese sie dir mit meiner Stimme vor. Danach schalte ich mich selbst ab.', how: 'Auch per Sprache: „Capri, erzähl mir eine Gute-Nacht-Geschichte“ oder „lies mir eine Drachengeschichte vor“. Zum Stoppen: „genug“.', disclaimer: 'Die Geschichten sind erfunden. Nichts aus deinem Tagebuch oder deiner Stimmung wird verwendet, und die Geschichte verlässt das Telefon nur, wenn ich meine KI danach frage.', themeLabel: 'Thema', lengthLabel: 'Länge', timerLabel: 'Abschalten', lengths: { short: 'Kurz', medium: 'Mittel', long: 'Lang' }, timers: { 15: '15 Min', 30: '30 Min', 45: '45 Min', 0: 'Am Ende' }, go: 'Geschichte erzählen', aiNote: 'Antwortet meine KI nicht, lese ich eine der Geschichten vor, die auf dem Telefon gespeichert sind.', making: 'Ich denke mir die Geschichte aus…', reading: 'Lese vor', paused: 'Pausiert', stopped: 'Gestoppt.', done: 'Ende. Gute Nacht.', offline: 'Gerade keine KI: das ist eine Geschichte, die auf dem Telefon gespeichert ist.', left: 'Noch {t}', pause: 'Pause', resume: 'Weiter', stop: 'Stopp', dimOn: 'Bildschirm aus', dimHint: 'Bildschirm aus. Das Vorlesen geht weiter. Tippen, um ihn wieder einzuschalten.', save: 'Diese Geschichte speichern', saved: 'Gespeichert', savedTitle: 'Deine gespeicherten Geschichten', savedEmpty: 'Du hast noch keine gespeicherte Geschichte. Speichere eine, die dir gefällt, dann erscheint sie hier.', listen: 'Anhören', del: 'Löschen', delAsk: 'Sicher? Noch einmal tippen', deleted: 'Geschichte gelöscht.', full: 'Du hast schon {n} gespeicherte Geschichten. Lösche eine, um eine andere zu speichern.', savedNote: 'In deinen Geschichten gespeichert.', empty: 'Wähle ein Thema und tippe auf „Geschichte erzählen“.', back: 'Zurück', footer: 'Die Geschichten bleiben auf diesem Telefon. Stell Capris Lautstärke wie gewohnt ein.', playTitle: 'Geschichte', sentence: 'Satz' },
  it: { title: 'Storie della buonanotte', kicker: '// PRIMA DI DORMIRE', intro: 'Invento una storia dolce e te la leggo con la mia voce. Poi mi spengo da sola.', how: 'Anche a voce: «Capri, raccontami una storia della buonanotte» o «leggimi una storia di draghi». Per fermare: «basta».', disclaimer: 'Le storie sono inventate. Non si usa nulla del tuo diario o del tuo umore, e la storia esce dal telefono solo quando chiedo alla mia IA.', themeLabel: 'Tema', lengthLabel: 'Lunghezza', timerLabel: 'Spegnimi', lengths: { short: 'Corta', medium: 'Media', long: 'Lunga' }, timers: { 15: '15 min', 30: '30 min', 45: '45 min', 0: 'Alla fine' }, go: 'Racconta la storia', aiNote: 'Se la mia IA non risponde, leggo una delle storie salvate sul telefono.', making: 'Preparo la storia…', reading: 'Sto leggendo', paused: 'In pausa', stopped: 'Fermata.', done: 'Fine. Buonanotte.', offline: 'Niente IA adesso: è una storia salvata sul telefono.', left: 'Mancano {t}', pause: 'Pausa', resume: 'Continua', stop: 'Ferma', dimOn: 'Schermo spento', dimHint: 'Schermo spento. La lettura continua. Tocca per riaccenderlo.', save: 'Salva questa storia', saved: 'Salvata', savedTitle: 'Le tue storie salvate', savedEmpty: 'Non hai ancora storie salvate. Salvane una che ti piace e sarà qui.', listen: 'Ascolta', del: 'Elimina', delAsk: 'Sicura? Tocca ancora', deleted: 'Storia eliminata.', full: 'Hai già {n} storie salvate. Eliminane una per salvarne un’altra.', savedNote: 'Salvata nelle tue storie.', empty: 'Scegli un tema e tocca «Racconta la storia».', back: 'Indietro', footer: 'Le storie restano su questo telefono. Regola il volume di Capri come sempre.', playTitle: 'Storia', sentence: 'Frase' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const REDUCED = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const themeLabel = (key) => THEMES.find((t) => t.key === key)?.label?.[lang] || '';

document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#themeLabel').textContent = W.themeLabel;
$('#lengthLabel').textContent = W.lengthLabel;
$('#timerLabel').textContent = W.timerLabel;
$('#go').textContent = W.go;
$('#aiNote').textContent = W.aiNote;
$('#playTitle').textContent = W.playTitle;
$('#dimOn').textContent = W.dimOn;
$('#dimHint').textContent = W.dimHint;
$('#savedTitle').textContent = W.savedTitle;
$('#savedEmpty').textContent = W.savedEmpty;
$('#footer').textContent = W.footer;
$('#back').setAttribute('aria-label', W.back);
$('#reader').setAttribute('aria-label', W.playTitle);

// ---- storage: the runtime's keys, read and written here (localStorage is the only link)
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* nothing to remove */ } },
};
const command = (c) => store.set(CMD_KEY, JSON.stringify({ ...c, at: Date.now() }));
const nowState = () => { try { return JSON.parse(store.get(NOW_KEY) || '{}') || {}; } catch { return {}; } };
let book = readBook(store.get(KEY) || '');

// ---- notice line
let noticeTimer = null;
function notice(text) {
  $('#notice').textContent = text;
  clearTimeout(noticeTimer);
  if (text) noticeTimer = setTimeout(() => { $('#notice').textContent = ''; }, 6000);
}

// ---- pick: theme, length, timer (pressed state, 44px buttons)
const pick = { theme: 'surprise', length: 'medium', timer: 0 };
function choiceButton(label, onPress, selected) {
  const b = el('button', 'sbtn');
  b.type = 'button';
  b.textContent = label;
  b.setAttribute('aria-pressed', String(selected));
  b.addEventListener('click', onPress);
  return b;
}
function renderPick() {
  const themes = $('#themes');
  themes.replaceChildren(...THEMES.map((t) => choiceButton(t.label[lang] || t.label.en, () => { pick.theme = t.key; renderPick(); }, pick.theme === t.key)));
  const lengths = $('#lengths');
  lengths.replaceChildren(...Object.keys(LENGTHS).map((k) => choiceButton(W.lengths[k], () => { pick.length = k; renderPick(); }, pick.length === k)));
  const timers = $('#timers');
  timers.replaceChildren(...TIMERS.map((m) => choiceButton(W.timers[m], () => { pick.timer = m; renderPick(); }, pick.timer === m)));
}
$('#go').addEventListener('click', () => {
  command({ op: 'start', theme: pick.theme, length: pick.length, timer: pick.timer });
  notice(W.making);
  show();
});

// ---- the reading view: one line per sentence, the current one lit; built from the same units the runtime reads
let shown = { key: '', units: [] };
function renderReader(st) {
  const paragraphs = Array.isArray(st.paragraphs) ? st.paragraphs : [];
  const key = `${st.id || ''}|${paragraphs.length}|${paragraphs[0]?.[0] || ''}`;
  if (key === shown.key) return;
  shown = { key, units: flatten(paragraphs) };
  const reader = $('#reader');
  reader.replaceChildren();
  if (st.title) { const t = el('span', 'title'); t.textContent = st.title; reader.append(t); }
  let p = el('p');
  shown.units.forEach((u, i) => {
    const s = el('span');
    s.textContent = `${u.text} `;
    s.dataset.i = String(i);
    p.append(s);
    if (u.endsPara) { reader.append(p); p = el('p'); }
  });
  if (p.childNodes.length) reader.append(p);
}
function lightSentence(idx) {
  const spans = $('#reader').querySelectorAll('span[data-i]');
  let target = null;
  spans.forEach((s) => {
    const on = Number(s.dataset.i) === idx;
    s.classList.toggle('on', on);
    if (on) target = s;
  });
  if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
}

// ---- the status line and the buttons, from what the runtime writes
const STATUS = { making: 1, reading: 1, paused: 1, stopped: 1, done: 1 };
function statusText(st) {
  const s = STATUS[st.status] ? st.status : '';
  const parts = [];
  if (s === 'making') parts.push(W.making);
  else if (s === 'reading') parts.push(`${W.reading} · ${W.sentence} ${Math.min((st.idx || 0) + 1, st.total || 0)}/${st.total || 0}`);
  else if (s === 'paused') parts.push(W.paused);
  else if (s === 'stopped') parts.push(W.stopped);
  else if (s === 'done') parts.push(W.done);
  if (st.saved && (s === 'making' || s === 'reading' || s === 'paused')) parts.push(W.offline);
  if (st.endAt && (s === 'reading' || s === 'paused')) parts.push(fill(W.left, { t: timeLeft(Date.now(), st.endAt) }));
  return parts.join(' · ');
}
function showPlay(st) {
  const active = ['making', 'reading', 'paused'].includes(st.status);
  const hasStory = Array.isArray(st.paragraphs) && st.paragraphs.length > 0;
  $('#playBox').hidden = !(active || hasStory);
  if (!$('#playBox').hidden) {
    $('#status').textContent = statusText(st);
    const toggle = $('#toggle');
    toggle.textContent = st.status === 'paused' ? W.resume : W.pause;
    toggle.disabled = !(st.status === 'reading' || st.status === 'paused');
    $('#stop').textContent = W.stop;
    $('#stop').disabled = !active;
    const already = Boolean(st.id) && book.saved.some((s) => s.id === st.id);
    const saveBtn = $('#save');
    saveBtn.textContent = already ? W.saved : W.save;
    saveBtn.disabled = already || !hasStory || st.status === 'making';
  }
  if (hasStory) renderReader(st);
  if (st.status === 'reading' || st.status === 'paused') lightSentence(st.idx || 0);
}
$('#toggle').addEventListener('click', () => {
  const st = nowState();
  command({ op: st.status === 'paused' ? 'resume' : 'pause' });
});
$('#stop').addEventListener('click', () => {
  command({ op: 'stop' });
  store.set(NOW_KEY, JSON.stringify({ ...nowState(), status: 'stopped', run: 0, paused: false, endAt: null, at: Date.now() }));
  notice(W.stopped);
});

// ---- the dark screen: near-black over the page while the reading goes on
const dim = $('#dim');
$('#dimOn').addEventListener('click', () => { dim.hidden = false; dim.focus?.(); });
dim.addEventListener('click', () => { dim.hidden = true; $('#dimOn').focus(); });
dim.tabIndex = -1;

// ---- save and the saved stories
function saveNow() {
  const st = nowState();
  if (!st.id || !Array.isArray(st.paragraphs) || !st.paragraphs.length) return;
  book = readBook(store.get(KEY) || '');
  const r = addSaved(book, { id: st.id, title: st.title || '—', theme: st.theme || '', paragraphs: st.paragraphs }, Date.now());
  if (r.full) return notice(fill(W.full, { n: MAX_SAVED }));
  if (r.added) store.set(KEY, JSON.stringify(r.book));
  book = r.book;
  notice(W.savedNote);
  renderSaved();
  showPlay(nowState());
}
$('#save').addEventListener('click', saveNow);

let armed = null; // the id of the story whose delete is waiting for a second tap
let armedTimer = null;
function renderSaved() {
  book = readBook(store.get(KEY) || '');
  const list = $('#savedList');
  list.replaceChildren();
  $('#savedEmpty').hidden = book.saved.length > 0;
  $('#savedEmpty').replaceChildren();
  if (!book.saved.length) {
    const p = el('p', 'muted');
    p.textContent = W.savedEmpty;
    $('#savedEmpty').append(p);
    return;
  }
  for (const s of book.saved) {
    const li = el('li');
    const name = el('span', 'name');
    name.textContent = s.title || '—';
    const meta = el('span', 'meta');
    meta.textContent = themeLabel(s.theme) || '';
    const listen = el('button', 'sbtn');
    listen.type = 'button';
    listen.textContent = W.listen;
    listen.setAttribute('aria-label', `${W.listen}: ${s.title}`);
    listen.addEventListener('click', () => {
      command({ op: 'saved', id: s.id, timer: pick.timer });
      notice(W.making);
      show();
    });
    const del = el('button', 'sbtn danger');
    del.type = 'button';
    del.textContent = armed === s.id ? W.delAsk : W.del;
    del.setAttribute('aria-label', `${W.del}: ${s.title}`);
    del.addEventListener('click', () => {
      if (armed !== s.id) {
        armed = s.id;
        clearTimeout(armedTimer);
        armedTimer = setTimeout(() => { armed = null; renderSaved(); }, ARM_MS);
        return renderSaved();
      }
      armed = null;
      clearTimeout(armedTimer);
      book = removeSaved(book, s.id);
      store.set(KEY, JSON.stringify(book));
      notice(W.deleted);
      renderSaved();
      showPlay(nowState());
    });
    li.append(name, meta, listen, del);
    list.append(li);
  }
}

// ---- the page's own loop: what the runtime says is happening, a few times a second
function show() {
  showPlay(nowState());
}
let lastStatus = '';
function tick() {
  const st = nowState();
  if (st.status !== lastStatus) {
    lastStatus = st.status;
    if (st.status === 'done' || st.status === 'stopped') {
      notice(st.status === 'done' ? W.done : W.stopped);
      if (st.status === 'done') dim.hidden = true;
    }
  }
  showPlay(st);
}
window.addEventListener('storage', (e) => {
  if (e.key === NOW_KEY || e.key === null) tick();
  if (e.key === KEY) renderSaved();
});
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
renderPick();
renderSaved();
tick();
setInterval(tick, POLL_MS);
