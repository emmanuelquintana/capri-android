// (1.17) The page where your lists are (lists.html): one list at a time, its items to tick off, add, or take away. The same book
// she keeps by voice (lists.js, localStorage capri.lists). Nothing here goes to an AI; while the app is locked it shows only her lock line.
import { load, save } from './lists.js';
import { addItems, markDone, removeItems, clearDone, clearAll, createList, listKeyFor, liveOf, MAX_LISTS, MAX_NAME, MAX_TEXT, DEFAULT_KEY, defaultName, norm } from './lists-core.js';
import { lockedLine } from './lock.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(String(navigator.language).slice(0, 2)) ? String(navigator.language).slice(0, 2) : 'es');
const I18N = {
  es: { title: 'Listas', kicker: '// TUS LISTAS', intro: 'Lo que anotas aquí se queda en tu celular y en tu copia de la cuenta. Tacha con el dedo o dímelo.', how: 'Dime «Capri, agrega leche al súper», «¿qué me falta?» o «ya compré la leche».', add: 'Agrega cosas (separadas por coma)', addBtn: 'Agregar', clearDone: 'Limpiar lo marcado', newList: '+ Nueva lista', rename: 'Renombrar', del: 'Borrar lista', sure: '¿Borrar la lista y todo lo que tiene?', empty: 'Esta lista está vacía.', noLists: 'Todavía no tienes listas. Crea una o di «Capri, agrega leche al súper».', examples: 'Ejemplos para empezar', name: 'Nombre de la lista', save: 'Guardar', cancel: 'Cancelar', saved: 'Guardada.', deleted: 'Borrada.', cleared: 'Limpio lo marcado.', added: 'Agregado.', needName: 'Ponle un nombre.', exists: 'Ya tienes una lista con ese nombre.', max: 'Ya tienes el máximo de listas. Borra una.', full: 'Esa lista ya está llena.', tooLong: 'Eso es muy largo (máximo 80 letras).', remove: 'Quitar', checked: 'Marcado', unchecked: 'Sin marcar', say: 'Dilo así: «Capri, agrega leche a {list}»', notFound: 'No encontré eso en la lista.' },
  en: { title: 'Lists', kicker: '// YOUR LISTS', intro: 'What you write here stays on your phone and in your account copy. Tap to tick off, or just tell me.', how: 'Say “Capri, add milk to the groceries”, “what am I missing?” or “I got the milk”.', add: 'Add things (separate with commas)', addBtn: 'Add', clearDone: 'Clear what’s ticked', newList: '+ New list', rename: 'Rename', del: 'Delete list', sure: 'Delete the list and everything on it?', empty: 'This list is empty.', noLists: 'You have no lists yet. Make one, or say “Capri, add milk to the groceries”.', examples: 'Examples to start', name: 'List name', save: 'Save', cancel: 'Cancel', saved: 'Saved.', deleted: 'Deleted.', cleared: 'Cleared what was ticked.', added: 'Added.', needName: 'Give it a name.', exists: 'You already have a list with that name.', max: 'You have the most lists allowed. Delete one.', full: 'That list is full.', tooLong: 'That’s too long (80 characters at most).', remove: 'Remove', checked: 'Ticked', unchecked: 'Not ticked', say: 'Say it like this: “Capri, add milk to {list}”', notFound: 'I didn’t find that on the list.' },
  fr: { title: 'Listes', kicker: '// TES LISTES', intro: 'Ce que tu notes ici reste sur ton téléphone et dans ta copie de compte. Touche pour cocher, ou dis-le-moi.', how: 'Dis « Capri, ajoute du lait aux courses », « qu’est-ce qu’il me manque ? » ou « j’ai acheté le lait ».', add: 'Ajoute des choses (séparées par des virgules)', addBtn: 'Ajouter', clearDone: 'Vider ce qui est coché', newList: '+ Nouvelle liste', rename: 'Renommer', del: 'Supprimer la liste', sure: 'Supprimer la liste et tout ce qu’elle contient ?', empty: 'Cette liste est vide.', noLists: 'Tu n’as pas encore de listes. Crée-en une, ou dis « Capri, ajoute du lait aux courses ».', examples: 'Exemples pour commencer', name: 'Nom de la liste', save: 'Enregistrer', cancel: 'Annuler', saved: 'Enregistrée.', deleted: 'Supprimée.', cleared: 'Ce qui était coché est vidé.', added: 'Ajouté.', needName: 'Donne-lui un nom.', exists: 'Tu as déjà une liste avec ce nom.', max: 'Tu as le maximum de listes. Supprimes-en une.', full: 'Cette liste est pleine.', tooLong: 'C’est trop long (80 caractères au maximum).', remove: 'Retirer', checked: 'Coché', unchecked: 'Non coché', say: 'Dis : « Capri, ajoute du lait à {list} »', notFound: 'Je ne trouve pas ça sur la liste.' },
  pt: { title: 'Listas', kicker: '// SUAS LISTAS', intro: 'O que você anota aqui fica no seu celular e na sua cópia da conta. Toque para riscar, ou me diga.', how: 'Diga «Capri, anota leite nas compras», «o que falta?» ou «já comprei o leite».', add: 'Adicione coisas (separadas por vírgula)', addBtn: 'Adicionar', clearDone: 'Limpar o marcado', newList: '+ Nova lista', rename: 'Renomear', del: 'Apagar lista', sure: 'Apagar a lista e tudo o que tem nela?', empty: 'Esta lista está vazia.', noLists: 'Você ainda não tem listas. Crie uma ou diga «Capri, anota leite nas compras».', examples: 'Exemplos para começar', name: 'Nome da lista', save: 'Salvar', cancel: 'Cancelar', saved: 'Salva.', deleted: 'Apagada.', cleared: 'Limpei o que estava marcado.', added: 'Adicionado.', needName: 'Dê um nome.', exists: 'Você já tem uma lista com esse nome.', max: 'Você tem o máximo de listas. Apague uma.', full: 'Essa lista está cheia.', tooLong: 'Isso é longo demais (no máximo 80 letras).', remove: 'Tirar', checked: 'Marcado', unchecked: 'Não marcado', say: 'Diga assim: «Capri, anota leite em {list}»', notFound: 'Não encontrei isso na lista.' },
  ru: { title: 'Списки', kicker: '// ТВОИ СПИСКИ', intro: 'Всё, что ты записываешь здесь, остаётся на телефоне и в копии аккаунта. Нажми, чтобы вычеркнуть, или скажи мне.', how: 'Скажи «Капри, добавь молоко в покупки», «что нужно купить?» или «купил молоко».', add: 'Добавь вещи (через запятую)', addBtn: 'Добавить', clearDone: 'Убрать отмеченное', newList: '+ Новый список', rename: 'Переименовать', del: 'Удалить список', sure: 'Удалить список и всё, что в нём?', empty: 'Этот список пустой.', noLists: 'Списков пока нет. Создай или скажи «Капри, добавь молоко в покупки».', examples: 'Примеры для начала', name: 'Название списка', save: 'Сохранить', cancel: 'Отмена', saved: 'Сохранено.', deleted: 'Удалено.', cleared: 'Отмеченное убрано.', added: 'Добавлено.', needName: 'Дай название.', exists: 'Список с таким названием уже есть.', max: 'Достигнут максимум списков. Удали один.', full: 'Список полный.', tooLong: 'Слишком длинно (не больше 80 знаков).', remove: 'Убрать', checked: 'Отмечено', unchecked: 'Не отмечено', say: 'Скажи так: «Капри, добавь молоко в {list}»', notFound: 'Этого нет в списке.' },
  vi: { title: 'Danh sách', kicker: '// DANH SÁCH CỦA BẠN', intro: 'Những gì bạn ghi ở đây được giữ trên điện thoại và trong bản sao tài khoản. Chạm để gạch, hoặc cứ nói với mình.', how: 'Hãy nói «Capri, thêm sữa vào đi chợ», «còn thiếu gì?» hoặc «đã mua sữa».', add: 'Thêm món (cách nhau bằng dấu phẩy)', addBtn: 'Thêm', clearDone: 'Dọn món đã đánh dấu', newList: '+ Danh sách mới', rename: 'Đổi tên', del: 'Xoá danh sách', sure: 'Xoá danh sách và mọi thứ trong đó?', empty: 'Danh sách này đang trống.', noLists: 'Bạn chưa có danh sách nào. Tạo một cái hoặc nói «Capri, thêm sữa vào đi chợ».', examples: 'Ví dụ để bắt đầu', name: 'Tên danh sách', save: 'Lưu', cancel: 'Huỷ', saved: 'Đã lưu.', deleted: 'Đã xoá.', cleared: 'Đã dọn món đã đánh dấu.', added: 'Đã thêm.', needName: 'Hãy đặt tên.', exists: 'Bạn đã có danh sách với tên này.', max: 'Bạn đã có tối đa số danh sách. Xoá bớt một cái.', full: 'Danh sách này đã đầy.', tooLong: 'Dài quá (tối đa 80 ký tự).', remove: 'Bỏ', checked: 'Đã đánh dấu', unchecked: 'Chưa đánh dấu', say: 'Hãy nói: «Capri, thêm sữa vào {list}»', notFound: 'Mình không thấy món đó trong danh sách.' },
  ja: { title: 'リスト', kicker: '// あなたのリスト', intro: 'ここに書いたものは、このスマホとアカウントのコピーに残るよ。タップで完了、または声で言ってね。', how: '「Capri、牛乳を買い物リストに追加して」「足りないものは？」「牛乳買った」と言ってね。', add: '追加（カンマで区切ってね）', addBtn: '追加', clearDone: 'チェックしたものを消す', newList: '+ 新しいリスト', rename: '名前を変える', del: 'リストを削除', sure: 'リストと中身を全部消す？', empty: 'このリストは空っぽだよ。', noLists: 'まだリストがないよ。作るか、「Capri、牛乳を買い物リストに追加して」と言ってね。', examples: 'はじめの例', name: 'リストの名前', save: '保存', cancel: 'やめる', saved: '保存したよ。', deleted: '削除したよ。', cleared: 'チェックしたものを消したよ。', added: '追加したよ。', needName: '名前をつけてね。', exists: '同じ名前のリストがあるよ。', max: 'リストが上限だよ。1つ削除してね。', full: 'そのリストはいっぱいだよ。', tooLong: '長すぎるよ（80文字まで）。', remove: '外す', checked: 'チェック済み', unchecked: '未チェック', say: '「Capri、{list}に牛乳を追加して」と言ってね', notFound: 'リストに見つからなかったよ。' },
  de: { title: 'Listen', kicker: '// DEINE LISTEN', intro: 'Was du hier schreibst, bleibt auf deinem Handy und in deiner Kontokopie. Tippen zum Abhaken, oder sag es mir.', how: 'Sag „Capri, füge Milch zum Einkauf hinzu“, „was fehlt mir?“ oder „Milch gekauft“.', add: 'Sachen hinzufügen (mit Komma trennen)', addBtn: 'Hinzufügen', clearDone: 'Abgehaktes leeren', newList: '+ Neue Liste', rename: 'Umbenennen', del: 'Liste löschen', sure: 'Liste und alles darin löschen?', empty: 'Diese Liste ist leer.', noLists: 'Du hast noch keine Listen. Leg eine an oder sag „Capri, füge Milch zum Einkauf hinzu“.', examples: 'Beispiele zum Start', name: 'Listenname', save: 'Speichern', cancel: 'Abbrechen', saved: 'Gespeichert.', deleted: 'Gelöscht.', cleared: 'Abgehaktes ist weg.', added: 'Hinzugefügt.', needName: 'Gib ihr einen Namen.', exists: 'Du hast schon eine Liste mit diesem Namen.', max: 'Du hast die maximale Anzahl Listen. Lösch eine.', full: 'Diese Liste ist voll.', tooLong: 'Das ist zu lang (höchstens 80 Zeichen).', remove: 'Entfernen', checked: 'Abgehakt', unchecked: 'Nicht abgehakt', say: 'Sag: „Capri, füge Milch zu {list} hinzu“', notFound: 'Das finde ich nicht auf der Liste.' },
  it: { title: 'Liste', kicker: '// LE TUE LISTE', intro: 'Quello che scrivi qui resta sul telefono e nella copia dell’account. Tocca per spuntare, o dimmelo a voce.', how: 'Di’ «Capri, aggiungi latte alla spesa», «cosa manca?» o «ho comprato il latte».', add: 'Aggiungi cose (separate da virgole)', addBtn: 'Aggiungi', clearDone: 'Pulisci ciò che è spuntato', newList: '+ Nuova lista', rename: 'Rinomina', del: 'Elimina lista', sure: 'Eliminare la lista e tutto ciò che contiene?', empty: 'Questa lista è vuota.', noLists: 'Non hai ancora liste. Creane una o di’ «Capri, aggiungi latte alla spesa».', examples: 'Esempi per iniziare', name: 'Nome della lista', save: 'Salva', cancel: 'Annulla', saved: 'Salvata.', deleted: 'Eliminata.', cleared: 'Ho pulito ciò che era spuntato.', added: 'Aggiunto.', needName: 'Dalle un nome.', exists: 'Hai già una lista con quel nome.', max: 'Hai il massimo di liste. Eliminane una.', full: 'Questa lista è piena.', tooLong: 'È troppo lungo (massimo 80 caratteri).', remove: 'Togli', checked: 'Spuntato', unchecked: 'Non spuntato', say: 'Di’ così: «Capri, aggiungi latte a {list}»', notFound: 'Non trovo quella cosa nella lista.' },
};
const W = I18N[lang];
const EXAMPLES = {
  es: [['Súper', ['leche', 'huevos', 'pan']], ['Regalos', ['algo para mamá']]],
  en: [['Groceries', ['milk', 'eggs', 'bread']], ['Gifts', ['something for mom']]],
  fr: [['Courses', ['lait', 'œufs', 'pain']], ['Cadeaux', ['un truc pour maman']]],
  pt: [['Compras', ['leite', 'ovos', 'pão']], ['Presentes', ['algo para a mãe']]],
  ru: [['Покупки', ['молоко', 'яйца', 'хлеб']], ['Подарки', ['что-нибудь маме']]],
  vi: [['Đi chợ', ['sữa', 'trứng', 'bánh mì']], ['Quà', ['gì đó cho mẹ']]],
  ja: [['買い物', ['牛乳', '卵', 'パン']], ['プレゼント', ['お母さんへ']]],
  de: [['Einkauf', ['Milch', 'Eier', 'Brot']], ['Geschenke', ['etwas für Mama']]],
  it: [['Spesa', ['latte', 'uova', 'pane']], ['Regali', ['qualcosa per mamma']]],
};
const $ = (s) => document.querySelector(s);
const notice = (text) => { $('#notice').textContent = text; };
document.documentElement.lang = lang;
document.title = W.title;
$('#title').textContent = W.title; $('#kicker').textContent = W.kicker; $('#intro').textContent = W.intro; $('#how').textContent = W.how;
$('#newList').textContent = W.newList; $('#newName').placeholder = W.name; $('#newSave').textContent = W.save; $('#add').placeholder = W.add; $('#addBtn').textContent = W.addBtn; $('#examplesTitle').textContent = W.examples;

