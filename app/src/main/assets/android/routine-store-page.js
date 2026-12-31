// (1.18.0, Emma: «tienda de rutinas») The community's routines inside the routines page (routines.html): the list the site serves
// (/api/routines, only what Emma approved), each one shown with ALL its steps, and «Añadir» to keep one as your own. Also «Compartir»
// on your own routines (opens the site's form with the text filled in; nothing is sent from here). A routine is only text, but a
// stranger's steps would run on your phone, so it is checked again HERE before it goes in (routine-store-core.js): nothing that sends,
// calls, deletes, buys, pays or installs, no links/emails/long numbers/secrets. Added twice? No: one name, one routine.
// Shared by Android and PC (the PC copy of this page loads the same file).
import { problemOf, whyNot, canInstall, shareFragment, textProblem } from './routine-store-core.js';
import { MAX_STEPS } from './routines-core.js';

const SITE = 'https://capri-web-sdkn.vercel.app';
const WORDS = {
  es: { open: 'Tienda de la comunidad', close: 'Cerrar la tienda', title: 'Rutinas de la comunidad', note: 'Rutinas que hizo la gente y Emma revisó. Lee los pasos antes de añadir: solo se añaden a TU lista, nunca se hacen solas. Aquí no hay pasos que envíen, llamen, borren, compren o paguen.', loading: 'Cargando…', empty: 'Todavía no hay rutinas aquí. ¡Sé la primera en compartir una!', error: 'No pude abrir la tienda. Revisa tu conexión.', add: 'Añadir a mis rutinas', sure: 'Toca otra vez para añadirla', added: 'Añadida. Dila así: «Capri, {name}»', by: 'por {a}', share: 'Compartir en la tienda', shareHint: 'Se abre la web con tu rutina escrita: la lees y la mandas tú. Emma la revisa antes de publicarla.', cant: 'No se puede compartir:', unknownSteps: 'Ojo: Capri puede no entender {n} paso(s) de esta rutina.', heartsOff: 'Los corazones no están disponibles ahora.', all: 'Todas', p_risky: 'un paso envía, llama, borra, compra, paga o instala', p_link: 'un paso lleva un enlace', p_email: 'un paso lleva un correo', p_number: 'un paso lleva un número largo', p_secret: 'un paso nombra una contraseña o tarjeta', p_short: 'un paso es muy corto', p_long: 'un paso es muy largo', p_name: 'el nombre no sirve', p_steps: 'hacen falta de 1 a 8 pasos', p_bad: 'esta rutina no pasa las reglas de seguridad', w_reserved: 'Ese nombre ya es un modo de Capri.', w_exists: 'Ya tienes una rutina con ese nombre.', w_full: 'Ya tienes el máximo de rutinas. Borra una.', w_bad: 'Esta rutina no pasa las reglas de seguridad y no se puede añadir.', cats: { estudio: 'Estudio', trabajo: 'Trabajo', descanso: 'Descanso', casa: 'Casa', gamer: 'Gamer', salud: 'Salud', otros: 'Otros' } },
  en: { open: 'Community store', close: 'Close the store', title: 'Community routines', note: 'Routines people made and Emma reviewed. Read the steps before adding: they only go on YOUR list and never run on their own. There are no steps here that send, call, delete, buy or pay.', loading: 'Loading…', empty: 'No routines here yet. Be the first to share one!', error: 'I couldn’t open the store. Check your connection.', add: 'Add to my routines', sure: 'Tap again to add it', added: 'Added. Say it like this: “Capri, {name}”', by: 'by {a}', share: 'Share in the store', shareHint: 'The website opens with your routine written in: you read it and you send it. Emma reviews it before publishing.', cant: 'It can’t be shared:', unknownSteps: 'Heads up: Capri may not understand {n} step(s) of this routine.', heartsOff: 'Hearts aren’t available right now.', all: 'All', p_risky: 'a step sends, calls, deletes, buys, pays or installs', p_link: 'a step has a link', p_email: 'a step has an email', p_number: 'a step has a long number', p_secret: 'a step names a password or card', p_short: 'a step is too short', p_long: 'a step is too long', p_name: 'the name doesn’t work', p_steps: 'it needs 1 to 8 steps', p_bad: 'this routine fails the safety rules', w_reserved: 'That name is already one of Capri’s modes.', w_exists: 'You already have a routine with that name.', w_full: 'You have the maximum number of routines. Delete one.', w_bad: 'This routine fails the safety rules and can’t be added.', cats: { estudio: 'Study', trabajo: 'Work', descanso: 'Rest', casa: 'Home', gamer: 'Gamer', salud: 'Health', otros: 'Other' } },
  fr: { open: 'Boutique de la communauté', close: 'Fermer la boutique', title: 'Routines de la communauté', note: 'Des routines faites par la communauté et vérifiées par Emma. Lis les étapes avant d’ajouter : elles vont seulement dans TA liste et ne se lancent jamais seules. Aucune étape ici n’envoie, n’appelle, ne supprime, n’achète ni ne paie.', loading: 'Chargement…', empty: 'Aucune routine pour l’instant. Sois la première à en partager une !', error: 'Je n’ai pas pu ouvrir la boutique. Vérifie ta connexion.', add: 'Ajouter à mes routines', sure: 'Touche encore pour l’ajouter', added: 'Ajoutée. Dis : « Capri, {name} »', by: 'par {a}', share: 'Partager dans la boutique', shareHint: 'Le site s’ouvre avec ta routine déjà écrite : tu la relis et tu l’envoies toi-même. Emma la vérifie avant de la publier.', cant: 'Impossible de la partager :', unknownSteps: 'Attention : Capri peut ne pas comprendre {n} étape(s) de cette routine.', heartsOff: 'Les cœurs ne sont pas disponibles pour le moment.', all: 'Toutes', p_risky: 'une étape envoie, appelle, supprime, achète, paie ou installe', p_link: 'une étape contient un lien', p_email: 'une étape contient un e-mail', p_number: 'une étape contient un long numéro', p_secret: 'une étape cite un mot de passe ou une carte', p_short: 'une étape est trop courte', p_long: 'une étape est trop longue', p_name: 'le nom ne convient pas', p_steps: 'il faut 1 à 8 étapes', p_bad: 'cette routine ne respecte pas les règles de sécurité', w_reserved: 'Ce nom est déjà un mode de Capri.', w_exists: 'Tu as déjà une routine avec ce nom.', w_full: 'Tu as le maximum de routines. Supprime-en une.', w_bad: 'Cette routine ne respecte pas les règles de sécurité : impossible de l’ajouter.', cats: { estudio: 'Étude', trabajo: 'Travail', descanso: 'Repos', casa: 'Maison', gamer: 'Gamer', salud: 'Santé', otros: 'Autre' } },
  pt: { open: 'Loja da comunidade', close: 'Fechar a loja', title: 'Rotinas da comunidade', note: 'Rotinas que a galera fez e a Emma revisou. Leia os passos antes de adicionar: vão só para a SUA lista e nunca rodam sozinhas. Aqui não há passos que enviem, liguem, apaguem, comprem ou paguem.', loading: 'Carregando…', empty: 'Ainda não há rotinas aqui. Seja a primeira a compartilhar uma!', error: 'Não consegui abrir a loja. Confira sua conexão.', add: 'Adicionar às minhas rotinas', sure: 'Toque de novo para adicionar', added: 'Adicionada. Diga: «Capri, {name}»', by: 'por {a}', share: 'Compartilhar na loja', shareHint: 'O site abre com a sua rotina já escrita: você lê e envia. A Emma revisa antes de publicar.', cant: 'Não dá para compartilhar:', unknownSteps: 'Atenção: a Capri pode não entender {n} passo(s) desta rotina.', heartsOff: 'Os corações não estão disponíveis agora.', all: 'Todas', p_risky: 'um passo envia, liga, apaga, compra, paga ou instala', p_link: 'um passo tem um link', p_email: 'um passo tem um e-mail', p_number: 'um passo tem um número longo', p_secret: 'um passo cita senha ou cartão', p_short: 'um passo está curto demais', p_long: 'um passo está longo demais', p_name: 'o nome não serve', p_steps: 'precisa de 1 a 8 passos', p_bad: 'esta rotina não passa nas regras de segurança', w_reserved: 'Esse nome já é um modo da Capri.', w_exists: 'Você já tem uma rotina com esse nome.', w_full: 'Você tem o máximo de rotinas. Apague uma.', w_bad: 'Esta rotina não passa nas regras de segurança e não pode ser adicionada.', cats: { estudio: 'Estudo', trabajo: 'Trabalho', descanso: 'Descanso', casa: 'Casa', gamer: 'Gamer', salud: 'Saúde', otros: 'Outros' } },
  ru: { open: 'Магазин сообщества', close: 'Закрыть магазин', title: 'Рутины сообщества', note: 'Рутины, которые сделали люди и проверила Эмма. Прочитай шаги перед добавлением: они попадают только в ТВОЙ список и сами не запускаются. Здесь нет шагов, которые отправляют, звонят, удаляют, покупают или платят.', loading: 'Загрузка…', empty: 'Здесь пока нет рутин. Поделись первой!', error: 'Не удалось открыть магазин. Проверь соединение.', add: 'Добавить в мои рутины', sure: 'Нажми ещё раз, чтобы добавить', added: 'Добавлено. Скажи: «Капри, {name}»', by: 'от {a}', share: 'Поделиться в магазине', shareHint: 'Сайт откроется с уже вписанной рутиной: ты читаешь и отправляешь сама. Эмма проверяет перед публикацией.', cant: 'Нельзя поделиться:', unknownSteps: 'Внимание: Capri может не понять шагов: {n}.', heartsOff: 'Сердечки сейчас недоступны.', all: 'Все', p_risky: 'шаг отправляет, звонит, удаляет, покупает, платит или устанавливает', p_link: 'в шаге есть ссылка', p_email: 'в шаге есть почта', p_number: 'в шаге длинный номер', p_secret: 'в шаге пароль или карта', p_short: 'шаг слишком короткий', p_long: 'шаг слишком длинный', p_name: 'название не подходит', p_steps: 'нужно от 1 до 8 шагов', p_bad: 'рутина не проходит правила безопасности', w_reserved: 'Это имя уже занято режимом Capri.', w_exists: 'Рутина с таким именем уже есть.', w_full: 'Достигнут максимум рутин. Удали одну.', w_bad: 'Рутина не проходит правила безопасности, её нельзя добавить.', cats: { estudio: 'Учёба', trabajo: 'Работа', descanso: 'Отдых', casa: 'Дом', gamer: 'Игры', salud: 'Здоровье', otros: 'Другое' } },
  vi: { open: 'Cửa hàng cộng đồng', close: 'Đóng cửa hàng', title: 'Quy trình của cộng đồng', note: 'Quy trình do mọi người làm và Emma đã duyệt. Đọc các bước trước khi thêm: chúng chỉ vào danh sách CỦA BẠN và không tự chạy. Ở đây không có bước nào gửi, gọi, xoá, mua hay trả tiền.', loading: 'Đang tải…', empty: 'Chưa có quy trình nào. Hãy là người đầu tiên chia sẻ!', error: 'Không mở được cửa hàng. Kiểm tra kết nối.', add: 'Thêm vào quy trình của tôi', sure: 'Chạm lần nữa để thêm', added: 'Đã thêm. Hãy nói: «Capri, {name}»', by: 'bởi {a}', share: 'Chia sẻ lên cửa hàng', shareHint: 'Trang web mở ra với quy trình đã điền sẵn: bạn đọc rồi tự gửi. Emma duyệt trước khi đăng.', cant: 'Không thể chia sẻ:', unknownSteps: 'Lưu ý: Capri có thể không hiểu {n} bước của quy trình này.', heartsOff: 'Hiện chưa thể thả tim.', all: 'Tất cả', p_risky: 'một bước gửi, gọi, xoá, mua, trả tiền hoặc cài đặt', p_link: 'một bước có liên kết', p_email: 'một bước có email', p_number: 'một bước có số dài', p_secret: 'một bước nhắc mật khẩu hoặc thẻ', p_short: 'một bước quá ngắn', p_long: 'một bước quá dài', p_name: 'tên không hợp lệ', p_steps: 'cần từ 1 đến 8 bước', p_bad: 'quy trình này không qua quy tắc an toàn', w_reserved: 'Tên này đã là một chế độ của Capri.', w_exists: 'Bạn đã có quy trình tên này.', w_full: 'Bạn đã có tối đa quy trình. Hãy xoá một cái.', w_bad: 'Quy trình này không qua quy tắc an toàn nên không thể thêm.', cats: { estudio: 'Học tập', trabajo: 'Công việc', descanso: 'Nghỉ ngơi', casa: 'Nhà', gamer: 'Game', salud: 'Sức khoẻ', otros: 'Khác' } },
  ja: { open: 'みんなのストア', close: 'ストアを閉じる', title: 'みんなのルーティン', note: 'みんなが作ってEmmaが確認したルーティン。追加する前にステップを読んでね：あなたのリストに入るだけで、勝手には動かないよ。送信・通話・削除・購入・支払いのステップはないよ。', loading: '読み込み中…', empty: 'まだルーティンがないよ。最初にシェアしてね！', error: 'ストアを開けなかったよ。接続を確認してね。', add: '自分のルーティンに追加', sure: 'もう一度タップで追加', added: '追加したよ。こう言ってね：「Capri、{name}」', by: '{a} さん', share: 'ストアでシェア', shareHint: 'ルーティンを書き込んだサイトが開くよ：読んでから自分で送ってね。Emmaが確認してから公開するよ。', cant: 'シェアできないよ：', unknownSteps: '注意：このルーティンの{n}個のステップはCapriがわからないかも。', heartsOff: '今はハートが使えないよ。', all: 'すべて', p_risky: '送信・通話・削除・購入・支払い・インストールのステップがある', p_link: 'リンクのステップがある', p_email: 'メールのステップがある', p_number: '長い番号のステップがある', p_secret: 'パスワードやカードのステップがある', p_short: '短すぎるステップがある', p_long: '長すぎるステップがある', p_name: '名前が使えない', p_steps: 'ステップは1〜8個必要', p_bad: 'このルーティンは安全ルールを満たしていない', w_reserved: 'その名前はCapriのモードで使われているよ。', w_exists: '同じ名前のルーティンがあるよ。', w_full: 'ルーティンが上限だよ。1つ削除してね。', w_bad: 'このルーティンは安全ルールを満たしていないので追加できないよ。', cats: { estudio: '勉強', trabajo: '仕事', descanso: '休憩', casa: '家', gamer: 'ゲーム', salud: '健康', otros: 'その他' } },
  de: { open: 'Community-Shop', close: 'Shop schließen', title: 'Community-Routinen', note: 'Routinen von anderen, von Emma geprüft. Lies die Schritte vor dem Hinzufügen: Sie landen nur in DEINER Liste und laufen nie von allein. Hier gibt es keine Schritte, die senden, anrufen, löschen, kaufen oder bezahlen.', loading: 'Lädt…', empty: 'Noch keine Routinen hier. Teile als Erste eine!', error: 'Ich konnte den Shop nicht öffnen. Prüfe deine Verbindung.', add: 'Zu meinen Routinen', sure: 'Nochmal tippen zum Hinzufügen', added: 'Hinzugefügt. Sag: „Capri, {name}“', by: 'von {a}', share: 'Im Shop teilen', shareHint: 'Die Website öffnet sich mit deiner Routine schon eingetragen: Du liest sie und schickst sie selbst ab. Emma prüft sie vor der Veröffentlichung.', cant: 'Kann nicht geteilt werden:', unknownSteps: 'Achtung: Capri versteht {n} Schritt(e) dieser Routine vielleicht nicht.', heartsOff: 'Herzen sind gerade nicht verfügbar.', all: 'Alle', p_risky: 'ein Schritt sendet, ruft an, löscht, kauft, bezahlt oder installiert', p_link: 'ein Schritt enthält einen Link', p_email: 'ein Schritt enthält eine E-Mail', p_number: 'ein Schritt enthält eine lange Nummer', p_secret: 'ein Schritt nennt ein Passwort oder eine Karte', p_short: 'ein Schritt ist zu kurz', p_long: 'ein Schritt ist zu lang', p_name: 'der Name geht nicht', p_steps: 'es braucht 1 bis 8 Schritte', p_bad: 'diese Routine erfüllt die Sicherheitsregeln nicht', w_reserved: 'Dieser Name ist schon ein Modus von Capri.', w_exists: 'Du hast schon eine Routine mit diesem Namen.', w_full: 'Du hast die Höchstzahl an Routinen. Lösche eine.', w_bad: 'Diese Routine erfüllt die Sicherheitsregeln nicht und kann nicht hinzugefügt werden.', cats: { estudio: 'Lernen', trabajo: 'Arbeit', descanso: 'Pause', casa: 'Zuhause', gamer: 'Gaming', salud: 'Gesundheit', otros: 'Sonstiges' } },
  it: { open: 'Negozio della comunità', close: 'Chiudi il negozio', title: 'Routine della comunità', note: 'Routine fatte dalla gente e controllate da Emma. Leggi i passi prima di aggiungere: vanno solo nella TUA lista e non partono mai da sole. Qui non ci sono passi che inviano, chiamano, cancellano, comprano o pagano.', loading: 'Caricamento…', empty: 'Ancora nessuna routine. Sii la prima a condividerne una!', error: 'Non sono riuscita ad aprire il negozio. Controlla la connessione.', add: 'Aggiungi alle mie routine', sure: 'Tocca ancora per aggiungerla', added: 'Aggiunta. Di’: «Capri, {name}»', by: 'di {a}', share: 'Condividi nel negozio', shareHint: 'Il sito si apre con la tua routine già scritta: la leggi e la invii tu. Emma la controlla prima di pubblicarla.', cant: 'Non si può condividere:', unknownSteps: 'Attenzione: Capri potrebbe non capire {n} passo/i di questa routine.', heartsOff: 'I cuori non sono disponibili ora.', all: 'Tutte', p_risky: 'un passo invia, chiama, cancella, compra, paga o installa', p_link: 'un passo ha un link', p_email: 'un passo ha un’email', p_number: 'un passo ha un numero lungo', p_secret: 'un passo cita una password o una carta', p_short: 'un passo è troppo corto', p_long: 'un passo è troppo lungo', p_name: 'il nome non va bene', p_steps: 'servono da 1 a 8 passi', p_bad: 'questa routine non rispetta le regole di sicurezza', w_reserved: 'Quel nome è già una modalità di Capri.', w_exists: 'Hai già una routine con quel nome.', w_full: 'Hai il massimo di routine. Eliminane una.', w_bad: 'Questa routine non rispetta le regole di sicurezza e non si può aggiungere.', cats: { estudio: 'Studio', trabajo: 'Lavoro', descanso: 'Pausa', casa: 'Casa', gamer: 'Gamer', salud: 'Salute', otros: 'Altro' } },
};

