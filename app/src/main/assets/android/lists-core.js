// (1.17) "Capri, agrega leche al súper": your lists, by voice or in her chat. The pure part (no window, no bridge), so it runs in
// Node too (tools/tests/lists-core.test.mjs). lists.js keeps the book (localStorage «capri.lists», mirrored in memory.json as
// `lists`) and lists-page.js shows it. Nothing here is sent to an AI.
//   parse(text, lang):  what was meant: { kind: 'add'|'show'|'done'|'remove'|'clearDone'|'clearAll'|'create'|'lists', … } or null
//   words(lang):        her lines, per language
//   merge / prune / addItems / markDone / removeItems / clearDone / clearAll / createList / openItems: the book
//   packLink / unpackLink: the text that goes over the phone ↔ PC link (k: 'lists'), checked on arrival

export const MAX_LISTS = 20;
export const MAX_ITEMS = 200;
export const MAX_TEXT = 80;
export const MAX_NAME = 40;
export const TOMB_MS = 30 * 86400_000;
export const MAX_LINK = 150 * 1024;
export const LINK_HEAD = 'capri-lists/1\n';
export const DEFAULT_KEY = 'shopping';
export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

// ---------- words, as they're typed or said: accents and capitals folded, one character in, one character out ----------
export const fold = (raw) => String(raw ?? '').normalize('NFC').split('').map((c) => {
  const base = c.normalize('NFD')[0];
  return (/[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/.test(base) ? base : c).toLowerCase();
}).join('');

/** The key that compares two names or two items: "Leche", "leches" and "leche " are the same. */
export const norm = (raw) => fold(raw).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export const itemKey = (raw) => norm(raw).split(' ').map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');

const SHOP_NAMES = ['super', 'supermercado', 'supermercados', 'compras', 'compra', 'mercado', 'despensa', 'grocery', 'groceries', 'shopping', 'courses', 'mercearia', 'supermercato', 'spesa', 'einkauf', 'einkaufsliste', 'lebensmittel', 'supermarket', 'produtos', 'продукты', 'покупки', 'cibo', 'epicerie', 'supermarche', 'di cho', 'mua sam', 'покупок', 'покупки'];
const SHOP = new Set(SHOP_NAMES);
const isShop = (k) => SHOP.has(k) || /^покупк/u.test(k);
/** The list a name means: the shopping list (the default one) for the words above, else the name itself. */
export const listKeyFor = (name) => (!name || SHOP.has(norm(name)) ? DEFAULT_KEY : norm(name).slice(0, MAX_NAME));

const LIST = new Set(['lista', 'listas', 'list', 'lists', 'liste', 'listes', 'elenco', 'spisok', 'список', 'listen', 'lijst', 'einkaufsliste']);
const isList = (t) => LIST.has(t) || /^списк/u.test(t);
const SEP = new Set([',', ';', '、', '，', 'と', 'y', 'e', 'and', 'et', 'und', 'и', 'ou', 'oder', 'hoac', 'va', '&']);
const PREP = new Set(['a', 'al', 'en', 'de', 'del', 'para', 'sobre', 'dans', 'sur', 'au', 'na', 'no', 'ao', 'em', 'in', 'im', 'nel', 'nella', 'zur', 'zu', 'auf', 'to', 'on', 'into', 'for', 'from', 'my', 'the', 'vao', 'trong', 'в', 'во', 'на', 'из', 'от', 'к', 'di', 'da', 'su', 'bei', 'pour', 'of', 'aux', 'au', 'zum', 'alla', 'dalla', 'dal', 'von', 'nell', 'khoi']);
const ART = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'the', 'a', 'an', 'some', 'of', 'de', 'del', 'le', 'les', 'du', 'des', 'um', 'uma', 'uns', 'umas', 'der', 'die', 'das', 'ein', 'eine', 'einen', 'il', 'lo', 'gli', 'i', 'di', 'della', 'mi', 'mis', 'my', 'tu', 'tus', 'su', 'sus', 'alguna', 'algun', 'algo', 'poco', 'poquito', 'nhung', 'mot', 'cac', 'o', 'os', 'ich', 'habe', 'hab', 'wir', 'haben', 'yo', 'eu', 'je', 'quelques', 'quelque', 'algunos', 'algunas', 'nuestro', 'nuestra', 'mon', 'ma', 'mes', 'meu', 'minha', 'meus', 'meine', 'mein']);
const TRAIL = new Set(['aus', 'hinzu', 'dazu', 'ist', 'alle', 'khoi', 'zum', 'aux', 'alla', 'dalla', 'von', 'zur']);
const NAMEPRE = new Set(['della', 'dello', 'dei', 'delle', 'degli', 'chiamata', 'chiamato', 'appelee', 'appelle', 'appele', 'de', 'del', 'para', 'llamada', 'llamado', 'llamados', 'llamadas', 'called', 'named', 'of', 'for', 'nommee', 'nomme', 'chamada', 'chamado', 'namens', 'heisst', 'di', 'da', 'dla', 'для', 'the', 'la', 'el', 'un', 'una', 'mit', 'pour', 'per', 'nombre', 'name', 'ten', 'tên', 'là', 'con']);
// what she won't take as a list item: reminders, money, music, calls, notes, time, the rest of her features
const NOT = /(?<![\p{L}])(?:recuerd|remind|rappel|lembr|erinner|ricord|напомн|nhac|リマインド|alarm|alarme|wecker|sveglia|temporiz|timer|minuteur|cronometr|gast(?:e|o|os|ar|aste)|expens|spent|spend|depens|pagu|pago|payment|paiement|pagamento|расход|трат|tiêu|chi tieu|支出|出費|ausgab|musi|cancion|song|chanson|playlist|reproduc|pelicul|video|podcast|rutina|routine|rutin|memoria|memory|llam(?!ad|ado|ados|adas)|call|appel|chama|ruf|звон|gọi|電話|anruf|nota|note|mensaje|message|nachricht|evento|event|calendar|contact|correo|imagen|image|dibuj|recibo|receipt|limit|presupuesto|budget|moneda|currency|hora|tiempo|temps|clima|weather|habit|habito|habitude|gewohn|abitud|привычк|thoi quen|習慣|agenda|calendari|cita|reunion|meeting|appointment|dentista|doctor|lunes|martes|miercoles|jueves|viernes|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/iu;
const BAD_TIME = /^(?:tiempo|temps|tempo|time|zeit|thoi gian|時間|время|rato|minuto|hora)(?![\p{L}])/iu;

// ---------- her words ----------
const S = {
  es: {
    defaultName: 'Súper', added1: 'Anotado en {list}: {items}.', addedN: 'Anotados en {list}: {items}.', there: 'Eso ya estaba en {list}: {items}.',
    shown: 'En {list} tienes: {items}.', shownMore: 'y {n} más.', empty: 'La lista {list} está vacía. Di «Capri, agrega leche al súper».',
    doneOk: 'Tachado en {list}: {items}.', notFound: 'No encuentro {items} en {list}.', removed: 'Quité de {list}: {items}.',
    clearedDone: 'Limpié lo comprado de {list}: {n} cosas.', clearedNone: 'En {list} no hay nada marcado.', askClearAll: '¿Borro toda la lista {list}? Di «sí» para confirmar.',
    clearedAll: 'Listo, borré la lista {list}.', cancelClear: 'Va, no borro nada.', created: 'Lista nueva: {list}. Ya puedes agregar cosas.',
    existsAlready: 'Ya tienes la lista {list}.', noLists: 'Todavía no tienes listas. Di «agrega leche al súper» y la creo.', lists: 'Tus listas: {names}.',
    full: 'Esa lista ya está llena. Tacha o borra algo.', fullLists: 'Ya tienes el máximo de listas. Borra una.', tooLong: 'Eso es muy largo para una lista, choom. Dilo más corto.',
    noItems: '¿Qué agrego? Di algo, como «agrega leche».', noSuchList: 'No tengo una lista que se llame {list}.', and: ' y ',
  },
  en: {
    defaultName: 'Groceries', added1: 'Added to {list}: {items}.', addedN: 'Added to {list}: {items}.', there: 'Already on {list}: {items}.',
    shown: 'On {list} you have: {items}.', shownMore: 'and {n} more.', empty: 'The list {list} is empty. Say “Capri, add milk to the groceries”.',
    doneOk: 'Crossed off on {list}: {items}.', notFound: 'I can’t find {items} on {list}.', removed: 'Removed from {list}: {items}.',
    clearedDone: 'Cleared what you got from {list}: {n} things.', clearedNone: 'Nothing is checked off on {list}.', askClearAll: 'Delete the whole list {list}? Say “yes” to confirm.',
    clearedAll: 'Done, I deleted the list {list}.', cancelClear: 'Okay, I’m not deleting anything.', created: 'New list: {list}. You can add things now.',
    existsAlready: 'You already have the list {list}.', noLists: 'You have no lists yet. Say “add milk to the groceries” and I’ll make it.', lists: 'Your lists: {names}.',
    full: 'That list is full. Cross something off or delete something.', fullLists: 'You have the most lists allowed. Delete one.', tooLong: 'That’s too long for a list, choom. Say it shorter.',
    noItems: 'What should I add? Say something, like “add milk”.', noSuchList: 'I don’t have a list called {list}.', and: ' and ',
  },
  fr: {
    defaultName: 'Courses', added1: 'Ajouté à {list} : {items}.', addedN: 'Ajoutés à {list} : {items}.', there: 'Déjà sur {list} : {items}.',
    shown: 'Sur {list} tu as : {items}.', shownMore: 'et {n} de plus.', empty: 'La liste {list} est vide. Dis « Capri, ajoute du lait aux courses ».',
    doneOk: 'Barré sur {list} : {items}.', notFound: 'Je ne trouve pas {items} sur {list}.', removed: 'Retiré de {list} : {items}.',
    clearedDone: 'J’ai vidé ce qui est coché sur {list} : {n} choses.', clearedNone: 'Rien n’est coché sur {list}.', askClearAll: 'J’efface toute la liste {list} ? Dis « oui » pour confirmer.',
    clearedAll: 'C’est fait, j’ai effacé la liste {list}.', cancelClear: 'D’accord, je n’efface rien.', created: 'Nouvelle liste : {list}. Tu peux ajouter des choses.',
    existsAlready: 'Tu as déjà la liste {list}.', noLists: 'Tu n’as pas encore de listes. Dis « ajoute du lait aux courses » et je la crée.', lists: 'Tes listes : {names}.',
    full: 'Cette liste est pleine. Barre ou supprime quelque chose.', fullLists: 'Tu as le maximum de listes. Supprimes-en une.', tooLong: 'C’est trop long pour une liste, choum. Dis-le plus court.',
    noItems: 'Qu’est-ce que j’ajoute ? Dis quelque chose, comme « ajoute du lait ».', noSuchList: 'Je n’ai pas de liste qui s’appelle {list}.', and: ' et ',
  },
  pt: {
    defaultName: 'Compras', added1: 'Anotado em {list}: {items}.', addedN: 'Anotados em {list}: {items}.', there: 'Isso já estava em {list}: {items}.',
    shown: 'Em {list} você tem: {items}.', shownMore: 'e mais {n}.', empty: 'A lista {list} está vazia. Diga «Capri, agrega leite nas compras».',
    doneOk: 'Riscado em {list}: {items}.', notFound: 'Não encontro {items} em {list}.', removed: 'Tirei de {list}: {items}.',
    clearedDone: 'Limpei o que já foi comprado de {list}: {n} coisas.', clearedNone: 'Em {list} não tem nada marcado.', askClearAll: 'Apago a lista toda {list}? Diga «sim» para confirmar.',
    clearedAll: 'Pronto, apaguei a lista {list}.', cancelClear: 'Certo, não apago nada.', created: 'Lista nova: {list}. Já pode adicionar coisas.',
    existsAlready: 'Você já tem a lista {list}.', noLists: 'Você ainda não tem listas. Diga «anota leite nas compras» e eu crio.', lists: 'Suas listas: {names}.',
    full: 'Essa lista está cheia. Risque ou apague alguma coisa.', fullLists: 'Você já tem o máximo de listas. Apague uma.', tooLong: 'Isso é longo demais para uma lista, choom. Diga mais curto.',
    noItems: 'O que eu anoto? Diga alguma coisa, tipo «anota leite».', noSuchList: 'Não tenho uma lista chamada {list}.', and: ' e ',
  },
  ru: {
    defaultName: 'Покупки', added1: 'Записала в «{list}»: {items}.', addedN: 'Записала в «{list}»: {items}.', there: 'Уже было в «{list}»: {items}.',
    shown: 'В «{list}» есть: {items}.', shownMore: 'и ещё {n}.', empty: 'Список «{list}» пустой. Скажи «Капри, добавь молоко в покупки».',
    doneOk: 'Вычеркнула в «{list}»: {items}.', notFound: 'Не нахожу {items} в «{list}».', removed: 'Убрала из «{list}»: {items}.',
    clearedDone: 'Убрала купленное из «{list}»: {n} шт.', clearedNone: 'В «{list}» ничего не отмечено.', askClearAll: 'Удалить весь список «{list}»? Скажи «да», чтобы подтвердить.',
    clearedAll: 'Готово, список «{list}» удалён.', cancelClear: 'Хорошо, ничего не удаляю.', created: 'Новый список: «{list}». Можно добавлять.',
    existsAlready: 'Список «{list}» у тебя уже есть.', noLists: 'Списков пока нет. Скажи «добавь молоко в покупки», и я создам.', lists: 'Твои списки: {names}.',
    full: 'Этот список полный. Вычеркни или удали что-нибудь.', fullLists: 'Достигнут максимум списков. Удали один.', tooLong: 'Слишком длинно для списка, чувак. Скажи короче.',
    noItems: 'Что добавить? Скажи что-нибудь, например «добавь молоко».', noSuchList: 'Нет списка «{list}».', and: ' и ',
  },
  vi: {
    defaultName: 'Đi chợ', added1: 'Mình ghi vào {list}: {items}.', addedN: 'Mình ghi vào {list}: {items}.', there: 'Đã có sẵn trong {list}: {items}.',
    shown: 'Trong {list} có: {items}.', shownMore: 'và {n} món nữa.', empty: 'Danh sách {list} đang trống. Hãy nói «Capri, thêm sữa vào đi chợ».',
    doneOk: 'Đã gạch trong {list}: {items}.', notFound: 'Mình không thấy {items} trong {list}.', removed: 'Đã bỏ khỏi {list}: {items}.',
    clearedDone: 'Đã dọn những món đã mua trong {list}: {n} món.', clearedNone: 'Trong {list} chưa có món nào được đánh dấu.', askClearAll: 'Xoá cả danh sách {list} nhé? Nói «có» để xác nhận.',
    clearedAll: 'Xong, mình đã xoá danh sách {list}.', cancelClear: 'Được, mình không xoá gì cả.', created: 'Danh sách mới: {list}. Bạn có thể thêm đồ rồi.',
    existsAlready: 'Bạn đã có danh sách {list} rồi.', noLists: 'Bạn chưa có danh sách nào. Hãy nói «thêm sữa vào đi chợ», mình sẽ tạo.', lists: 'Các danh sách của bạn: {names}.',
    full: 'Danh sách này đã đầy. Hãy gạch hoặc xoá bớt.', fullLists: 'Bạn đã có tối đa số danh sách. Xoá bớt một cái nhé.', tooLong: 'Dài quá cho một danh sách rồi, choom. Nói ngắn hơn nhé.',
    noItems: 'Mình thêm gì? Hãy nói gì đó, như «thêm sữa».', noSuchList: 'Mình không có danh sách nào tên {list}.', and: ' và ',
  },
  ja: {
    defaultName: '買い物', added1: '{list}に追加したよ：{items}', addedN: '{list}に追加したよ：{items}', there: '{list}に、もうあるよ：{items}',
    shown: '{list}には：{items}', shownMore: 'ほか{n}個', empty: '{list}は空っぽだよ。「Capri、牛乳を買い物リストに追加して」って言ってね。',
    doneOk: '{list}で完了にしたよ：{items}', notFound: '{list}に{items}が見つからないよ。', removed: '{list}から消したよ：{items}',
    clearedDone: '{list}の買ったものを消したよ：{n}個', clearedNone: '{list}にチェックしたものはないよ。', askClearAll: '{list}のリストを全部消す？「はい」と言ってね。',
    clearedAll: 'リスト{list}を消したよ。', cancelClear: 'わかった、何も消さないよ。', created: '新しいリスト：{list}。もう追加できるよ。',
    existsAlready: 'もう{list}のリストがあるよ。', noLists: 'まだリストがないよ。「牛乳を買い物リストに追加して」と言ってくれたら作るよ。', lists: 'あなたのリスト：{names}',
    full: 'そのリストはいっぱいだよ。何か消してね。', fullLists: 'リストの上限だよ。1つ消してね。', tooLong: 'リストには長すぎるよ、choom。もっと短く言ってね。',
    noItems: '何を追加する？「牛乳を追加」みたいに言ってね。', noSuchList: '{list}という名前のリストはないよ。', and: '、',
  },
  de: {
    defaultName: 'Einkauf', added1: 'Auf {list} gesetzt: {items}.', addedN: 'Auf {list} gesetzt: {items}.', there: 'War schon auf {list}: {items}.',
    shown: 'Auf {list} hast du: {items}.', shownMore: 'und {n} weitere.', empty: 'Die Liste {list} ist leer. Sag „Capri, füge Milch zum Einkauf hinzu“.',
    doneOk: 'Auf {list} abgehakt: {items}.', notFound: 'Ich finde {items} nicht auf {list}.', removed: 'Von {list} entfernt: {items}.',
    clearedDone: 'Das Erledigte auf {list} ist weg: {n} Sachen.', clearedNone: 'Auf {list} ist nichts abgehakt.', askClearAll: 'Die ganze Liste {list} löschen? Sag „ja“ zum Bestätigen.',
    clearedAll: 'Erledigt, ich habe die Liste {list} gelöscht.', cancelClear: 'Okay, ich lösche nichts.', created: 'Neue Liste: {list}. Du kannst jetzt Sachen hinzufügen.',
    existsAlready: 'Du hast die Liste {list} schon.', noLists: 'Du hast noch keine Listen. Sag „füge Milch zum Einkauf hinzu“, dann lege ich sie an.', lists: 'Deine Listen: {names}.',
    full: 'Die Liste ist voll. Hak etwas ab oder lösch etwas.', fullLists: 'Du hast die maximale Anzahl Listen. Lösch eine.', tooLong: 'Das ist zu lang für eine Liste, Choom. Sag es kürzer.',
    noItems: 'Was soll ich hinzufügen? Sag etwas wie „füge Milch hinzu“.', noSuchList: 'Ich habe keine Liste namens {list}.', and: ' und ',
  },
  it: {
    defaultName: 'Spesa', added1: 'Segnato in {list}: {items}.', addedN: 'Segnati in {list}: {items}.', there: 'C’era già in {list}: {items}.',
    shown: 'In {list} hai: {items}.', shownMore: 'e altri {n}.', empty: 'La lista {list} è vuota. Di’ «Capri, aggiungi latte alla spesa».',
    doneOk: 'Spuntato in {list}: {items}.', notFound: 'Non trovo {items} in {list}.', removed: 'Tolto da {list}: {items}.',
    clearedDone: 'Ho pulito ciò che è spuntato in {list}: {n} cose.', clearedNone: 'In {list} non c’è niente di spuntato.', askClearAll: 'Cancello tutta la lista {list}? Di’ «sì» per confermare.',
    clearedAll: 'Fatto, ho cancellato la lista {list}.', cancelClear: 'Va bene, non cancello niente.', created: 'Lista nuova: {list}. Ora puoi aggiungere cose.',
    existsAlready: 'Hai già la lista {list}.', noLists: 'Non hai ancora liste. Di’ «aggiungi latte alla spesa» e la creo.', lists: 'Le tue liste: {names}.',
    full: 'Questa lista è piena. Spunta o cancella qualcosa.', fullLists: 'Hai il massimo di liste. Cancellane una.', tooLong: 'È troppo lungo per una lista, choom. Dillo più corto.',
    noItems: 'Cosa aggiungo? Di’ qualcosa, tipo «aggiungi latte».', noSuchList: 'Non ho una lista che si chiama {list}.', and: ' e ',
  },
};
export const words = (lang) => S[lang] || S.en;
export const defaultName = (lang) => words(lang).defaultName;
export const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
/** Her list of items, in her language: "leche, huevos y pan". */
export const joinItems = (lang, items) => { const w = words(lang); const a = [...items]; return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')}${w.and}${a.at(-1)}`; };

// ---------- what you say ----------
const pre = (alts, need = 'no', bad = null) => ({ re: new RegExp(`^(?:${alts})\\s+`, 'u'), need, bad });
const whole = (alts) => new RegExp(`^(?:${alts})(?:\\s+(.+))?$`, 'u');
const SUFFIX = (src) => new RegExp(src, 'u');

const ADD = [
  pre('agrega|agregar|agregame|agregalo|anade|anadir|anademe|apunta|apuntar|apuntame|apuntalo|anota|anotar|anotame|anotalo|aggiungi|aggiungere|aggiungimi|annota|annotare|scrivi|e finito|e finita|sono finiti|sono finite|ajoute|ajoutez|ajouter|ajoute moi|inscris|inscrire|adiciona|adicione|adicionar|acrescenta|acrescente|inclui|inclua|them|ghi them|ghi vao|dien vao|nho mua|add|add to|out of|we\'re out of|we are out of|i\'m out of|i am out of|we ran out of|ran out of|fuge|fuege|notiere|schreib|schreibe|trage|uns geht|mir geht|wir haben kein|wir haben keine|ich habe kein|ich habe keine|добавь|добавьте|добавить|запиши|запишите|впиши|купи|купить|не забудь купить|нужно купить|надо купить|закончил(?:ось|ась|ись)|кончил(?:ось|ась|ись)|нет больше|больше нет|het|sap het|het roi|het mat'),
  pre('me falta|me faltan', 'no', /^(?:un rato|ganas|sueno|hambre|dinero|nada|mucho|poco|que|para|una hora|un minuto)(?![\p{L}])/u),
  pre('se acabo|se acabaron|se nos acabo|se nos acabaron|acabou|acabaram|nao tem mais|nao temos mais|estou sem|to sem|ta sem|a gente ta sem|il me manque|il nous manque|on n\'a plus de|on n a plus de|nous n avons plus de|il n\'y a plus de|il n y a plus de|plus de|mi serve|mi servono', 'no', /^(?:el |la |los |las |o |a )?(?:musica|cancion|pelicula|serie|clase|juego|bateria|pila|carga|paciencia|ideas|vida|filme|jogo|aula|video|sono|temps|travail|sommeil|rien|envie|idee|musique|tempo|tiempo|tiempo)(?![\p{L}])/u),
  pre('pon|ponme|poner|ponlo|mete|meter|metelo|put|put on|put in|mets|mettre|mets moi|mettez|mets-moi|poe|poem|bota|bote|coloca|coloque|поставь|положи|положить|setz|setze|stell|stelle|metti|mettere|mettimi|metti in', 'need'),
];
const DONE = [
  pre('ya compre|ya compramos|ya la compre|ya lo compre|compre|compramos|da mua|đa mua|tacha|tachame|tachar|marca|marcame|marcar|got|bought|i got|i bought|we got|check off|cross off|mark|mark off|tick off|checked off|crossed off|j\'ai achete|j ai achete|achete|j\'ai pris|coche|cocher|barre|barrer|marque|marquer|ja comprei|comprei|ja peguei|risca|riscar|risque|tirei|купил|купила|купили|взял|взяла|вычеркни|вычеркнуть|отметь|отметить|отмечай|mua roi|mua xong|gach|gach bo|danh dau|ho comprato|comprato|spunta|spuntare|segna|segnare|ho preso|hake|hake ab|streiche|streich|abhaken', 'no', /^(?:it|that|this|you|me|a sec|a minute|the point|on|up|now|ca|ca y est)$|^a\s/u),
];
const REMOVE = [
  pre('quita|quitame|quitar|borra|borrame|borrar|elimina|eliminar|saca|sacar|remove|delete|take|erase|take off|take out|enleve|enlever|supprime|supprimer|retire|retirer|efface|effacer|tira|tirar|remover|apaga|apagar|apague|убери|убрать|удали|удалить|bo|xoa|xoa bo|entferne|entfernen|losche|loschen|loesche|togli|rimuovi|rimuovere|cancella|cancellare', 'need'),
];
const SHOW_ALONE = SUFFIX('^(?:que me falta|que me faltan|que falta|que faltan|what\'s missing|what is missing|qu\'est-ce qu\'il me manque|o que me falta|o que falta|что мне нужно купить|что нужно купить|что осталось купить|minh con thieu gi|can mua gi|was fehlt|was fehlt mir|was muss ich kaufen|cosa mi manca|cosa manca|cosa devo comprare)$');
const SHOW_VERB = SUFFIX('^(?:o que me falta|o que falta|que me falta|que me faltan|que falta|que faltan|que hay|que tengo|cuales son|ensename|muestra|muestrame|dime que hay|what\'s on|what is on|what\'s in|what is in|what do i need|what am i out of|show|tell me what\'s on|tell me|qu\'est-ce qu\'il y a|montre|montre-moi|montre moi|lis|lis-moi|lis moi|o que tem|mostra|mostre|me mostra|le|lee|leeme|lee mi|lies|lies vor|zeig|zeige|zeig mir|leggi|mostrami|fammi vedere|что в списке|что на списке|прочитай|прочти|покажи|cho minh xem|co gi trong|doc|xem|was steht auf|read|show|lee|dime)\\s+(.+)$');
const DONE_SUFFIX = [SUFFIX('^(.+?)\\s+(?:gekauft|abgehakt|erledigt)$')];
const ADD_SUFFIX = [SUFFIX('^(.+?)\\s+(?:hinzu|dazu|hinzufugen|hinzufuegen|ist alle|sind alle)$'), SUFFIX('^(.+?)(?:を|は|が)?(?:買い物リスト|リスト)?に(?:追加|入れて|入れ|足して|メモ)(?:して|する|しといて)?[。!！]?$'), SUFFIX('^(.+?)(?:が|を)(?:切れた|切れて|切らした|なくなった|無くなった)$')];
const DONE_JA = SUFFIX('^(.+?)(?:を|は)?(?:買った|買いました|チェック)(?:した|しました)?[。!！]?$');
const REMOVE_JA = SUFFIX('^(.+?)(?:を|は)?(?:リスト)?から(?:消して|消す|削除して|削除|外して|外す)[。!！]?$');
const SHOW_JA = SUFFIX('^.*(?:足りない(?:もの)?|買うもの)[。?？]?$|^.*リスト.*(?:見せて|教えて|読んで)$');
const CLEAR_DONE = [
  SUFFIX('^(?:limpia|limpiar|vacia|vaciar|borra|borrar|quita|quitar)\\s+(?:lo |los |las |la |todo lo |ya )*(?:comprad[oa]s?|marcad[oa]s?|tachad[oa]s?|hech[oa]s?)(?:\\s+.*)?$'),
  SUFFIX('^(?:clear|empty|delete|remove)\\s+(?:the )?(?:done|checked|bought|crossed off|ticked|finished|what i bought|the bought ones|the done ones)(?:\\s+.*)?$'),
  SUFFIX('^(?:vide|vider|nettoie|nettoyer|efface|effacer|supprime|supprimer)\\s+(?:ce qui est |ce que j ai |les )?(?:achete|achetes|coche|coches|fait|faits|pris)(?:\\s+.*)?$'),
  SUFFIX('^(?:limpa|limpar|esvazia|esvaziar|apaga|apagar|tira|tirar)\\s+(?:o |os |a |as )?(?:comprad[oa]s?|marcad[oa]s?|riscad[oa]s?)(?:\\s+.*)?$'),
  SUFFIX('^(?:очисти|очистить|убери|удали)\\s+(?:купленное|купленные|отмеченное|отмеченные|все купленное)(?:\\s+.*)?$'),
  SUFFIX('^(?:don|xoa|bo)\\s+(?:het )?(?:nhung )?(?:da mua|đa mua|danh dau|đanh dau|da tick)(?:\\s+.*)?$'),
  SUFFIX('^(?:loesche|losche|leere|leer|raum|entferne)\\s+(?:die |alles )?(?:erledigten?|abgehakten?|gekauften?|erledigt|abgehakt|gekauft)(?:\\s+.*)?$'),
  SUFFIX('^(?:.*)(?:買った|チェック)(?:もの|物|の)?(?:を)?(?:消して|削除|クリア)'),
];
const CLEAR_ALL = SUFFIX('^(?:borra|borrar|borrame|elimina|eliminar|vacia|vaciar|limpia|limpiar|clear|delete|empty|erase|vide|vider|efface|effacer|supprime|supprimer|apaga|apagar|esvazia|esvaziar|losche|loschen|loesche|leere|очисти|очистить|удали|удалить|xoa|cancela|cancelar|cancella|cancellare|svuota|svuotare|elimina|eliminare)\\s+(?:(?:toda|todo|todas|todos|la|el|mi|mis|my|the|all|entire|whole|tu|tus|toute|tout|minha|meu|meine|meinen|mein|mon|ma|mes|il|la mia|il mio|di|de|los|las)\\s+)*(?:lista|listas|list|lists|liste|listes|elenco|spisok|список|danh sach|einkaufsliste|listen|lijst)(?:\\s+(.+))?$');
const CREATE = SUFFIX('^(?:crea|crear|creame|haz|hazme|nueva|nuevo|create|make|new|cree|creer|fais|nouvelle|cria|criar|crie|faz|faca|nova|novo|создай|создать|сделай|новый|новую|tao|lam|erstell|erstelle|erstellen|mach|mache|neue|neu|creare|fai|fammi|nuova|nuovo)\\s+(?:(?:una|un|la|el|une|um|uma|eine|ein|einen|a|an|the|nova|novo|nuova|nuovo|nouvelle|neue|neu|new|nueva|nuevo|mot)\\s+)*(?:(?:nueva|nuevo|new|neue|neu|nouvelle|novo|nova|nuova)\\s+)?(?:lista|listas|list|liste|listes|elenco|spisok|список|danh sach|einkaufsliste|listen|lista|lijst)(?:\\s+(.+))?$');
const CREATE_JA = SUFFIX('^(.*?)(?:という|って名前の|という名前の)?リスト(?:を)?(?:作って|作る|つくって|作成して)[。!！]?$');
const LISTS = SUFFIX('^(?:(?:que|cuales|cuantas|mis|muestra|muestrame|dime|lee|leeme|ensename) (?:\\S+ ){0,2}?listas(?: (?:tengo|hay|tienes|son))?|mis listas|what (?:\\S+ ){0,2}?lists(?: (?:do i have|have i got|i have))?|show my lists|my lists|(?:quelles?|montre|lis|mes) (?:\\S+ ){0,2}?listes?|mes listes|(?:quais|quantas|mostra|mostre|minhas|meus) (?:\\S+ ){0,2}?listas|minhas listas|(?:какие|покажи|прочитай|мои) (?:\\S+ ){0,2}?списк\\S*|мои списки|(?:cac|xem|doc) (?:\\S+ ){0,2}?danh sach|danh sach cua toi|cac danh sach|(?:welche|zeig|zeige|lies) (?:\\S+ ){0,2}?listen|meine listen|(?:quali|mostrami|mostra|leggi) (?:\\S+ ){0,2}?liste|le mie liste|リスト(?:一覧|は何|の一覧|は|を見せて|見せて|は?いくつ))(?: \\S+){0,3}$');

/** The words a match caught at its end (group 1 at the end of the sentence), as { o, f }. */
const tailOf = (m, o, f) => ({ o: o.slice(o.length - m[1].length), f: f.slice(f.length - m[1].length) });

/** The name of a list in her words ("llamada viaje" → "viaje"), or '' . */
function nameOf(raw) {
  const { o, f } = prepare(raw || '');
  const ts = toks(o, f);
  while (ts.length && NAMEPRE.has(ts[0].f)) ts.shift();
  return join(ts, 'o').slice(0, MAX_NAME);
}

// ---------- the sentence, cut into words (same length in both forms, so the words are the same in both) ----------
const clean = (raw) => String(raw ?? '').normalize('NFC')
  .replace(/[¿¡?!«»“”"()[\]]+/g, ' ')
  .replace(/[,;、，]/g, ' $& ')
  .replace(/と/g, ' と ')
  .replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|bueno|porfa|por favor|please|pls|s'il te plait|bitte|oi|ola|эй)[\s,、，]+)+/u;
const TAIL = /[\s,、，]+(?:por favor|porfa|please|pls|s'il te plait|bitte|ya|ahora|now|maintenant|agora|jetzt|adesso|сейчас|пожалуйста|lam on|onegai|kudasai)$/u;
function prepare(raw) {
  let o = clean(raw);
  let f = fold(o);
  for (let i = 0; i < 3; i++) {
    const a = LEAD.exec(f);
    if (a) { o = o.slice(a[0].length); f = f.slice(a[0].length); continue; }
    const b = TAIL.exec(f);
    if (b) { o = o.slice(0, b.index); f = f.slice(0, b.index); continue; }
    break;
  }
  return { o: o.trim(), f: f.trim() };
}
const toks = (o, f) => [...f.matchAll(/\S+/gu)].map((m) => ({ f: m[0], o: o.slice(m.index, m.index + m[0].length) }));
const join = (ts, k = 'o') => ts.map((t) => t[k]).join(' ');

/** The list named in some words, and the words left: { body, ref, list: {key,name}|null }. */
function splitRef(ts) {
  let ref = -1;
  let len = 0;
  let shop = false;
  for (let i = 0; i < ts.length && ref < 0; i++) {
    const t = ts[i].f;
    const n = ts[i + 1]?.f;
    if (t === 'danh' && n === 'sach') { ref = i; len = 2; }
    else if (isList(t)) { ref = i; len = 1; }
    else if (isShop(t)) { ref = i; len = n && isList(n) ? 2 : 1; shop = true; }
    else if ((t === 'di' && n === 'cho') || (t === 'mua' && n === 'sam')) { ref = i; len = 2; shop = true; }
  }
  if (ref < 0) return { body: ts, ref: false, list: null };
  const before = ts.slice(0, ref);
  for (let i = 0; i < 3 && before.length && (PREP.has(before.at(-1).f) || ART.has(before.at(-1).f)); i++) before.pop();
  const after = ts.slice(ref + len);
  const name = [];
  let k = 0;
  while (k < after.length && !SEP.has(after[k].f)) name.push(after[k++]);
  while (name.length && NAMEPRE.has(name[0].f)) name.shift();
  const key = norm(join(name, 'f'));
  const none = shop || !key || isShop(key);
  return { body: [...before, ...after.slice(k)], ref: true, list: none ? null : { key: key.slice(0, MAX_NAME), name: join(name, 'o').slice(0, MAX_NAME) } };
}

/** The items in some words: split at commas and "y/and/et…", articles and trailing prepositions off. */
function itemsOf(ts) {
  const out = [];
  let cur = [];
  for (const t of [...ts, { f: ',', o: ',' }]) {
    if (!SEP.has(t.f)) { cur.push(t); continue; }
    let a = cur;
    for (let i = 0; i < 3 && a.length && ART.has(a[0].f); i++) a = a.slice(1);
    for (let i = 0; i < 3 && a.length && (PREP.has(a.at(-1).f) || TRAIL.has(a.at(-1).f)); i++) a = a.slice(0, -1);
    const s = join(a, 'o').replace(/[.:]+$/u, '').replace(/(?:を|は|が|に)$/u, '').trim();
    if (s) out.push(s);
    cur = [];
  }
  return [...new Set(out)].slice(0, 20);
}

/** What she heard, or null when it is not about a list. Items keep the way they were said. */
export function parse(text, lang) {
  const { o, f } = prepare(text);
  if (!f || f.length > 200) return null;
  const ts = toks(o, f);
  if (ts.length > 25) return null;
  const digits = /\d/.test(f);
  const named = (rest) => splitRef(toks(rest.o, rest.f));
  const after = (m, s) => ({ o: s.o.slice(m.length), f: s.f.slice(m.length) });
  const lr = LISTS.test(f);
  if (lr) return { kind: 'lists' };
  const cm = CREATE.exec(f) || CREATE_JA.exec(f);
  if (cm) return { kind: 'create', name: cm[1] ? nameOf(tailOf(cm, o, f).o) : '' };
  if (NOT.test(f)) return null;
  const ca = CLEAR_ALL.exec(f);
  if (ca) return { kind: 'clearAll', list: splitRef(ts).list };
  if (CLEAR_DONE.some((re) => re.test(f))) return { kind: 'clearDone', list: splitRef(ts).list };
  const sh = SHOW_ALONE.exec(f) || SHOW_VERB.exec(f) || SHOW_JA.exec(f);
  if (sh) {
    if (!sh[1]) return { kind: 'show', list: null };
    const r = named(tailOf(sh, o, f));
    return r.ref ? { kind: 'show', list: r.list } : null;
  }
  for (const d of DONE) {
    const m = d.re.exec(f);
    if (!m) continue;
    const r = after(m[0], { o, f });
    if (d.bad?.test(r.f)) return null;
    const x = splitRef(toks(r.o, r.f));
    const items = itemsOf(x.body);
    if (digits || !items.length) return null;
    return { kind: 'done', list: x.list, items };
  }
  for (const re of [DONE_JA, ...DONE_SUFFIX]) {
    const m = re.exec(f);
    if (!m) continue;
    const r = splitRef(toks(o.slice(0, m[1].length), m[1]));
    const items = itemsOf(r.body);
    if (digits || !items.length) return null;
    return { kind: 'done', list: r.list, items };
  }
  for (const re of [REMOVE_JA]) {
    const m = re.exec(f);
    if (!m) continue;
    const r = splitRef(toks(o.slice(0, m[1].length), m[1]));
    const items = itemsOf(r.body);
    return items.length ? { kind: 'remove', list: r.list, items } : null;
  }
  for (const d of REMOVE) {
    const m = d.re.exec(f);
    if (!m) continue;
    const r = after(m[0], { o, f });
    const x = splitRef(toks(r.o, r.f));
    if (!x.ref) return null;
    const items = itemsOf(x.body);
    if (!items.length) return { kind: 'clearAll', list: x.list };
    return { kind: 'remove', list: x.list, items };
  }
  for (const a of [...ADD, ...ADD_SUFFIX.map((re) => ({ re, need: 'no', suffix: true }))]) {
    const m = a.re.exec(f);
    if (!m) continue;
    const r = a.suffix ? { o: o.slice(0, m[1].length), f: m[1] } : after(m[0], { o, f });
    if (a.bad?.test(r.f) || BAD_TIME.test(r.f)) return null;
    const x = splitRef(toks(r.o, r.f));
    if (a.need === 'need' && !x.ref) continue;
    if (digits && !x.ref) return null;
    const items = itemsOf(x.body);
    if (!items.length) return null;
    return { kind: 'add', list: x.list, items };
  }
  return null;
}

// ---------- the book: { v:1, lists: { [key]: { key, name, at, x?, items: { [ikey]: { t, d, at, x? } } } } } ----------
export const emptyBook = () => ({ v: 1, lists: {} });
const live = (o) => !o?.x;
const liveLists = (book) => Object.values(book.lists || {}).filter(live).length;
const liveItems = (list) => Object.values(list.items || {}).filter(live).length;
const clone = (v) => JSON.parse(JSON.stringify(v));

/** The book as it may be trusted: shapes, sizes and characters checked (the link and this phone's copy both pass here). */
export function sanitize(raw) {
  const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const stamp = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(Number(v), 4e12) : 0);
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !raw.lists || typeof raw.lists !== 'object') return emptyBook();
  const out = emptyBook();
  for (const [k, l] of Object.entries(raw.lists).slice(0, MAX_LISTS * 3)) {
    if (!l || typeof l !== 'object') continue;
    const key = text(l.key || k, MAX_NAME);
    if (!key) continue;
    const items = {};
    for (const [ik, it] of Object.entries(l.items || {}).slice(0, MAX_ITEMS * 3)) {
      if (!it || typeof it !== 'object') continue;
      const t = text(it.t, MAX_TEXT);
      const key2 = text(ik, MAX_TEXT);
      if (!t || !key2) continue;
      items[key2] = { t, d: it.d ? 1 : 0, at: stamp(it.at), ...(it.x ? { x: true } : {}) };
    }
    out.lists[key] = { key, name: text(l.name, MAX_NAME) || key, at: stamp(l.at), items, ...(l.x ? { x: true } : {}) };
  }
  return out;
}

export function readBook(raw) {
  try { return sanitize(typeof raw === 'string' ? JSON.parse(raw) : raw); } catch { return emptyBook(); }
}

const pickBy = (a, b, same) => {
  if (a.at !== b.at) return a.at > b.at ? a : b;
  if (!!a.x !== !!b.x) return a.x ? a : b;        // a tie: the deleted one wins
  if (same && !!a.d !== !!b.d) return a.d ? a : b; // (items) a tie: the ticked one wins
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b; // the same for everyone, whatever the order
};

/** Two copies of the book, one list: per list and per item the last change wins (a tie: the deleted one). Pure, idempotent, commutative. */
export function merge(a, b) {
  const A = sanitize(a);
  const B = sanitize(b);
  const out = emptyBook();
  for (const key of new Set([...Object.keys(A.lists), ...Object.keys(B.lists)])) {
    const la = A.lists[key];
    const lb = B.lists[key];
    const meta = !la ? lb : !lb ? la : pickBy(la, lb, false);
    const items = {};
    for (const ik of new Set([...Object.keys(la?.items || {}), ...Object.keys(lb?.items || {})])) {
      const ia = la?.items?.[ik];
      const ib = lb?.items?.[ik];
      const won = !ia ? ib : !ib ? ia : pickBy(ia, ib, true);
      items[ik] = { t: won.t, d: won.d ? 1 : 0, at: won.at, ...(won.x ? { x: true } : {}) };
    }
    out.lists[key] = { key, name: meta.name, at: Math.max(la?.at || 0, lb?.at || 0), items, ...(meta.x ? { x: true } : {}) };
  }
  return out;
}

/** The book without what's older than 30 days in the bin (a deleted item or list). */
export function prune(book, now = Date.now()) {
  const out = emptyBook();
  for (const [key, l] of Object.entries(book.lists || {})) {
    if (l.x && l.at < now - TOMB_MS) continue;
    const items = {};
    for (const [ik, it] of Object.entries(l.items || {})) if (!(it.x && it.at < now - TOMB_MS)) items[ik] = it;
    out.lists[key] = { ...l, items };
  }
  return out;
}

/** Puts a list in the book (or back, if it was deleted) and creates it when new. */
function ensureList(book, list, now) {
  const cur = book.lists[list.key];
  if (cur && live(cur)) return { book, cur, made: false };
  const base = cur ? { ...cur, at: now } : { key: list.key, name: list.name || list.key, at: now, items: {} };
  delete base.x;
  return { book: { ...book, lists: { ...book.lists, [list.key]: base } }, cur: base, made: !cur };
}

/** Adds items to a list (created when new). Returns { book, added, there, tooLong, full, made }. */
export function addItems(book, list, texts, now = Date.now()) {
  if (!cur(book, list) && liveLists(book) >= MAX_LISTS) return { book, added: [], there: [], tooLong: [], full: true, made: false, listFull: false, fullLists: true };
  const e = ensureList(book, list, now);
  const items = { ...(e.cur.items || {}) };
  const added = [];
  const there = [];
  const tooLong = [];
  let count = liveItems({ items });
  let full = false;
  for (const t of texts) {
    const text = String(t ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (text.length > MAX_TEXT) { tooLong.push(text); continue; }
    const k = itemKey(text);
    if (!k) continue;
    const cur2 = items[k];
    if (cur2 && live(cur2) && !cur2.d) { there.push(cur2.t); continue; }
    if (count >= MAX_ITEMS) { full = true; break; }
    items[k] = { t: text, d: 0, at: now };
    count++;
    added.push(text);
  }
  const next = { ...e.book, lists: { ...e.book.lists, [list.key]: { ...e.book.lists[list.key], items } } };
  return { book: next, added, there, tooLong, full, made: e.made, fullLists: false };
}
const cur = (book, list) => { const l = book.lists[list.key]; return l && live(l) ? l : null; };

/** Ticks items off (the ones on the list). Returns { book, done, missing }. */
export function markDone(book, key, texts, now = Date.now()) {
  return setItems(book, key, texts, now, (it) => ({ ...it, d: 1, at: now }), (it) => !it.d);
}
/** Takes items off a list (they are deleted, the deletion is kept for the sync). Returns { book, done, missing }. */
export function removeItems(book, key, texts, now = Date.now()) {
  return setItems(book, key, texts, now, (it) => ({ ...it, x: true, at: now }), () => true);
}
function setItems(book, key, texts, now, change, ok) {
  const l = book.lists[key];
  if (!l || !live(l)) return { book, done: [], missing: [...texts] };
  const items = { ...l.items };
  const done = [];
  const missing = [];
  for (const t of texts) {
    const k = itemKey(t);
    const it = items[k];
    if (it && live(it) && ok(it)) { items[k] = change(it); done.push(it.t); } else missing.push(t);
  }
  return { book: { ...book, lists: { ...book.lists, [key]: { ...l, items } } }, done, missing };
}

/** Deletes what's ticked off in a list. Returns { book, n }. */
export function clearDone(book, key, now = Date.now()) {
  const l = book.lists[key];
  if (!l || !live(l)) return { book, n: 0 };
  const items = { ...l.items };
  let n = 0;
  for (const [k, it] of Object.entries(items)) if (live(it) && it.d) { items[k] = { ...it, x: true, at: now }; n++; }
  return { book: { ...book, lists: { ...book.lists, [key]: { ...l, items } } }, n };
}

/** Deletes a whole list (its items go too, so another copy can't bring them back). Returns the book. */
export function clearAll(book, key, now = Date.now()) {
  const l = book.lists[key];
  if (!l || !live(l)) return book;
  const items = {};
  for (const [k, it] of Object.entries(l.items || {})) items[k] = live(it) ? { ...it, x: true, at: now } : it;
  return { ...book, lists: { ...book.lists, [key]: { ...l, items, x: true, at: now } } };
}

/** A new empty list (or the same one, back). Returns { book, existed, full }. */
export function createList(book, list, now = Date.now()) {
  if (cur(book, list)) return { book, existed: true, full: false };
  if (liveLists(book) >= MAX_LISTS) return { book, existed: false, full: true };
  return { book: ensureList(book, list, now).book, existed: false, full: false };
}

/** The open items, in the order of the lists: [{ list: name, text }]. Sync: window.dev.lists.openItems(). */
export function openItems(book) {
  const out = [];
  for (const l of Object.values(book.lists || {})) {
    if (!live(l)) continue;
    for (const it of Object.values(l.items || {})) if (live(it) && !it.d) out.push({ list: l.name, text: it.t });
  }
  return out;
}

/** The lists in the book, live ones only: [{ key, name, items: [{ t, d }] }] (the items as they are kept, deletions left out). */
export const liveOf = (book) => Object.values(book.lists || {}).filter(live).map((l) => ({
  key: l.key, name: l.name, at: l.at, items: Object.entries(l.items || {}).filter(([, it]) => live(it)).map(([k, it]) => ({ k, t: it.t, d: !!it.d, at: it.at })).sort((a, b) => a.at - b.at),
}));

// ---------- the link text (phone ↔ PC) ----------
const bytes = (s) => (typeof TextEncoder === 'function' ? new TextEncoder().encode(s).length : s.length * 2);
function shrink(book, level) {
  const out = emptyBook();
  const lists = Object.values(book.lists).sort((a, b) => b.at - a.at).slice(0, level >= 3 ? 10 : MAX_LISTS * 2);
  for (const l of lists) {
    let items = Object.entries(l.items || {});
    if (level >= 1) items = items.filter(([, it]) => !it.x && !it.d);
    items.sort((a, b) => b[1].at - a[1].at);
    if (level >= 2) items = items.slice(0, 100);
    out.lists[l.key] = { ...l, items: Object.fromEntries(items) };
  }
  return out;
}

/** The text that goes over the link (k: 'lists'): compact, no more than 150 KB, the bin kept only for 30 days. */
export function packLink(book, now = Date.now()) {
  const b = prune(sanitize(book), now);
  for (let level = 0; level <= 3; level++) {
    const text = LINK_HEAD + JSON.stringify(shrink(b, level));
    if (bytes(text) <= MAX_LINK) return text;
  }
  return LINK_HEAD + JSON.stringify(emptyBook());
}

/** What came over the link, checked: a book, or null (not ours, not in shape). Never trusted as HTML: the page shows it as text. */
export function unpackLink(text) {
  const s = String(text ?? '');
  if (!s.startsWith(LINK_HEAD) || bytes(s) > MAX_LINK * 2) return null;
  try {
    const book = sanitize(JSON.parse(s.slice(LINK_HEAD.length)));
    return book;
  } catch { return null; }
}
