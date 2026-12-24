// (1.17.0) The page where the places she was told are seen, searched, edited, added and removed (places.html): «¿dónde dejé…?».
// The same book she keeps by voice (place.js, localStorage capri.places). It stays on this phone: nothing goes to her AI or the account.
// The same validation as the voice (sensitive() refuses secrets, the words come from place-core.js) and the same replacing of a thing
// that has the same name (putItem).
import { normalize, sensitive, putItem, removeItem, words_, ageText } from './place-core.js';
import { loadPlaces, savePlaces } from './place.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const SEARCH_FROM = 6; // with fewer items than this there is no search box
const MAX_FIELD = 80;  // letters per field (place-core keeps 80 too)
const I18N = {
  es: { title: 'Dónde dejé mis cosas', kicker: '// DÓNDE LO DEJASTE', intro: 'Aquí ves lo que me has dicho sobre dónde dejas las cosas. Cuando me preguntes «¿dónde dejé el pasaporte?», te lo digo.', how: 'Puedes buscar, editar, añadir o borrar. Se queda en este teléfono: no va a tu IA ni a la cuenta.', add: '+ Añadir', addSave: 'Guardar', thing: 'Cosa', where: 'Dónde está', search: 'Buscar', searchPh: 'llaves, cajón…', edit: 'Editar', close: 'Cerrar', save: 'Guardar cambios', del: 'Borrar', sure: '¿Seguro? Toca otra vez', saved: 'Anotado.', replaced: 'Cambié lo que tenía antes.', deleted: 'Borrado.', needThing: 'Escribe qué cosa es.', needWhere: 'Escribe dónde la dejaste.', tooLong: 'Es muy largo: hasta 80 letras.', noMatch: 'No encuentro nada con eso.', examples: 'Di algo así y lo anoto', ex: ['guardé el pasaporte en el cajón', 'dejé las llaves debajo de la planta', '¿dónde dejé el pasaporte?'] },
  en: { title: 'Where I left things', kicker: '// WHERE YOU LEFT THINGS', intro: 'Here are the things you told me about where you put them. When you ask “where did I put my passport?”, I tell you.', how: 'You can search, edit, add or delete. It stays on this phone: not sent to your AI or your account.', add: '+ Add', addSave: 'Save', thing: 'Thing', where: 'Where it is', search: 'Search', searchPh: 'keys, drawer…', edit: 'Edit', close: 'Close', save: 'Save changes', del: 'Delete', sure: 'Sure? Tap again', saved: 'Noted.', replaced: 'I changed what I had before.', deleted: 'Deleted.', needThing: 'Write what the thing is.', needWhere: 'Write where you left it.', tooLong: 'That’s too long: up to 80 letters.', noMatch: 'I can’t find anything with that.', examples: 'Say something like this and I’ll note it', ex: ['I put my passport in the drawer', 'I left my keys under the plant', 'where did I put my passport?'] },
  fr: { title: 'Où j’ai mis mes affaires', kicker: '// OÙ TU LES AS LAISSÉES', intro: 'Voici ce que tu m’as dit sur l’endroit où tu ranges tes affaires. Quand tu demandes « où j’ai mis mon passeport ? », je te le dis.', how: 'Tu peux chercher, modifier, ajouter ou supprimer. Ça reste sur ce téléphone : rien ne part vers ton IA ni vers le compte.', add: '+ Ajouter', addSave: 'Enregistrer', thing: 'Chose', where: 'Où elle est', search: 'Chercher', searchPh: 'clés, tiroir…', edit: 'Modifier', close: 'Fermer', save: 'Enregistrer les modifications', del: 'Supprimer', sure: 'Sûr ? Touche encore', saved: 'Noté.', replaced: 'J’ai remplacé ce qu’il y avait avant.', deleted: 'Supprimé.', needThing: 'Écris quelle chose c’est.', needWhere: 'Écris où tu l’as mise.', tooLong: 'C’est trop long : 80 lettres maximum.', noMatch: 'Je ne trouve rien avec ça.', examples: 'Dis quelque chose comme ça et je note', ex: ['j’ai mis mon passeport dans le tiroir', 'j’ai laissé mes clés sous la plante', 'où j’ai mis mon passeport ?'] },
  pt: { title: 'Onde deixei minhas coisas', kicker: '// ONDE VOCÊ DEIXOU', intro: 'Aqui está o que você me disse sobre onde deixa as coisas. Quando você me perguntar «onde deixei o passaporte?», eu digo.', how: 'Dá para buscar, editar, adicionar ou apagar. Fica neste celular: não vai para a sua IA nem para a conta.', add: '+ Adicionar', addSave: 'Salvar', thing: 'Coisa', where: 'Onde está', search: 'Buscar', searchPh: 'chaves, gaveta…', edit: 'Editar', close: 'Fechar', save: 'Salvar alterações', del: 'Apagar', sure: 'Tem certeza? Toque de novo', saved: 'Anotado.', replaced: 'Troquei o que tinha antes.', deleted: 'Apagado.', needThing: 'Escreva o que é.', needWhere: 'Escreva onde você deixou.', tooLong: 'É muito longo: até 80 letras.', noMatch: 'Não encontro nada com isso.', examples: 'Diga algo assim e eu anoto', ex: ['guardei o passaporte na gaveta', 'deixei as chaves embaixo da planta', 'onde deixei o passaporte?'] },
  ru: { title: 'Где что лежит', kicker: '// ГДЕ ТЫ ЭТО ОСТАВИЛ(А)', intro: 'Здесь то, что ты мне говорил(а) о том, где что лежит. Когда спросишь «где я положил(а) паспорт?», я отвечу.', how: 'Можно искать, менять, добавлять и удалять. Хранится только на этом телефоне: не уходит ни в ИИ, ни в аккаунт.', add: '+ Добавить', addSave: 'Сохранить', thing: 'Вещь', where: 'Где лежит', search: 'Поиск', searchPh: 'ключи, ящик…', edit: 'Изменить', close: 'Закрыть', save: 'Сохранить изменения', del: 'Удалить', sure: 'Точно? Нажми ещё раз', saved: 'Запомнила.', replaced: 'Заменила то, что было раньше.', deleted: 'Удалено.', needThing: 'Напиши, что это за вещь.', needWhere: 'Напиши, где это лежит.', tooLong: 'Слишком длинно: до 80 букв.', noMatch: 'По этому ничего не нашла.', examples: 'Скажи что-то такое, и я запишу', ex: ['я положила паспорт в ящик', 'ключи лежат под цветком', 'где я положила паспорт?'] },
  vi: { title: 'Mình để đồ ở đâu', kicker: '// BẠN ĐỂ ĐỒ Ở ĐÂU', intro: 'Đây là những gì bạn đã nói với mình về chỗ bạn để đồ. Khi bạn hỏi «hộ chiếu để ở đâu nhỉ?», mình sẽ trả lời.', how: 'Bạn có thể tìm, sửa, thêm hoặc xoá. Chỉ lưu trên điện thoại này: không gửi cho AI hay tài khoản.', add: '+ Thêm', addSave: 'Lưu', thing: 'Đồ vật', where: 'Để ở đâu', search: 'Tìm', searchPh: 'chìa khóa, ngăn kéo…', edit: 'Sửa', close: 'Đóng', save: 'Lưu thay đổi', del: 'Xoá', sure: 'Chắc chưa? Chạm lại lần nữa', saved: 'Mình đã ghi.', replaced: 'Mình đã thay cái ghi trước đó.', deleted: 'Đã xoá.', needThing: 'Hãy ghi đồ vật đó là gì.', needWhere: 'Hãy ghi bạn để ở đâu.', tooLong: 'Dài quá: tối đa 80 chữ.', noMatch: 'Mình không tìm thấy gì với từ đó.', examples: 'Nói kiểu này là mình ghi', ex: ['mình để hộ chiếu trong ngăn kéo', 'chìa khóa nằm dưới chậu cây', 'mình để hộ chiếu ở đâu nhỉ?'] },
  ja: { title: '置いた場所', kicker: '// 置いた場所', intro: 'どこに何を置いたか、話してくれたことだよ。「パスポートどこに置いたっけ？」と聞いてくれたら答えるね。', how: '検索・編集・追加・削除ができるよ。このスマホにだけ残って、AIやアカウントには送られないよ。', add: '+ 追加', addSave: '保存', thing: 'もの', where: '場所', search: '検索', searchPh: '鍵、引き出し…', edit: '編集', close: '閉じる', save: '変更を保存', del: '削除', sure: '本当に？ もう一度タップしてね', saved: '覚えたよ。', replaced: '前に覚えていたものを書き換えたよ。', deleted: '削除したよ。', needThing: 'ものの名前を書いてね。', needWhere: '置いた場所を書いてね。', tooLong: '長すぎるよ。80文字までね。', noMatch: 'それに合うものは見つからないよ。', examples: 'こんなふうに言ってくれたら覚えるよ', ex: ['パスポートは引き出しに置いた', '鍵は植木鉢の下に置いた', 'パスポートをどこに置いたっけ？'] },
  de: { title: 'Wo ich Sachen hinlege', kicker: '// WO DU ES HINGELEGT HAST', intro: 'Hier steht, was du mir über deine Sachen gesagt hast. Wenn du fragst „Wo habe ich meinen Pass hingelegt?“, sage ich es dir.', how: 'Du kannst suchen, bearbeiten, hinzufügen oder löschen. Bleibt auf diesem Handy: geht weder an deine KI noch an das Konto.', add: '+ Hinzufügen', addSave: 'Speichern', thing: 'Sache', where: 'Wo es ist', search: 'Suchen', searchPh: 'Schlüssel, Schublade…', edit: 'Bearbeiten', close: 'Schließen', save: 'Änderungen speichern', del: 'Löschen', sure: 'Sicher? Nochmal tippen', saved: 'Notiert.', replaced: 'Ich habe das vorher Gespeicherte ersetzt.', deleted: 'Gelöscht.', needThing: 'Schreib, was die Sache ist.', needWhere: 'Schreib, wo du sie hingelegt hast.', tooLong: 'Das ist zu lang: bis 80 Buchstaben.', noMatch: 'Dazu finde ich nichts.', examples: 'Sag so etwas, dann merke ich es mir', ex: ['Ich habe den Pass in die Schublade gelegt', 'Der Ersatzschlüssel liegt unter der Pflanze', 'Wo habe ich den Pass hingelegt?'] },
  it: { title: 'Dove ho messo le cose', kicker: '// DOVE LO HAI LASCIATO', intro: 'Ecco quello che mi hai detto su dove metti le cose. Quando mi chiedi «dove ho messo il passaporto?», te lo dico.', how: 'Puoi cercare, modificare, aggiungere o cancellare. Resta su questo telefono: non va alla tua IA né all’account.', add: '+ Aggiungi', addSave: 'Salva', thing: 'Cosa', where: 'Dove si trova', search: 'Cerca', searchPh: 'chiavi, cassetto…', edit: 'Modifica', close: 'Chiudi', save: 'Salva modifiche', del: 'Elimina', sure: 'Sicuro? Tocca ancora', saved: 'Segnato.', replaced: 'Ho sostituito quello di prima.', deleted: 'Eliminato.', needThing: 'Scrivi che cosa è.', needWhere: 'Scrivi dove l’hai lasciata.', tooLong: 'È troppo lungo: fino a 80 lettere.', noMatch: 'Non trovo niente con questo.', examples: 'Dì qualcosa così e lo segno', ex: ['ho messo il passaporto nel cassetto', 'le chiavi sono sotto la pianta', 'dove ho messo il passaporto?'] },
};
const W = I18N[lang];
const $ = (s) => document.querySelector(s);
const notice = (text) => { $('#notice').textContent = text; };
const key = (it) => `${it.t}|${it.what}`;

