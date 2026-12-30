// (1.18.0) "Tu ánimo" (mood.html): one face a day, up to 3 taps (the last one counts), tags and an optional note, the month as a calendar
// of five patterns (colour is never the only cue), «Este mes» with the average, the best and hardest day, a 30-day sparkline and one
// curious sentence only when there is evidence. The same book Capri reads by voice (mood.js, localStorage capri.mood). Pure local
// data: nothing is sent anywhere. A note that is a crisis gets her care card (wellbeing-core.js) and is still saved as written.
// It is a diary for you, never medical advice.
import { loadBook, saveBook } from './mood.js';
import { dayKey, logMood, removeDay, entriesOn, dayAverage, monthGrid, monthStats, tagInsight, TAGS, MAX_PER_DAY, MAX_NOTE } from './mood-core.js';
import { SCORE_NAMES, TAG_NAMES, lineInsight } from './mood-words.js';
import { isCrisis, careLine, careUrl } from './wellbeing-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const LOCALE = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', ru: 'ru-RU', vi: 'vi-VN', ja: 'ja-JP', de: 'de-DE', it: 'it-IT' }[lang];
const I18N = {
  es: { title: 'Tu ánimo', kicker: '// TU ÁNIMO', intro: 'Marca cómo estás hoy con una cara. El mes se ve como un calendario de colores, sin notas ni presiones: solo lo que tú quieras recordar.', how: 'También por voz: «Capri, hoy me siento bien», «mi ánimo hoy es 4», «¿cómo he estado este mes?».', disclaimer: 'Es un diario de ánimo para ti, no un diagnóstico ni consejo médico.', back: 'Volver', qToday: '¿Cómo estás hoy?', tagsLabel: 'Qué influyó (opcional)', noteLabel: 'Una nota (opcional)', notePh: 'Lo que quieras recordar de hoy…', noteCount: '{n} / {m}', save: 'Guardar', pick: 'Elige primero una cara.', saved: 'Listo, guardado.', todayNone: 'Aún no has marcado hoy.', todayCount: 'Hoy: {n} de {m} registros. Cuenta el último.', calTitle: 'Calendario', prev: 'Mes anterior', next: 'Mes siguiente', noneLegend: 'sin registro', statsTitle: 'Este mes', statsNone: 'Aún no hay días marcados este mes.', avg: 'Ánimo medio', best: 'Mejor día', hardest: 'Día más difícil', daysLogged: 'Días marcados', spark: 'Últimos 30 días', insightTitle: 'Un dato curioso (no es un consejo)', dayNone: 'Ese día no tiene registros.', del: 'Borrar este día', sure: '¿Borrar? Toca otra vez', deleted: 'Día borrado.', undo: 'Deshacer', undone: 'Día recuperado.', careBtn: 'Ver dónde pedir ayuda', careFallback: 'Copia esta dirección en tu navegador:', empty: 'Aún no tienes días marcados.', emptyText: 'Empieza con cómo estás hoy. Un toque basta, y puedes añadir una nota.', footer: 'Es un diario de ánimo para ti, no un diagnóstico ni consejo médico.' },
  en: { title: 'Your mood', kicker: '// YOUR MOOD', intro: 'Mark how you are today with a face. The month shows up as a calendar of colours, with no pressure: only what you want to remember.', how: 'By voice too: “Capri, I feel good today”, “my mood today is 4”, “how have I been this month?”.', disclaimer: 'It’s a mood diary for you, not a diagnosis or medical advice.', back: 'Back', qToday: 'How are you today?', tagsLabel: 'What played a part (optional)', noteLabel: 'A note (optional)', notePh: 'Whatever you want to remember from today…', noteCount: '{n} / {m}', save: 'Save', pick: 'Pick a face first.', saved: 'Done, saved.', todayNone: 'You haven’t marked today yet.', todayCount: 'Today: {n} of {m} entries. The last one counts.', calTitle: 'Calendar', prev: 'Previous month', next: 'Next month', noneLegend: 'no entry', statsTitle: 'This month', statsNone: 'No days marked this month yet.', avg: 'Average mood', best: 'Best day', hardest: 'Hardest day', daysLogged: 'Days marked', spark: 'Last 30 days', insightTitle: 'A curiosity (not advice)', dayNone: 'That day has no entries.', del: 'Delete this day', sure: 'Delete? Tap again', deleted: 'Day deleted.', undo: 'Undo', undone: 'Day restored.', careBtn: 'See where to get help', careFallback: 'Copy this address into your browser:', empty: 'You have no marked days yet.', emptyText: 'Start with how you are today. One tap is enough, and you can add a note.', footer: 'It’s a mood diary for you, not a diagnosis or medical advice.' },
  fr: { title: 'Ton humeur', kicker: '// TON HUMEUR', intro: 'Marque comment tu vas aujourd’hui avec un visage. Le mois s’affiche comme un calendrier de couleurs, sans pression : seulement ce que tu veux garder.', how: 'Aussi à la voix : « Capri, aujourd’hui je me sens bien », « mon humeur aujourd’hui est 4 », « comment ça va ce mois-ci ? ».', disclaimer: 'C’est un journal d’humeur pour toi, pas un diagnostic ni un conseil médical.', back: 'Retour', qToday: 'Comment tu vas aujourd’hui ?', tagsLabel: 'Ce qui a joué (facultatif)', noteLabel: 'Une note (facultatif)', notePh: 'Ce que tu veux retenir de ta journée…', noteCount: '{n} / {m}', save: 'Enregistrer', pick: 'Choisis d’abord un visage.', saved: 'C’est fait, enregistré.', todayNone: 'Tu n’as encore rien noté aujourd’hui.', todayCount: 'Aujourd’hui : {n} sur {m} enregistrements. Le dernier compte.', calTitle: 'Calendrier', prev: 'Mois précédent', next: 'Mois suivant', noneLegend: 'rien', statsTitle: 'Ce mois-ci', statsNone: 'Aucun jour noté ce mois-ci.', avg: 'Humeur moyenne', best: 'Meilleur jour', hardest: 'Jour le plus dur', daysLogged: 'Jours notés', spark: '30 derniers jours', insightTitle: 'Une curiosité (pas un conseil)', dayNone: 'Ce jour-là n’a rien.', del: 'Supprimer ce jour', sure: 'Supprimer ? Touche encore', deleted: 'Jour supprimé.', undo: 'Annuler', undone: 'Jour restauré.', careBtn: 'Voir où trouver de l’aide', careFallback: 'Copie cette adresse dans ton navigateur :', empty: 'Tu n’as encore aucun jour noté.', emptyText: 'Commence par comment tu vas aujourd’hui. Un seul geste suffit, et tu peux ajouter une note.', footer: 'C’est un journal d’humeur pour toi, pas un diagnostic ni un conseil médical.' },
  pt: { title: 'Seu ânimo', kicker: '// SEU ÂNIMO', intro: 'Marque como você está hoje com uma carinha. O mês aparece como um calendário de cores, sem pressão: só o que você quiser lembrar.', how: 'Também por voz: «Capri, hoje me sinto bem», «meu ânimo hoje é 4», «como estou este mês?».', disclaimer: 'É um diário de ânimo para você, não um diagnóstico nem conselho médico.', back: 'Voltar', qToday: 'Como você está hoje?', tagsLabel: 'O que influenciou (opcional)', noteLabel: 'Uma nota (opcional)', notePh: 'O que você quer lembrar de hoje…', noteCount: '{n} / {m}', save: 'Guardar', pick: 'Escolha primeiro uma carinha.', saved: 'Pronto, salvo.', todayNone: 'Você ainda não marcou hoje.', todayCount: 'Hoje: {n} de {m} registros. Conta o último.', calTitle: 'Calendário', prev: 'Mês anterior', next: 'Próximo mês', noneLegend: 'sem registro', statsTitle: 'Este mês', statsNone: 'Nenhum dia marcado este mês ainda.', avg: 'Ânimo médio', best: 'Melhor dia', hardest: 'Dia mais difícil', daysLogged: 'Dias marcados', spark: 'Últimos 30 dias', insightTitle: 'Uma curiosidade (não é um conselho)', dayNone: 'Esse dia não tem registros.', del: 'Apagar este dia', sure: 'Apagar? Toque de novo', deleted: 'Dia apagado.', undo: 'Desfazer', undone: 'Dia recuperado.', careBtn: 'Ver onde pedir ajuda', careFallback: 'Copie este endereço no seu navegador:', empty: 'Você ainda não tem dias marcados.', emptyText: 'Comece com como você está hoje. Um toque basta, e você pode colocar uma nota.', footer: 'É um diário de ânimo para você, não um diagnóstico nem conselho médico.' },
  ru: { title: 'Твоё настроение', kicker: '// ТВОЁ НАСТРОЕНИЕ', intro: 'Отметь, как ты сегодня, одним лицом. Месяц виден как календарь цветов, без давления: только то, что хочешь запомнить.', how: 'Можно и голосом: «Капри, сегодня я чувствую себя хорошо», «моё настроение сегодня 4», «как я был в этом месяце?».', disclaimer: 'Это дневник настроения для тебя, а не диагноз и не медицинский совет.', back: 'Назад', qToday: 'Как ты сегодня?', tagsLabel: 'Что повлияло (необязательно)', noteLabel: 'Заметка (необязательно)', notePh: 'Что хочешь запомнить из сегодняшнего дня…', noteCount: '{n} / {m}', save: 'Сохранить', pick: 'Сначала выбери лицо.', saved: 'Готово, сохранено.', todayNone: 'Сегодня пока ничего не отмечено.', todayCount: 'Сегодня: записей {n} из {m}. Считается последняя.', calTitle: 'Календарь', prev: 'Предыдущий месяц', next: 'Следующий месяц', noneLegend: 'нет записи', statsTitle: 'Этот месяц', statsNone: 'В этом месяце пока нет отметок.', avg: 'Среднее настроение', best: 'Лучший день', hardest: 'Самый тяжёлый день', daysLogged: 'Отмечено дней', spark: 'Последние 30 дней', insightTitle: 'Наблюдение (не совет)', dayNone: 'В этот день записей нет.', del: 'Удалить этот день', sure: 'Удалить? Нажми ещё раз', deleted: 'День удалён.', undo: 'Отменить', undone: 'День восстановлен.', careBtn: 'Где получить помощь', careFallback: 'Скопируй этот адрес в браузер:', empty: 'Пока нет отмеченных дней.', emptyText: 'Начни с того, как ты сегодня. Достаточно одного касания, можно добавить заметку.', footer: 'Это дневник настроения для тебя, а не диагноз и не медицинский совет.' },
  vi: { title: 'Tâm trạng của bạn', kicker: '// TÂM TRẠNG CỦA BẠN', intro: 'Chọn một gương mặt để ghi lại hôm nay bạn thế nào. Cả tháng hiện thành lịch màu, không áp lực: chỉ những gì bạn muốn nhớ.', how: 'Cũng có thể nói: «Capri, hôm nay mình cảm thấy tốt», «tâm trạng hôm nay là 4», «tháng này mình thế nào?».', disclaimer: 'Đây là nhật ký tâm trạng cho riêng bạn, không phải chẩn đoán hay lời khuyên y tế.', back: 'Quay lại', qToday: 'Hôm nay bạn thế nào?', tagsLabel: 'Điều gì ảnh hưởng (tuỳ chọn)', noteLabel: 'Ghi chú (tuỳ chọn)', notePh: 'Điều bạn muốn nhớ hôm nay…', noteCount: '{n} / {m}', save: 'Lưu', pick: 'Chọn một gương mặt trước.', saved: 'Xong, đã lưu.', todayNone: 'Hôm nay bạn chưa ghi gì.', todayCount: 'Hôm nay: {n} / {m} lần ghi. Tính lần cuối.', calTitle: 'Lịch', prev: 'Tháng trước', next: 'Tháng sau', noneLegend: 'chưa ghi', statsTitle: 'Tháng này', statsNone: 'Tháng này chưa có ngày nào được ghi.', avg: 'Tâm trạng trung bình', best: 'Ngày tốt nhất', hardest: 'Ngày khó nhất', daysLogged: 'Số ngày đã ghi', spark: '30 ngày gần đây', insightTitle: 'Điều thú vị (không phải lời khuyên)', dayNone: 'Ngày đó chưa có ghi chép.', del: 'Xoá ngày này', sure: 'Xoá? Chạm lần nữa', deleted: 'Đã xoá ngày.', undo: 'Hoàn tác', undone: 'Đã khôi phục ngày.', careBtn: 'Xem nơi nhận hỗ trợ', careFallback: 'Sao chép địa chỉ này vào trình duyệt:', empty: 'Bạn chưa có ngày nào được ghi.', emptyText: 'Bắt đầu bằng hôm nay bạn thế nào. Chỉ cần một chạm, và bạn có thể thêm ghi chú.', footer: 'Đây là nhật ký tâm trạng cho riêng bạn, không phải chẩn đoán hay lời khuyên y tế.' },
  ja: { title: '気分', kicker: '// 今日の気分', intro: '今日の気持ちを顔で選んでね。1か月がカレンダーの色で見えるよ。プレッシャーなし。残したいことだけ書いてね。', how: '声でもOK：「Capri、今日は気分がいい」「今日の気分は4」「今月どうだった？」。', disclaimer: 'ご自身のための気分の記録で、診断や医療的なアドバイスではありません。', back: '戻る', qToday: '今日の気分は？', tagsLabel: '影響したこと（任意）', noteLabel: 'メモ（任意）', notePh: '今日覚えておきたいこと…', noteCount: '{n} / {m}', save: '保存', pick: '先に顔を選んでね。', saved: '保存したよ。', todayNone: '今日はまだ記録がないよ。', todayCount: '今日：{m}回中{n}回。最後の記録が今日の気分になるよ。', calTitle: 'カレンダー', prev: '前の月', next: '次の月', noneLegend: '記録なし', statsTitle: '今月', statsNone: '今月はまだ記録がないよ。', avg: '平均', best: 'ベストな日', hardest: '一番しんどかった日', daysLogged: '記録した日', spark: '直近30日', insightTitle: 'ちょっとした発見（アドバイスではないよ）', dayNone: 'この日の記録はないよ。', del: 'この日を削除', sure: '削除する？もう一度タップしてね', deleted: '削除したよ。', undo: '取り消す', undone: '元に戻したよ。', careBtn: '相談できる場所を見る', careFallback: 'このアドレスをブラウザにコピーしてね：', empty: 'まだ記録がないよ。', emptyText: '今日の気分から始めてみてね。タップひとつでOK、メモも書けるよ。', footer: 'ご自身のための気分の記録で、診断や医療的なアドバイスではありません。' },
  de: { title: 'Deine Stimmung', kicker: '// DEINE STIMMUNG', intro: 'Markiere heute mit einem Gesicht, wie es dir geht. Der Monat wird zu einem farbigen Kalender, ohne Druck: nur das, was du festhalten willst.', how: 'Auch per Sprache: „Capri, heute fühle ich mich gut“, „meine Stimmung heute ist 4“, „wie war mein Monat?“.', disclaimer: 'Das ist ein Stimmungstagebuch für dich, keine Diagnose und kein medizinischer Rat.', back: 'Zurück', qToday: 'Wie geht es dir heute?', tagsLabel: 'Was eine Rolle spielte (optional)', noteLabel: 'Eine Notiz (optional)', notePh: 'Was du dir von heute merken willst…', noteCount: '{n} / {m}', save: 'Speichern', pick: 'Wähle zuerst ein Gesicht.', saved: 'Fertig, gespeichert.', todayNone: 'Heute hast du noch nichts markiert.', todayCount: 'Heute: {n} von {m} Einträgen. Der letzte zählt.', calTitle: 'Kalender', prev: 'Voriger Monat', next: 'Nächster Monat', noneLegend: 'kein Eintrag', statsTitle: 'Diesen Monat', statsNone: 'Diesen Monat noch keine Tage markiert.', avg: 'Durchschnittliche Stimmung', best: 'Bester Tag', hardest: 'Schwierigster Tag', daysLogged: 'Markierte Tage', spark: 'Letzte 30 Tage', insightTitle: 'Eine Beobachtung (kein Rat)', dayNone: 'An diesem Tag gibt es keine Einträge.', del: 'Diesen Tag löschen', sure: 'Löschen? Nochmal tippen', deleted: 'Tag gelöscht.', undo: 'Rückgängig', undone: 'Tag wiederhergestellt.', careBtn: 'Hilfe finden', careFallback: 'Kopiere diese Adresse in den Browser:', empty: 'Du hast noch keine markierten Tage.', emptyText: 'Fang mit heute an. Ein Tipp reicht, und du kannst eine Notiz hinzufügen.', footer: 'Das ist ein Stimmungstagebuch für dich, keine Diagnose und kein medizinischer Rat.' },
  it: { title: 'Il tuo umore', kicker: '// IL TUO UMORE', intro: 'Segna come stai oggi con una faccina. Il mese si vede come un calendario di colori, senza pressione: solo ciò che vuoi ricordare.', how: 'Anche a voce: «Capri, oggi mi sento bene», «il mio umore oggi è 4», «come sono stato questo mese?».', disclaimer: 'È un diario dell’umore per te, non una diagnosi né un consiglio medico.', back: 'Indietro', qToday: 'Come stai oggi?', tagsLabel: 'Cosa ha inciso (facoltativo)', noteLabel: 'Una nota (facoltativo)', notePh: 'Quello che vuoi ricordare di oggi…', noteCount: '{n} / {m}', save: 'Salva', pick: 'Prima scegli una faccina.', saved: 'Fatto, salvato.', todayNone: 'Oggi non hai ancora segnato nulla.', todayCount: 'Oggi: {n} di {m} registrazioni. Conta l’ultima.', calTitle: 'Calendario', prev: 'Mese precedente', next: 'Mese successivo', noneLegend: 'nessuna registrazione', statsTitle: 'Questo mese', statsNone: 'Questo mese non ci sono ancora giorni segnati.', avg: 'Umore medio', best: 'Giorno migliore', hardest: 'Giorno più difficile', daysLogged: 'Giorni segnati', spark: 'Ultimi 30 giorni', insightTitle: 'Una curiosità (non un consiglio)', dayNone: 'Quel giorno non ci sono registrazioni.', del: 'Elimina questo giorno', sure: 'Eliminare? Tocca ancora', deleted: 'Giorno eliminato.', undo: 'Annulla', undone: 'Giorno ripristinato.', careBtn: 'Vedi dove chiedere aiuto', careFallback: 'Copia questo indirizzo nel browser:', empty: 'Non hai ancora giorni segnati.', emptyText: 'Comincia da come stai oggi. Basta un tocco, e puoi aggiungere una nota.', footer: 'È un diario dell’umore per te, non una diagnosi né un consiglio medico.' },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const el = (tag, cls = '') => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
const svgEl = (name) => document.createElementNS('http://www.w3.org/2000/svg', name);
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const ARM_MS = 4000;
const UNDO_MS = 6000;
const num = (n, digits = 1) => n.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const label = (s) => SCORE_NAMES[s]?.[lang] || '';
const dateLong = (key) => new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${key}T12:00:00`));
const dateShort = (key) => new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(new Date(`${key}T12:00:00`));

// the five faces: line icons (no emoji), the mouth tells the score; each face also has its number and its word
const EYES = {
  1: '<path d="M12 13l6 6M18 13l-6 6M22 13l6 6M28 13l-6 6"/>',
  2: '<circle cx="14" cy="16" r="1.8" fill="currentColor"/><circle cx="26" cy="16" r="1.8" fill="currentColor"/>',
  3: '<circle cx="14" cy="16" r="1.8" fill="currentColor"/><circle cx="26" cy="16" r="1.8" fill="currentColor"/>',
  4: '<circle cx="14" cy="16" r="1.8" fill="currentColor"/><circle cx="26" cy="16" r="1.8" fill="currentColor"/>',
  5: '<path d="M11 17q3-4 6 0M23 17q3-4 6 0"/>',
};
const MOUTH = { 1: 'M13 30q7-9 14 0', 2: 'M14 29q6-4 12 0', 3: 'M14 28h12', 4: 'M14 26q6 5 12 0', 5: 'M12 25q8 10 16 0' };

let book = loadBook();
const now0 = new Date();
const ui = { score: null, tags: new Set(), y: now0.getFullYear(), m: now0.getMonth(), selected: null, armed: null, undo: null, undoTimer: 0 };

const notice = (text) => { $('#notice').textContent = text; };
const today = () => dayKey(Date.now());

// ---- the static texts and the controls that never change
document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title;
$('#kicker').textContent = W.kicker;
$('#intro').textContent = W.intro;
$('#how').textContent = W.how;
$('#disclaimer').textContent = W.disclaimer;
$('#footer').textContent = W.footer;
$('#back').setAttribute('aria-label', W.back);
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
$('#qToday').textContent = W.qToday;
$('#tagsLabel').textContent = W.tagsLabel;
$('#noteLabel').textContent = W.noteLabel;
$('#note').placeholder = W.notePh;
$('#note').setAttribute('aria-labelledby', 'noteLabel');
$('#save').textContent = W.save;
$('#calTitle').textContent = W.calTitle;
$('#prev').setAttribute('aria-label', W.prev);
$('#next').setAttribute('aria-label', W.next);
$('#statsTitle').textContent = W.statsTitle;
$('#sparkLabel').textContent = W.spark;
$('#spark').setAttribute('aria-label', W.spark);
$('#careBtn').textContent = W.careBtn;
$('#undo').textContent = W.undo;

// the faces: a radio group of five buttons
$('#faces').replaceChildren(...[1, 2, 3, 4, 5].map((s) => {
  const b = el('button', 'face');
  b.type = 'button';
  b.setAttribute('aria-pressed', 'false');
  b.setAttribute('aria-label', `${s}: ${label(s)}`);
  b.dataset.score = String(s);
  const icon = svgEl('svg');
  icon.setAttribute('viewBox', '0 0 40 40');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  icon.innerHTML = `<circle cx="20" cy="20" r="17"/>${EYES[s]}<path d="${MOUTH[s]}"/>`;
  const n = el('span', 'fnum');
  n.textContent = String(s);
  n.setAttribute('aria-hidden', 'true');
  const lb = el('span', 'flbl');
  lb.textContent = label(s);
  lb.setAttribute('aria-hidden', 'true');
  b.append(icon, n, lb);
  return b;
}));
$('#faces').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-score]');
  if (!b) return;
  ui.score = Number(b.dataset.score);
  notice('');
  renderFaces();
});

// the tags: toggle chips (pressed = chosen)
$('#tags').replaceChildren(...TAGS.map((t) => {
  const b = el('button', 'btn chip-tag');
  b.type = 'button';
  b.dataset.tag = t;
  b.setAttribute('aria-pressed', 'false');
  b.textContent = TAG_NAMES[t][lang];
  return b;
}));
$('#tags').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tag]');
  if (!b) return;
  const t = b.dataset.tag;
  if (ui.tags.has(t)) ui.tags.delete(t); else ui.tags.add(t);
  b.setAttribute('aria-pressed', String(ui.tags.has(t)));
});

const countNote = () => { $('#noteCount').textContent = fill(W.noteCount, { n: $('#note').value.length, m: MAX_NOTE }); };
$('#note').addEventListener('input', countNote);
$('#note').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } });
countNote();

// the legend: each square with its word (the pattern and the shape say it too)
$('#legend').replaceChildren(...[1, 2, 3, 4, 5, 0].map((s) => {
  const item = el('span');
  const sq = el('i', s ? `sq s${s}` : 'sq none');
  sq.setAttribute('aria-hidden', 'true');
  const txt = el('span');
  txt.textContent = s ? `${s} ${label(s)}` : W.noneLegend;
  item.append(sq, txt);
  return item;
}));

// the weekday letters, Monday first (5 January 2026 was a Monday)
$('#weekdays').replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map((i) => {
  const w = el('span', 'wk');
  w.textContent = new Intl.DateTimeFormat(LOCALE, { weekday: 'narrow' }).format(new Date(2026, 0, 5 + i));
  return w;
}));

// ---- saving a day's face
function save() {
  if (!ui.score) return notice(W.pick);
  const t = Date.now();
  const note = $('#note').value.slice(0, MAX_NOTE);
  book = logMood(book, { score: ui.score, tags: [...ui.tags], note }, t);
  saveBook(book);
  ui.selected = dayKey(t);
  // the same as written, a crisis included: it is kept; only her care line and the card show
  if (note && isCrisis(note)) showCare(); else hideCare();
  ui.score = null;
  ui.tags.clear();
  $('#note').value = '';
  countNote();
  $('#tags').querySelectorAll('button[data-tag]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  notice(W.saved);
  render();
}
$('#save').addEventListener('click', save);

// ---- the care card: her line, and the free directory as text (it opens in the browser if the phone can)
function showCare() {
  $('#careText').textContent = careLine(lang);
  $('#careUrl').textContent = careUrl();
  $('#care').hidden = false;
}
function hideCare() { $('#care').hidden = true; }
$('#careBtn').addEventListener('click', () => {
  let opened = false;
  try { opened = Boolean(bridge?.openUrl?.(careUrl())); } catch { opened = false; }
  if (!opened) {
    notice(W.careFallback);
    $('#careUrl').focus?.({ preventScroll: true });
  }
});

// ---- today
function renderFaces() {
  document.querySelectorAll('#faces button[data-score]').forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.score) === ui.score));
  });
  $('#save').disabled = !ui.score; // (1.18) picking a face turns «Guardar» on (it used to stay off until the next full render)
}
function renderToday() {
  const n = entriesOn(book, today()).length;
  $('#todayCount').textContent = n ? fill(W.todayCount, { n, m: MAX_PER_DAY }) : W.todayNone;
  renderFaces();
  $('#save').disabled = !ui.score;
}

// ---- the calendar
function selectDay(key) {
  ui.selected = ui.selected === key ? null : key;
  renderMonth();
  renderDay();
  document.querySelector(`#grid button[data-key="${key}"]`)?.focus?.({ preventScroll: true });
}
function renderMonth() {
  $('#monthName').textContent = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(new Date(ui.y, ui.m, 1));
  const grid = monthGrid(book, ui.y, ui.m, Date.now(), 1);
  const cells = grid.weeks.flat().map((c) => {
    if (!c.inMonth) return el('span', 'day blank');
    const b = el('button', 'day');
    b.type = 'button';
    b.dataset.key = c.key;
    b.setAttribute('aria-pressed', String(c.key === ui.selected));
    if (c.today) b.setAttribute('aria-current', 'date');
    b.setAttribute('aria-label', `${dateLong(c.key)}: ${c.score ? label(c.score) : W.noneLegend}`);
    const dn = el('span', 'dn');
    dn.textContent = String(c.day);
    dn.setAttribute('aria-hidden', 'true');
    const sq = el('i', c.score ? `sq s${c.score}` : 'sq none');
    sq.setAttribute('aria-hidden', 'true');
    b.append(dn, sq);
    b.addEventListener('click', () => selectDay(c.key));
    return b;
  });
  $('#grid').replaceChildren(...cells);
}
function shiftMonth(n) {
  const d = new Date(ui.y, ui.m + n, 1);
  ui.y = d.getFullYear();
  ui.m = d.getMonth();
  renderMonth();
}
$('#prev').addEventListener('click', () => shiftMonth(-1));
$('#next').addEventListener('click', () => shiftMonth(1));