let book = load();
let current = null; // the key of the list on screen
let armed = { list: 0, item: 0 }; // two taps: the first asks, the second does it (a system dialog may not show in this page)
const lockLine = lockedLine();

function liveLists() { return liveOf(book); }
function listNow() {
  const all = liveLists();
  if (!all.length) return null;
  return all.find((l) => l.key === current) || all.find((l) => l.key === DEFAULT_KEY) || all[0];
}
function commit(next) { book = next; save(book); }
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

function chips() {
  const row = $('#chips');
  row.replaceChildren();
  const all = liveLists();
  const now = listNow();
  for (const l of all) {
    const b = el('button', 'chip' + (now && now.key === l.key ? ' on' : ''), l.name);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(!!(now && now.key === l.key)));
    b.addEventListener('click', () => { current = l.key; armed = { list: 0, item: 0 }; render(); });
    row.append(b);
  }
}

function row(list, it) {
  const li = el('li', 'row');
  const box = el('button', 'tick' + (it.d ? ' done' : ''));
  box.type = 'button';
  box.setAttribute('role', 'checkbox');
  box.setAttribute('aria-checked', String(!!it.d));
  box.setAttribute('aria-label', `${it.t} — ${it.d ? W.checked : W.unchecked}`);
  box.append(el('span', 'mark', it.d ? '✓' : ''), el('span', 'word', it.t));
  box.addEventListener('click', () => {
    if (it.d) { // ticked off by mistake: back on the list
      const cur = book.lists[list.key];
      commit({ ...book, lists: { ...book.lists, [list.key]: { ...cur, items: { ...cur.items, [it.k]: { ...cur.items[it.k], d: 0, at: Date.now() } } } } });
    } else {
      const r = markDone(book, list.key, [it.t]);
      if (r.done.length) commit(r.book);
    }
    render();
  });
  const x = el('button', 'x', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', `${W.remove} ${it.t}`);
  x.addEventListener('click', () => { commit(removeItems(book, list.key, [it.t]).book); notice(W.deleted); render(); });
  li.append(box, x);
  return li;
}

function card(list) {
  const box = el('section', 'card');
  const head = el('div', 'head');
  head.append(el('h2', 'listname', list.name));
  const actions = el('div', 'actions');
  const ren = el('button', 'btn', W.rename); ren.type = 'button';
  const del = el('button', 'btn danger', W.del); del.type = 'button';
  const clr = el('button', 'btn', W.clearDone); clr.type = 'button';
  ren.addEventListener('click', () => {
    // the name turns into a field (no dialog: a system box may not show in this page)
    const field = el('input'); field.value = list.name; field.maxLength = MAX_NAME; field.setAttribute('aria-label', W.name);
    const ok = el('button', 'btn primary', W.save); ok.type = 'button';
    const save2 = () => {
      const n = field.value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
      if (!n) return notice(W.needName);
      if (liveLists().some((l) => l.key !== list.key && norm(l.name) === norm(n))) return notice(W.exists);
      commit({ ...book, lists: { ...book.lists, [list.key]: { ...book.lists[list.key], name: n, at: Date.now() } } });
      notice(W.saved); render();
    };
    ok.addEventListener('click', save2);
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save2(); } });
    head.replaceChildren(field, ok);
    field.focus();
  });
  del.addEventListener('click', () => {
    if (Date.now() - armed.list > 4000) { armed.list = Date.now(); del.textContent = W.sure; notice(W.sure); return; }
    commit(clearAll(book, list.key)); current = null; armed = { list: 0, item: 0 }; notice(W.deleted); render();
  });
  clr.addEventListener('click', () => {
    const r = clearDone(book, list.key);
    if (!r.n) return notice(W.cleared);
    commit(r.book); notice(W.cleared); render();
  });
  actions.append(clr, ren, del);
  head.append(actions);
  box.append(head);
  const ul = el('ul', 'rows');
  ul.setAttribute('role', 'list');
  const shown = list.items.filter((i) => !i.d).concat(list.items.filter((i) => i.d));
  if (!shown.length) ul.append(el('li', 'muted', W.empty));
  for (const it of shown) ul.append(row(list, { ...it, k: it.k }));
  box.append(ul);
  const sayIt = el('p', 'muted', W.say.replace('{list}', list.name));
  box.append(sayIt);
  return box;
}

