// (1.18) The page where your savings goals, warranties and subscriptions are kept (care.html). Same data as her voice (care.js,
// localStorage capri.care): everything stays on this phone, nothing here goes to the account copy or to her AI. Text is set with textContent only.
import { loadCare, saveCare, subsNow } from './care.js';
import { addGoal, addWarranty, moveGoal, goalPlan, openGoals, dayText, leftText, lines, fill, yearly, T, MAX_GOALS, MAX_WARR } from './care-core.js';
import { money, toNumber, defaultCurrency } from './expenses-core.js';
import { loadBook } from './expenses.js';
import { daysUntil } from './bills-core.js';
import { getPhoto, delPhoto } from './care-photo.js'; // (1.18) the photo of a warranty: this device only
import { offerUndo } from './undo-toast.js'; // (1.18) a delete can be taken back for 6 s

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const nav = String(navigator.language || '');
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(nav.slice(0, 2)) ? nav.slice(0, 2) : 'es');
const locale = nav.slice(0, 2) === lang ? nav : lang;
const I18N = {
  es: { viewPhoto: 'Ver foto', removePhoto: 'Quitar foto', closePhoto: 'Cerrar', goals: 'Metas de ahorro', warr: 'Garantías y vencimientos', subs: 'Suscripciones', add: 'Agregar', newGoal: 'Nueva meta', goalsEmpty: 'Aún no tienes metas. Di «quiero juntar 3000 para marzo».', warrEmpty: 'Aún no hay garantías. Di «la garantía de la lavadora vence el 15 de marzo de 2028».', subsEmpty: 'Todavía no veo cobros que se repitan. Se aprenden de tus gastos con nombre y de tus pagos fijos.', subsTotal: 'Cobran unos {year} al año en total.', name: 'Nombre', target: 'Cuánto quieres juntar', due: 'Para cuándo (opcional)', expires: 'Vence el', isDoc: 'Es un documento (pasaporte, licencia…), no una garantía', contribute: 'Aportar', amount: 'Cantidad', take: 'Sacar', save: 'Guardar', cancel: 'Cancelar', del: 'Borrar', sure: 'Toca otra vez para borrar', saved: 'Guardado.', deleted: 'Borrado.', bad: 'Revisa el nombre y la cantidad o la fecha.', max: 'Ya no caben más.', use: 'La uso', stop: 'Ya no la uso', cancelled: 'La cancelé', left: 'faltan {left}', done: 'Lograda', late: 'Pasó la fecha', perM: 'al mes', perY: 'al año', known: 'ya es un pago fijo', privacy: 'Todo esto vive solo en tu teléfono: no sube a tu cuenta, no lo lee ninguna IA y no se conecta a tu banco.' },
  en: { viewPhoto: 'View photo', removePhoto: 'Remove photo', closePhoto: 'Close', goals: 'Savings goals', warr: 'Warranties and expiries', subs: 'Subscriptions', add: 'Add', newGoal: 'New goal', goalsEmpty: 'No goals yet. Say “I want to save 3000 for March”.', warrEmpty: 'No warranties yet. Say “the washer warranty expires on March 15, 2028”.', subsEmpty: 'I don’t see charges that repeat yet. I learn them from your named expenses and your fixed payments.', subsTotal: 'Together they charge about {year} a year.', name: 'Name', target: 'How much to save', due: 'By when (optional)', expires: 'Expires on', isDoc: 'It is a document (passport, license…), not a warranty', contribute: 'Add money', amount: 'Amount', take: 'Take out', save: 'Save', cancel: 'Cancel', del: 'Delete', sure: 'Tap again to delete', saved: 'Saved.', deleted: 'Deleted.', bad: 'Check the name and the amount or date.', max: 'No more room.', use: 'I use it', stop: 'I don’t use it', cancelled: 'I cancelled it', left: '{left} to go', done: 'Reached', late: 'Date passed', perM: 'a month', perY: 'a year', known: 'already a fixed payment', privacy: 'All of this stays on your phone only: it isn’t uploaded to your account, no AI reads it and it never connects to your bank.' },
  fr: { viewPhoto: 'Voir la photo', removePhoto: 'Retirer la photo', closePhoto: 'Fermer', goals: 'Objectifs d’épargne', warr: 'Garanties et échéances', subs: 'Abonnements', add: 'Ajouter', newGoal: 'Nouvel objectif', goalsEmpty: 'Pas encore d’objectif. Dis « je veux économiser 3000 pour mars ».', warrEmpty: 'Pas encore de garantie. Dis « la garantie du lave-linge expire le 15 mars 2028 ».', subsEmpty: 'Je ne vois pas encore de prélèvements qui se répètent. Je les apprends de tes dépenses nommées et de tes paiements fixes.', subsTotal: 'Ensemble ils prélèvent environ {year} par an.', name: 'Nom', target: 'Combien épargner', due: 'Pour quand (facultatif)', expires: 'Expire le', isDoc: 'C’est un document (passeport, permis…), pas une garantie', contribute: 'Ajouter', amount: 'Montant', take: 'Retirer', save: 'Enregistrer', cancel: 'Annuler', del: 'Supprimer', sure: 'Touche encore pour supprimer', saved: 'Enregistré.', deleted: 'Supprimé.', bad: 'Vérifie le nom et le montant ou la date.', max: 'Plus de place.', use: 'Je l’utilise', stop: 'Je ne l’utilise plus', cancelled: 'Je l’ai résilié', left: 'il reste {left}', done: 'Atteint', late: 'Date dépassée', perM: 'par mois', perY: 'par an', known: 'déjà un paiement fixe', privacy: 'Tout reste uniquement sur ton téléphone : rien n’est envoyé à ton compte, aucune IA ne le lit et rien ne se connecte à ta banque.' },
  pt: { viewPhoto: 'Ver foto', removePhoto: 'Remover foto', closePhoto: 'Fechar', goals: 'Metas de poupança', warr: 'Garantias e vencimentos', subs: 'Assinaturas', add: 'Adicionar', newGoal: 'Nova meta', goalsEmpty: 'Ainda sem metas. Diga «quero juntar 3000 para março».', warrEmpty: 'Ainda sem garantias. Diga «a garantia da máquina de lavar vence em 15 de março de 2028».', subsEmpty: 'Ainda não vejo cobranças que se repetem. Aprendo com seus gastos com nome e seus pagamentos fixos.', subsTotal: 'Juntas, cobram uns {year} por ano.', name: 'Nome', target: 'Quanto juntar', due: 'Até quando (opcional)', expires: 'Vence em', isDoc: 'É um documento (passaporte, carteira…), não uma garantia', contribute: 'Aportar', amount: 'Valor', take: 'Tirar', save: 'Salvar', cancel: 'Cancelar', del: 'Apagar', sure: 'Toque de novo para apagar', saved: 'Salvo.', deleted: 'Apagado.', bad: 'Confira o nome e o valor ou a data.', max: 'Não cabe mais.', use: 'Eu uso', stop: 'Não uso mais', cancelled: 'Cancelei', left: 'faltam {left}', done: 'Alcançada', late: 'Data passou', perM: 'por mês', perY: 'por ano', known: 'já é um pagamento fixo', privacy: 'Tudo isto fica só no seu celular: não sobe para a conta, nenhuma IA lê e não conecta ao seu banco.' },
  ru: { viewPhoto: 'Показать фото', removePhoto: 'Убрать фото', closePhoto: 'Закрыть', goals: 'Цели накоплений', warr: 'Гарантии и сроки', subs: 'Подписки', add: 'Добавить', newGoal: 'Новая цель', goalsEmpty: 'Целей пока нет. Скажи «хочу накопить 3000 к марту».', warrEmpty: 'Гарантий пока нет. Скажи «гарантия на стиральную машину истекает 15 марта 2028».', subsEmpty: 'Повторяющихся списаний пока не вижу. Я учусь по твоим расходам с названием и постоянным платежам.', subsTotal: 'Вместе они списывают около {year} в год.', name: 'Название', target: 'Сколько накопить', due: 'К какому сроку (необязательно)', expires: 'Истекает', isDoc: 'Это документ (паспорт, права…), а не гарантия', contribute: 'Пополнить', amount: 'Сумма', take: 'Снять', save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', sure: 'Нажми ещё раз, чтобы удалить', saved: 'Сохранено.', deleted: 'Удалено.', bad: 'Проверь название и сумму или дату.', max: 'Больше не помещается.', use: 'Пользуюсь', stop: 'Больше не пользуюсь', cancelled: 'Отменила', left: 'осталось {left}', done: 'Достигнута', late: 'Срок прошёл', perM: 'в месяц', perY: 'в год', known: 'уже постоянный платёж', privacy: 'Всё это хранится только на твоём телефоне: не уходит в аккаунт, ни один ИИ этого не читает и к банку это не подключено.' },
  vi: { viewPhoto: 'Xem ảnh', removePhoto: 'Xóa ảnh', closePhoto: 'Đóng', goals: 'Mục tiêu tiết kiệm', warr: 'Bảo hành và hạn', subs: 'Gói đăng ký', add: 'Thêm', newGoal: 'Mục tiêu mới', goalsEmpty: 'Chưa có mục tiêu. Hãy nói «tôi muốn tiết kiệm 3000 trước tháng 3».', warrEmpty: 'Chưa có bảo hành. Hãy nói «bảo hành máy giặt hết hạn ngày 15 tháng 3 năm 2028».', subsEmpty: 'Mình chưa thấy khoản thu lặp lại. Mình học từ chi tiêu có tên và các khoản cố định của bạn.', subsTotal: 'Tổng cộng thu khoảng {year} mỗi năm.', name: 'Tên', target: 'Muốn tiết kiệm bao nhiêu', due: 'Đến khi nào (tùy chọn)', expires: 'Hết hạn ngày', isDoc: 'Đây là giấy tờ (hộ chiếu, bằng lái…), không phải bảo hành', contribute: 'Bỏ thêm', amount: 'Số tiền', take: 'Rút', save: 'Lưu', cancel: 'Hủy', del: 'Xóa', sure: 'Chạm lần nữa để xóa', saved: 'Đã lưu.', deleted: 'Đã xóa.', bad: 'Kiểm tra tên và số tiền hoặc ngày.', max: 'Hết chỗ rồi.', use: 'Tôi còn dùng', stop: 'Tôi không dùng nữa', cancelled: 'Tôi đã hủy', left: 'còn {left}', done: 'Đã đạt', late: 'Quá hạn', perM: 'mỗi tháng', perY: 'mỗi năm', known: 'đã là khoản cố định', privacy: 'Tất cả chỉ nằm trên điện thoại của bạn: không tải lên tài khoản, không AI nào đọc và không kết nối ngân hàng.' },
  ja: { viewPhoto: '写真を見る', removePhoto: '写真を消す', closePhoto: '閉じる', goals: '貯金の目標', warr: '保証と期限', subs: 'サブスク', add: '追加', newGoal: '新しい目標', goalsEmpty: 'まだ目標がないよ。「3月までに3000貯めたい」って言ってね。', warrEmpty: 'まだ保証がないよ。「洗濯機の保証は2028年3月15日まで」って言ってね。', subsEmpty: '繰り返しの支払いはまだ見当たらないよ。名前つきの出費と固定の支払いから覚えるよ。', subsTotal: '合計で年に約{year}だよ。', name: '名前', target: 'いくら貯める？', due: 'いつまで（任意）', expires: '期限', isDoc: '保証ではなく書類（パスポート、免許など）', contribute: '入れる', amount: '金額', take: '出す', save: '保存', cancel: 'キャンセル', del: '削除', sure: 'もう一度タップで削除', saved: '保存したよ。', deleted: '削除したよ。', bad: '名前と金額か日付を確認してね。', max: 'これ以上入らないよ。', use: '使ってる', stop: 'もう使ってない', cancelled: '解約した', left: 'あと{left}', done: '達成', late: '期限切れ', perM: '毎月', perY: '毎年', known: '固定の支払いに入ってるよ', privacy: 'これは全部あなたのスマホだけに保存されるよ。アカウントには送らないし、AIも読まないし、銀行にもつながらないよ。' },
  de: { viewPhoto: 'Foto ansehen', removePhoto: 'Foto entfernen', closePhoto: 'Schließen', goals: 'Sparziele', warr: 'Garantien und Ablaufdaten', subs: 'Abos', add: 'Hinzufügen', newGoal: 'Neues Ziel', goalsEmpty: 'Noch keine Ziele. Sag „ich will 3000 bis März sparen“.', warrEmpty: 'Noch keine Garantien. Sag „die Garantie der Waschmaschine läuft am 15. März 2028 ab“.', subsEmpty: 'Ich sehe noch keine wiederkehrenden Abbuchungen. Ich lerne sie aus deinen benannten Ausgaben und festen Zahlungen.', subsTotal: 'Zusammen kosten sie etwa {year} im Jahr.', name: 'Name', target: 'Wie viel sparen', due: 'Bis wann (optional)', expires: 'Läuft ab am', isDoc: 'Das ist ein Dokument (Pass, Führerschein …), keine Garantie', contribute: 'Einzahlen', amount: 'Betrag', take: 'Entnehmen', save: 'Speichern', cancel: 'Abbrechen', del: 'Löschen', sure: 'Nochmal tippen zum Löschen', saved: 'Gespeichert.', deleted: 'Gelöscht.', bad: 'Prüfe Name und Betrag oder Datum.', max: 'Kein Platz mehr.', use: 'Ich nutze es', stop: 'Ich nutze es nicht mehr', cancelled: 'Ich habe gekündigt', left: 'noch {left}', done: 'Erreicht', late: 'Datum vorbei', perM: 'im Monat', perY: 'im Jahr', known: 'schon eine feste Zahlung', privacy: 'Das alles bleibt nur auf deinem Handy: nichts geht in dein Konto, keine KI liest es und es verbindet sich nie mit deiner Bank.' },
  it: { viewPhoto: 'Vedi foto', removePhoto: 'Rimuovi foto', closePhoto: 'Chiudi', goals: 'Obiettivi di risparmio', warr: 'Garanzie e scadenze', subs: 'Abbonamenti', add: 'Aggiungi', newGoal: 'Nuovo obiettivo', goalsEmpty: 'Ancora nessun obiettivo. Di’ «voglio risparmiare 3000 per marzo».', warrEmpty: 'Ancora nessuna garanzia. Di’ «la garanzia della lavatrice scade il 15 marzo 2028».', subsEmpty: 'Non vedo ancora addebiti che si ripetono. Li imparo dalle tue spese con nome e dai pagamenti fissi.', subsTotal: 'Insieme addebitano circa {year} all’anno.', name: 'Nome', target: 'Quanto risparmiare', due: 'Entro quando (facoltativo)', expires: 'Scade il', isDoc: 'È un documento (passaporto, patente…), non una garanzia', contribute: 'Aggiungi', amount: 'Importo', take: 'Preleva', save: 'Salva', cancel: 'Annulla', del: 'Elimina', sure: 'Tocca ancora per eliminare', saved: 'Salvato.', deleted: 'Eliminato.', bad: 'Controlla il nome e l’importo o la data.', max: 'Non c’è più posto.', use: 'Lo uso', stop: 'Non lo uso più', cancelled: 'L’ho disdetto', left: 'mancano {left}', done: 'Raggiunto', late: 'Data passata', perM: 'al mese', perY: 'all’anno', known: 'già un pagamento fisso', privacy: 'Tutto resta solo sul tuo telefono: non va nell’account, nessuna IA lo legge e non si collega alla tua banca.' },
};
const W = I18N[lang];

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const notice = (text) => { $('#notice').textContent = text; };
const day = (key) => dayText(key, locale);
const bookCur = () => { try { return loadBook().currency || defaultCurrency(nav, lang); } catch { return defaultCurrency(nav, lang); } };
const own = bookCur();

let book = loadCare();
let editing = '';      // 'goal' (new), 'warr' (new), 'in:<goalId>' (money in), 'out:<goalId>'
/** (1.18) The book as it is on the phone now: a goal or warranty she took by voice while this page was open is not written over. */
const fresh = () => { book = loadCare(); };
/** A delete that can be taken back for 6 s. */
const dropWith = (run, final) => { fresh(); const before = localStorage.getItem('capri.care'); run(); offerUndo(W.deleted, lang, () => { try { if (before == null) localStorage.removeItem('capri.care'); else localStorage.setItem('capri.care', before); } catch { /* full */ } fresh(); render(); }, final); };
const commit = () => { saveCare(book); try { window.dev?.care?.reconcile?.(); } catch { /* the reminders catch up from the app */ } };

function twoTap(btn, label, run) {
  let armed = false;
  btn.addEventListener('click', () => {
    if (!armed) { armed = true; const was = btn.textContent; btn.textContent = label; setTimeout(() => { armed = false; btn.textContent = was; }, 3000); return; }
    run();
  });
}
const field = (label, input) => { const f = el('label', 'field'); f.append(el('span', '', label), input); return f; };
const input = (type, value = '', attrs = {}) => { const i = el('input'); i.type = type; i.value = value; Object.assign(i, attrs); return i; };
const keyFromInput = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? +m[1] * 10000 + +m[2] * 100 + +m[3] : 0; };