// ---- one day: its taps, and the two-tap delete (with undo)
function renderDay() {
  const box = $('#dayBox');
  const key = ui.selected;
  box.hidden = !key;
  if (!key) return box.replaceChildren();
  const list = entriesOn(book, key);
  const head = el('div', 'tag');
  head.textContent = dateLong(key);
  const nodes = [head];
  if (!list.length) {
    const p = el('p', 'muted');
    p.style.marginTop = '10px';
    p.textContent = W.dayNone;
    nodes.push(p);
  }
  for (const e of list) {
    const item = el('div', 'entry');
    const when = el('div', 'when');
    when.textContent = new Date(e.at).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    const what = el('div', 'what');
    what.textContent = label(e.score);
    item.append(when, what);
    if (e.tags.length) {
      const tg = el('div', 'tags');
      tg.textContent = e.tags.map((t) => TAG_NAMES[t][lang]).join(' · ');
      item.append(tg);
    }
    if (e.note) {
      const tx = el('div', 'txt');
      tx.textContent = e.note;
      item.append(tx);
    }
    nodes.push(item);
  }
  if (list.length) {
    const armed = ui.armed?.key === key && Date.now() - ui.armed.at < ARM_MS;
    const del = el('button', 'btn danger big');
    del.type = 'button';
    del.style.marginTop = '12px';
    del.textContent = armed ? W.sure : W.del;
    del.addEventListener('click', () => {
      if (ui.armed?.key === key && Date.now() - ui.armed.at < ARM_MS) {
        ui.armed = null;
        deleteDay(key);
        return;
      }
      ui.armed = { key, at: Date.now() };
      render();
      document.querySelector('#dayBox .danger')?.focus?.({ preventScroll: true });
    });
    nodes.push(del);
  }
  box.replaceChildren(...nodes);
}
function deleteDay(key) {
  ui.undo = book;
  book = removeDay(book, key);
  saveBook(book);
  ui.selected = null;
  showToast(W.deleted);
  render();
}
function showToast(text) {
  $('#toastText').textContent = text;
  $('#toast').hidden = false;
  $('#undo').hidden = false;
  clearTimeout(ui.undoTimer);
  ui.undoTimer = setTimeout(() => { $('#toast').hidden = true; ui.undo = null; }, UNDO_MS);
}
$('#undo').addEventListener('click', () => {
  if (!ui.undo) return;
  book = ui.undo;
  ui.undo = null;
  saveBook(book);
  clearTimeout(ui.undoTimer);
  $('#toast').hidden = true;
  notice(W.undone);
  render();
});