document.documentElement.lang = lang;
$('#title').textContent = W.title; $('#kicker').textContent = W.kicker; $('#intro').textContent = W.intro; $('#how').textContent = W.how;
$('#addToggle').textContent = W.add; $('#searchLbl').textContent = W.search; $('#search').placeholder = W.searchPh;
$('#addThingLbl').textContent = W.thing; $('#addWhereLbl').textContent = W.where; $('#addSave').textContent = W.addSave;
$('#noMatch').textContent = W.noMatch; $('#examplesTitle').textContent = W.examples;
document.title = W.title;
for (const line of W.ex) { const p = document.createElement('p'); p.className = 'chip'; p.textContent = line; $('#examples').append(p); }

let book = loadPlaces();
let query = '';
let editKey = null;      // the item open for editing (key(it))
let focusEdit = false;   // after «Editar», the thing field takes the focus
let armed = null;        // { key, at }: the delete asked once, a second tap within 4 s deletes

/** The reason a thing is not kept, or '' (the same refusals as the voice: empty, too long, a secret). */
function check(what, where) {
  if (!normalize(what)) return W.needThing;
  if (!normalize(where)) return W.needWhere;
  if (what.length > MAX_FIELD || where.length > MAX_FIELD) return W.tooLong;
  if (sensitive(`${what} ${where}`)) return words_(lang).refusedSecret;
  return '';
}