// ---- goals
function goalItem(g) {
  const p = goalPlan(g, Date.now());
  const item = el('div', 'item');
  const line = el('div', 'line');
  line.append(el('span', 'name', g.name), el('span', 'figure', `${money(g.saved, g.cur, locale)} / ${money(g.target, g.cur, locale)}`));
  const track = el('span', 'track'); const fill_ = el('span', `fill${p.pct < 40 && g.due && p.late ? ' near' : ''}`); fill_.style.transform = `scaleX(${p.pct / 100})`; track.append(fill_);
  const meta = el('span', `meta${g.doneAt ? ' ok' : p.late ? ' hot' : ''}`, g.doneAt ? W.done : p.late ? W.late : [`${p.pct} %`, fill(W.left, { left: money(p.left, g.cur, locale) }), g.due ? day(g.due) : ''].filter(Boolean).join(' · '));
  const actions = el('div', 'actions');
  if (!g.doneAt) { const b = el('button', 'btn small', W.contribute); b.type = 'button'; b.addEventListener('click', () => { editing = editing === `in:${g.id}` ? '' : `in:${g.id}`; render(); }); actions.append(b); }
  if (g.saved > 0) { const b = el('button', 'btn small', W.take); b.type = 'button'; b.addEventListener('click', () => { editing = editing === `out:${g.id}` ? '' : `out:${g.id}`; render(); }); actions.append(b); }
  const del = el('button', 'btn small danger', W.del); del.type = 'button';
  twoTap(del, W.sure, () => dropWith(() => { book = { ...book, goals: book.goals.filter((x) => x.id !== g.id) }; commit(); notice(W.deleted); render(); }));
  actions.append(del);
  item.append(line, track, meta, actions);
  if (editing === `in:${g.id}` || editing === `out:${g.id}`) {
    const out = editing.startsWith('out:');
    const amt = input('text', '', { inputMode: 'decimal', autocomplete: 'off' });
    const go = el('button', 'btn primary small', W.save); go.type = 'button';
    go.addEventListener('click', () => {
      const n = toNumber(amt.value);
      if (!n) return notice(W.bad);
      fresh();
      book = moveGoal(book, g.id, out ? -n : n, Date.now()).book;
      commit(); editing = ''; notice(W.saved); render();
    });
    const box = el('div', 'editor'); box.append(field(W.amount, amt), (() => { const a = el('div', 'actions'); a.append(go); return a; })());
    item.append(box);
  }
  return item;
}
function goalEditor() {
  const box = el('div', 'editor');
  const name = input('text', '', { maxLength: 40, autocomplete: 'off' });
  const target = input('text', '', { inputMode: 'decimal', autocomplete: 'off' });
  const due = input('date', '');
  const save = el('button', 'btn primary', W.save); save.type = 'button';
  save.addEventListener('click', () => {
    const t = toNumber(target.value);
    if (!t) return notice(W.bad);
    fresh();
    if (book.goals.length >= MAX_GOALS) return notice(W.max);
    const r = addGoal(book, { name: name.value || T[lang].goalDefault, target: t, cur: own, due: keyFromInput(due.value) }, Date.now());
    if (!r.item) return notice(W.bad);
    book = r.book; commit(); editing = ''; notice(W.saved); render();
  });
  const close = el('button', 'btn', W.cancel); close.type = 'button'; close.addEventListener('click', () => { editing = ''; render(); });
  const actions = el('div', 'actions'); actions.append(save, close);
  box.append(field(W.name, name), field(`${W.target} (${own})`, target), field(W.due, due), actions);
  return box;
}