/** The words for a language (English when it isn't one of the nine). */
export const wordsFor = (lang) => WORDS[lang] || WORDS.en;
export const LANGS_WITH_WORDS = Object.keys(WORDS);

/** The reason a routine of hers can't be shared, in her words ('' when it can). */
export function shareProblem(r, lang) {
  const w = wordsFor(lang);
  const p = whyNot({ name: r.name, steps: r.steps });
  return p ? (w[`p_${p}`] || w.p_bad) : '';
}

/** The site's form, with her routine written in (she reads it and sends it herself). */
export const shareUrl = (r, lang) => `${SITE}/rutinas/subir?lang=${encodeURIComponent(lang)}#d=${shareFragment(r)}`;

const deviceId = () => {
  try {
    let d = localStorage.getItem('capri.rt.device');
    if (!d || !/^[A-Za-z0-9-]{16,64}$/.test(d)) {
      d = (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 36).padEnd(16, '0');
      localStorage.setItem('capri.rt.device', d);
    }
    return d;
  } catch { return ''; }
};

/**
 * Builds the store into `host` (an element). deps: lang, bridge (CapriPage), load() → her routines, add(clean) → saved routine or null (the page
 * saves it and re-draws), say(text) → the page's notice.
 */
export function routineStore({ host, lang, bridge, load, add, say }) {
  const w = wordsFor(lang);
  const device = deviceId();
  let data = null;
  let category = '';
  host.replaceChildren();
  const box = document.createElement('div'); box.className = 'rstore';
  const note = document.createElement('p'); note.className = 'muted'; note.textContent = w.note;
  const chips = document.createElement('div'); chips.className = 'chips'; chips.style.margin = '10px 0';
  const list = document.createElement('div');
  box.append(note, chips, list);
  host.append(box);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function draw() {
    chips.replaceChildren();
    list.replaceChildren();
    if (!data) return;
    const cats = [{ id: '', name: w.all }, ...(data.categories || []).map((c) => ({ id: c.id, name: w.cats[c.id] || c.id }))];
    if (cats.length > 2) for (const c of cats) {
      const b = el('button', 'chip', c.name); b.type = 'button'; b.setAttribute('aria-pressed', String(category === c.id));
      if (category === c.id) b.style.background = 'rgba(54,255,122,.25)';
      b.addEventListener('click', () => { category = c.id; draw(); });
      chips.append(b);
    }
    const shown = data.routines.filter((r) => !category || r.category === category);
    if (!shown.length) { list.append(el('p', 'muted', w.empty)); return; }
    for (const r of shown) list.append(card(r));
  }

  function card(r) {
    const c = el('div', 'card');
    const head = el('div', 'tag', `${w.cats[r.category] || r.category} · ${w.by.replace('{a}', r.author)}`);
    const name = el('p', null, r.name); name.style.fontWeight = '700'; name.style.fontSize = '17px';
    c.append(head, name);
    if (r.desc) c.append(el('p', 'muted', r.desc));
    const ol = document.createElement('ol'); ol.style.margin = '8px 0 8px 18px'; ol.style.padding = '0';
    for (const s of r.steps.slice(0, MAX_STEPS)) ol.append(el('li', null, s)); // textContent only: a step is never HTML
    c.append(ol);
    const warn = el('p', 'warn', '');
    const actions = el('div', 'actions');
    const addBtn = el('button', 'btn primary', w.add); addBtn.type = 'button';
    const heart = el('button', 'btn', `♥ ${r.hearts || 0}`); heart.type = 'button'; heart.setAttribute('aria-pressed', String(!!r.mine));
    if (r.mine) heart.style.borderColor = 'var(--m-pink)';
    // the check is made every time, on what is about to be saved (never trusted from the list)
    const verdict = canInstall(r, load());
    if (!verdict.ok) { warn.textContent = w[`w_${verdict.why}`] || w.w_bad; addBtn.disabled = true; }
    let armed = 0;
    addBtn.addEventListener('click', () => {
      const v = canInstall(r, load());
      if (!v.ok) { warn.textContent = w[`w_${v.why}`] || w.w_bad; say(warn.textContent); return; }
      if (Date.now() - armed > 4000) { armed = Date.now(); addBtn.textContent = w.sure; say(w.sure); return; } // two taps: read, then keep
      const saved = add(v.clean);
      if (saved) say(w.added.replace('{name}', v.clean.name));
    });
    heart.addEventListener('click', async () => {
      if (!data.votes || !device) { say(w.heartsOff); return; }
      const on = !r.mine;
      try {
        const res = await fetch(`${SITE}/api/skins/heart`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, device, on }) });
        if (!res.ok) throw new Error('heart');
        const j = await res.json();
        r.hearts = Number(j.hearts) || 0; r.mine = !!j.mine;
        heart.textContent = `♥ ${r.hearts}`; heart.setAttribute('aria-pressed', String(r.mine));
        heart.style.borderColor = r.mine ? 'var(--m-pink)' : '';
      } catch { say(w.heartsOff); }
    });
    actions.append(addBtn, heart);
    c.append(warn, actions);
    return c;
  }

  async function open() {
    list.replaceChildren(el('p', 'muted', w.loading));
    try {
      const q = new URLSearchParams({ sort: 'new', lang, device });
      const res = await fetch(`${SITE}/api/routines?${q}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const j = await res.json();
      // only what passes the rules is kept (the server already did it; this is the second lock)
      data = { votes: !!j.votes, categories: Array.isArray(j.categories) ? j.categories : [], routines: (Array.isArray(j.routines) ? j.routines : []).filter((r) => r && typeof r.id === 'string' && /^rt-[a-z0-9-]+$/.test(r.id) && !whyNot({ name: r.name, steps: r.steps }) && typeof r.author === 'string').map((r) => ({ ...r, author: String(r.author).slice(0, 60), desc: r.desc && !textProblem(r.desc) ? String(r.desc).slice(0, 140) : null })) };
      draw();
    } catch {
      list.replaceChildren(el('p', 'warn', w.error));
    }
  }
  return { open, title: w.title };
}

export { problemOf };