/** What a stored result says: the book is full (the oldest went), the same thing was replaced, or it is new. */
function done(r, okText) {
  book = r.book;
  savePlaces(book);
  notice(r.dropped ? words_(lang).full : r.old ? W.replaced : okText);
}

function saveEdit(it, what, where) {
  const bad = check(what, where);
  if (bad) return notice(bad);
  editKey = null;
  done(putItem(removeItem(book, it), { what, where }, Date.now()), W.saved);
  render();
}

function removeThing(it) {
  const k = key(it);
  if (!armed || armed.key !== k || Date.now() - armed.at > 4000) {
    // two taps (a system dialog may not show in this page): the first asks, the second deletes
    armed = { key: k, at: Date.now() };
    notice(W.sure);
    return render();
  }
  armed = null; editKey = null;
  book = removeItem(book, it);
  savePlaces(book);
  notice(W.deleted);
  render();
}

function label(text, forId) {
  const l = document.createElement('label');
  l.htmlFor = forId; l.textContent = text;
  return l;
}

function field(id, value) {
  const i = document.createElement('input');
  i.type = 'text'; i.id = id; i.value = value; i.maxLength = MAX_FIELD; i.autocomplete = 'off';
  return i;
}

function editForm(it) {
  const box = document.createElement('div');
  box.className = 'editing';
  const thing = field('edThing', it.what);
  const where = field('edWhere', it.where);
  const save = document.createElement('button'); save.type = 'button'; save.className = 'btn primary'; save.textContent = W.save;
  const del = document.createElement('button'); del.type = 'button'; del.className = 'btn danger'; del.textContent = armed?.key === key(it) ? W.sure : W.del;
  save.addEventListener('click', () => saveEdit(it, thing.value.trim(), where.value.trim()));
  del.addEventListener('click', () => removeThing(it));
  const actions = document.createElement('div'); actions.className = 'actions';
  actions.append(save, del);
  box.append(label(W.thing, 'edThing'), thing, label(W.where, 'edWhere'), where, actions);
  return box;
}