// ---- warranties
function warrItem(x) {
  const now = Date.now();
  const d = daysUntil(x.exp, now);
  const item = el('div', 'item');
  const line = el('div', 'line');
  line.append(el('span', 'name', x.name), el('span', 'figure', day(x.exp)));
  const meta = el('span', `meta${d < 0 ? ' hot' : d <= 30 ? ' soon' : ''}`, leftText(x.exp, now, lang));
  const actions = el('div', 'actions');
  const del = el('button', 'btn small danger', W.del); del.type = 'button';
  twoTap(del, W.sure, () => dropWith(() => { book = { ...book, warr: book.warr.filter((y) => y.id !== x.id) }; commit(); notice(W.deleted); render(); }, () => { if (x.photo) delPhoto(x.id); }));
  if (x.photo) {
    const view = el('button', 'btn small', W.viewPhoto); view.type = 'button';
    view.addEventListener('click', () => showPhoto(x));
    actions.append(view);
  }
  actions.append(del);
  item.append(line, meta, actions);
  return item;
}
function warrEditor() {
  const box = el('div', 'editor');
  const name = input('text', '', { maxLength: 40, autocomplete: 'off' });
  const exp = input('date', '');
  const doc = input('checkbox'); const sw = el('label', 'switch'); sw.append(doc, el('span', '', W.isDoc));
  const save = el('button', 'btn primary', W.save); save.type = 'button';
  save.addEventListener('click', () => {
    const key = keyFromInput(exp.value);
    if (!name.value.trim() || !key) return notice(W.bad);
    fresh();
    if (book.warr.length >= MAX_WARR) return notice(W.max);
    const r = addWarranty(book, { name: name.value, key, doc: doc.checked }, Date.now());
    if (!r.item) return notice(W.bad);
    book = r.book; commit(); editing = ''; notice(W.saved); render();
  });
  const close = el('button', 'btn', W.cancel); close.type = 'button'; close.addEventListener('click', () => { editing = ''; render(); });
  const actions = el('div', 'actions'); actions.append(save, close);
  box.append(field(W.name, name), field(W.expires, exp), sw, actions);
  return box;
}