// ---- this month: the numbers, the sparkline, one curious sentence
function renderStats() {
  const t = new Date();
  const s = monthStats(book, t.getFullYear(), t.getMonth(), t.getTime());
  const boxes = [
    [s.average === null ? '—' : num(s.average), W.avg],
    [s.best ? `${label(s.best.score)} · ${dateShort(s.best.key)}` : '—', W.best],
    [s.hardest ? `${label(s.hardest.score)} · ${dateShort(s.hardest.key)}` : '—', W.hardest],
    [String(s.days), W.daysLogged],
  ];
  $('#stats').replaceChildren(...boxes.map(([v, k]) => {
    const d = el('div', 'stat');
    const b = el('b');
    b.textContent = v;
    const sm = el('small');
    sm.textContent = k;
    d.append(b, sm);
    return d;
  }));
  $('#statsNone').hidden = s.days > 0;
  $('#statsNone').textContent = W.statsNone;
  drawSpark(s.spark);
  const ins = tagInsight(book, t.getTime());
  const p = $('#insight');
  p.hidden = !ins;
  p.textContent = ins ? lineInsight(lang, ins.tag, ins.diff) : '';
}
function drawSpark(spark) {
  const svg = $('#spark');
  const w = 300;
  const h = 64;
  const pad = 6;
  const n = spark.length;
  const x = (i) => pad + (i * (w - 2 * pad)) / (n - 1);
  const y = (v) => h - pad - ((v - 1) / 4) * (h - 2 * pad);
  const nodes = [];
  let seg = [];
  const flush = () => {
    if (seg.length > 1) {
      const pl = svgEl('polyline');
      pl.setAttribute('points', seg.map(([i, v]) => `${x(i)},${y(v)}`).join(' '));
      nodes.push(pl);
    }
    seg = [];
  };
  spark.forEach((v, i) => { if (v === null) flush(); else seg.push([i, v]); });
  flush();
  spark.forEach((v, i) => {
    if (v === null) return;
    const c = svgEl('circle');
    c.setAttribute('cx', String(x(i)));
    c.setAttribute('cy', String(y(v)));
    c.setAttribute('r', '3');
    nodes.push(c);
  });
  svg.replaceChildren(...nodes);
}

// ---- the page
function render() {
  const hasAny = Object.keys(book.days).length > 0;
  $('#empty').hidden = hasAny;
  $('#empty').replaceChildren();
  if (!hasAny) {
    const head = el('p');
    const strong = el('b');
    strong.textContent = W.empty;
    head.append(strong);
    const p = el('p', 'muted');
    p.textContent = W.emptyText;
    $('#empty').append(head, p);
  }
  renderToday();
  renderMonth();
  renderDay();
  renderStats();
}

// a new day while the page is open: the book is read again
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { book = loadBook(); render(); }
});

render();