function card(it) {
  const k = key(it);
  const open = editKey === k;
  const box = document.createElement('article');
  box.className = 'card';
  const title = document.createElement('h2'); title.textContent = it.what;
  const where = document.createElement('p'); where.textContent = it.where;
  const age = document.createElement('p'); age.className = 'muted'; age.textContent = ageText(lang, it.t);
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'btn';
  toggle.textContent = open ? W.close : W.edit;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.addEventListener('click', () => {
    editKey = open ? null : k; armed = null; focusEdit = !open;
    render();
  });
  const actions = document.createElement('div'); actions.className = 'actions';
  actions.append(toggle);
  box.append(title, where, age, actions);
  if (open) box.append(editForm(it));
  return box;
}

function render() {
  const all = [...book.items].sort((a, b) => b.t - a.t); // newest first
  if (all.length < SEARCH_FROM) { query = ''; $('#search').value = ''; }
  $('#searchBox').hidden = all.length < SEARCH_FROM;
  const q = normalize(query);
  const shown = q ? all.filter((it) => normalize(`${it.what} ${it.where}`).includes(q)) : all;
  $('#noMatch').hidden = !(all.length && !shown.length);
  $('#examplesBox').hidden = all.length > 0;
  $('#list').replaceChildren(...shown.map(card));
  if (focusEdit) { focusEdit = false; $('#edThing')?.focus(); }
}

$('#search').addEventListener('input', (e) => { query = e.target.value; render(); });

$('#addToggle').addEventListener('click', () => {
  const open = $('#addBox').hidden;
  $('#addBox').hidden = !open;
  $('#addToggle').setAttribute('aria-expanded', String(open));
  if (open) $('#addThing').focus();
});

$('#addSave').addEventListener('click', () => {
  const what = $('#addThing').value.trim(), where = $('#addWhere').value.trim();
  const bad = check(what, where);
  if (bad) return notice(bad);
  done(putItem(book, { what, where }, Date.now()), W.saved);
  $('#addThing').value = ''; $('#addWhere').value = '';
  $('#addBox').hidden = true; $('#addToggle').setAttribute('aria-expanded', 'false');
  render();
});

$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
render();