/** The photo, over the page: it is read from this device's own storage and shown here only. */
async function showPhoto(x) {
  const data = await getPhoto(x.id);
  if (!data) { book = { ...book, warr: book.warr.map((w) => (w.id === x.id ? { ...w, photo: false } : w)) }; commit(); render(); return; }
  const veil = el('div', 'veil'); veil.setAttribute('role', 'dialog'); veil.setAttribute('aria-label', x.name);
  const img = el('img'); img.src = data; img.alt = x.name;
  const bar = el('div', 'actions');
  const close = el('button', 'btn', W.closePhoto); close.type = 'button'; close.addEventListener('click', () => veil.remove());
  const drop = el('button', 'btn danger', W.removePhoto); drop.type = 'button';
  twoTap(drop, W.sure, async () => { await delPhoto(x.id); book = { ...book, warr: book.warr.map((w) => (w.id === x.id ? { ...w, photo: false } : w)) }; commit(); veil.remove(); notice(W.deleted); render(); });
  bar.append(close, drop);
  veil.append(img, bar);
  document.body.append(veil);
  close.focus();
}

// ---- subscriptions
function subItem(s) {
  const item = el('div', 'item');
  const line = el('div', 'line');
  line.append(el('span', 'name', s.name), el('span', 'figure', `${money(s.amount, s.cur, locale)} ${s.every === 'year' ? W.perY : W.perM}`));
  const bits = [s.known ? W.known : '', s.next ? day(s.next) : ''].filter(Boolean);
  const meta = el('span', `meta${s.state === 'stop' ? ' soon' : s.state === 'cancelled' ? ' ok' : ''}`, s.state === 'stop' ? W.stop : s.state === 'cancelled' ? W.cancelled : s.state === 'keep' ? W.use : bits.join(' · '));
  const actions = el('div', 'actions');
  const set = (state) => () => { fresh(); book = { ...book, subs: { ...book.subs, [s.key]: { state, t: Date.now() } } }; commit(); render(); };
  for (const [state, label] of [['keep', W.use], ['stop', W.stop], ['cancelled', W.cancelled]]) {
    if (s.state === state) continue;
    const b = el('button', 'btn small', label); b.type = 'button'; b.addEventListener('click', set(state)); actions.append(b);
  }
  item.append(line, meta, actions);
  return item;
}