function render() {
  const locked = !!lockLine;
  $('#lock').hidden = !locked;
  $('#lock').textContent = locked ? (typeof lockLine === 'string' ? lockLine : W.notFound) : '';
  $('#main').hidden = locked;
  if (locked) return;
  book = load();
  const now = listNow();
  current = now ? now.key : null;
  chips();
  const board = $('#board');
  board.replaceChildren();
  $('#empty').hidden = !!now;
  $('#empty').textContent = W.noLists;
  if (now) board.append(card(now));
  $('#addForm').hidden = !now;
}

function addTexts(raw) {
  return String(raw || '').split(',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
$('#addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const now = listNow();
  if (!now) return;
  const input = $('#add');
  const texts = addTexts(input.value);
  if (!texts.length) return;
  const long = texts.find((t) => t.length > MAX_TEXT);
  if (long) return notice(W.tooLong);
  const r = addItems(book, { key: now.key, name: now.name }, texts);
  if (r.full && !r.added.length) return notice(W.full);
  if (r.added.length || r.there.length) commit(r.book);
  input.value = '';
  notice(r.added.length ? W.added : W.saved);
  render();
  $('#add').focus();
});

$('#newList').addEventListener('click', () => {
  const f = $('#newForm');
  f.hidden = !f.hidden;
  if (!f.hidden) $('#newName').focus();
});
$('#newForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = $('#newName').value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  if (!n) return notice(W.needName);
  const key = listKeyFor(n);
  const r = createList(book, { key, name: key === DEFAULT_KEY ? defaultName(lang) : n });
  if (r.existed) return notice(W.exists);
  if (r.full) return notice(W.max);
  commit(r.book); current = key; $('#newName').value = ''; $('#newForm').hidden = true; notice(W.saved); render();
});

for (const [name, items] of EXAMPLES[lang]) {
  const b = el('button', 'chip', `+ ${name}`); b.type = 'button';
  b.addEventListener('click', () => {
    const key = listKeyFor(name);
    const r = createList(book, { key, name: key === DEFAULT_KEY ? defaultName(lang) : name });
    if (r.existed || r.full) { current = key; return render(); }
    commit(addItems(r.book, { key, name: key === DEFAULT_KEY ? defaultName(lang) : name }, items).book); current = key; render();
  });
  $('#examples').append(b);
}
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });
window.addEventListener('storage', (e) => { if (e.key === 'capri.lists') render(); });
render();