function render() {
  const goals = book.goals.slice().sort((a, b) => (a.doneAt ? 1 : 0) - (b.doneAt ? 1 : 0));
  $('#goals').replaceChildren(...goals.map(goalItem));
  $('#goalsEmpty').hidden = book.goals.length > 0; $('#goalsEmpty').textContent = book.goals.length ? '' : W.goalsEmpty;
  $('#newGoal').replaceChildren(editing === 'goal' ? goalEditor() : document.createTextNode(''));
  $('#goalAdd').disabled = book.goals.length >= MAX_GOALS;
  const warr = book.warr.slice().sort((a, b) => a.exp - b.exp);
  $('#warr').replaceChildren(...warr.map(warrItem));
  $('#warrEmpty').hidden = book.warr.length > 0; $('#warrEmpty').textContent = book.warr.length ? '' : W.warrEmpty;
  $('#newWarr').replaceChildren(editing === 'warr' ? warrEditor() : document.createTextNode(''));
  $('#warrAdd').disabled = book.warr.length >= MAX_WARR;
  const subs = subsNow(book, Date.now());
  $('#subs').replaceChildren(...subs.map(subItem));
  $('#subsEmpty').hidden = subs.length > 0; $('#subsEmpty').textContent = subs.length ? '' : W.subsEmpty;
  const yr = subs.filter((s) => s.cur === own && s.state !== 'cancelled').reduce((n, s) => n + yearly(s), 0);
  $('#subsTotal').hidden = !subs.length; $('#subsTotal').textContent = subs.length ? fill(W.subsTotal, { year: money(Math.round(yr), own, locale) }) : '';
}

$('#title').textContent = lines(lang).title;
$('#goalsTitle').textContent = W.goals;
$('#warrTitle').textContent = W.warr;
$('#subsTitle').textContent = W.subs;
$('#goalAdd').textContent = W.newGoal;
$('#warrAdd').textContent = W.add;
$('#privacy').textContent = W.privacy;
document.documentElement.lang = lang;
document.title = lines(lang).title;
$('#goalAdd').addEventListener('click', () => { editing = editing === 'goal' ? '' : 'goal'; render(); $('#newGoal input')?.focus(); });
$('#warrAdd').addEventListener('click', () => { editing = editing === 'warr' ? '' : 'warr'; render(); $('#newWarr input')?.focus(); });
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
render();
