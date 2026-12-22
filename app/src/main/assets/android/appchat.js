// Her chat inside the app (1.11.0, Emma: "que el centro de la app sea directamente un chat con ella, para
// chatearte con Capri cómodamente"). The app's Chat tab (MainActivity) sends what you write here
// ("app:chat"); she answers with the same brain as her bubble chat (her persona, her memory, her moods,
// what she can do on your phone) and the answer goes back to the app ("appchat:reply"). Both sides of it
// land in your chat history (chatlog.js), so the tab shows the whole conversation, bubble chat included.

import { on, send } from './native.js';
import { extraAsk } from './asks.js';
import { clean as cleanMarks, mood } from '../capri/src/renderer/js/chat.js';
import { LIMITS, storedText, fitHistory, parsePart, PartBuffer, RECEIVED, TOO_BIG, cleanKeepingCode } from './longtext.js';
import { studyMode } from './study.js';
import { selfAsk } from './selfcheck.js'; // (1.17.0) «revísate»: her mic, ears, permissions, internet and AI, with a fix on your «sí»

// (1.16.x) her answer as she says it, but a code block in it stays as it was written (no `_`, `#` or `*` taken out of code)
const clean = (text) => cleanKeepingCode(String(text).replace(/<think>[\s\S]*?(<\/think>|$)/g, ''), cleanMarks);

const fill = (line, vars) => String(line || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

export function appChat({ lang }) {
  // (1.11.8, Emma: "se quedó pensando en el chat") a message written while she still answers the one before
  // waits its turn and gets its own answer, instead of "give me a second" and nothing
  let line = Promise.resolve();
  let waiting = 0;
  // (1.16.x) a long text written in numbered parts ("Parte 1/3:"…): kept until the last one comes
  const parts = new PartBuffer();
  const pick = (dict) => dict[lang()] || dict.en;
  // (study) her exam over a document you shared (study.js): window.dev.study is also what share.js keeps the document in
  const study = studyMode({ lang });
  if (window.dev) window.dev.study = study;
  // (1.13.0) the live voice conversation (the Chat tab's call button) is on or off: her answers get short and spoken
  on('live:call', (msg = {}) => { window.capriLiveCall = Boolean(msg.on); });
  on('app:chat', (msg = {}) => {
    if (waiting >= 3) {
      send('appchat:reply', { id: msg.id || '', text: WAIT[lang()] || WAIT.en, face: 'aside', ok: false });
      return;
    }
    waiting++;
    line = line.then(() => guarded(msg)).finally(() => { waiting--; });
  });
  // (1.12.0) a file given from the Chat tab's 📎 (share.js): answered here, in the Chat tab
  window.capriAppAnswer = (msg = {}) => {
    waiting++;
    line = line.then(() => guarded(msg)).finally(() => { waiting--; });
  };
  // (1.16.1, «no me responde y se quedó todo trabado») one answer that never ends (a call to the phone that never came
  // back) held every message after it forever: now it gets her «failed» line after ANSWER_MAX and the next one goes on
  const ANSWER_MAX = 160000;
  function guarded(msg = {}) {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve('late'), ANSWER_MAX); });
    return Promise.race([answer(msg).then(() => 'done'), late])
      .catch(() => 'error')
      .then((how) => {
        clearTimeout(timer);
        if (how === 'done') return;
        console.warn(`[capri] app chat: answer ${how}`);
        send('log', { level: 'W', text: `app chat: answer ${how}` });
        send('appchat:reply', { id: msg.id || '', text: window.dev?.chat?.t?.failed || '…', face: 'wide', ok: false });
      });
  }
  async function answer({ id = '', text = '', conv = '', attach = null } = {}) {
    const dev = window.dev;
    const chat = dev?.chat;
    // (1.16.0) each conversation has its own context: the one this message was written in (the app tells her page when it changes, this is the net)
    if (chat && conv && conv !== window.capriConv) chat.history = await window.host.chatSwitch(conv).catch(() => chat.history);
    text = String(text).trim();
    // (1.11.7) her answer out loud too (chatvoice.js), not only written in the Chat tab
    // (study) a line said first, when the exam ended on a message that wasn't an answer: it goes with her next answer
    let lead = '';
    const reply = (line, face = 'smug', ok = true) => {
      if (lead && ok && line) { line = lead + line; lead = ''; }
      send('appchat:reply', { id, text: String(line || '…'), face, ok });
      // (1.12.0) an answer that failed after her voice began its first sentences: her voice ends there
      if (!ok || !line) dev?.chatVoice?.end?.(`app-${id}`);
      // (1.11.8) with the id of your message: the Chat tab shows its voice's percentage under her answer
      if (ok && line) dev?.chatVoice?.say(line, `app-${id}`);
    };
    // (1.16.x) a long text in numbered parts: each part is confirmed, and the whole goes to her when the last one is in
    const part = parsePart(text);
    if (part) {
      const got = parts.add(part);
      if (got.status === 'waiting') return reply(fill(pick(RECEIVED), { i: got.n, n: got.total }), 'smug', true);
      text = got.text;
    }
    // (1.16.x) more than one message can hold: said plainly, never cut in silence (the parts are the way)
    if (text.length > LIMITS.INPUT_MAX) return reply(fill(pick(TOO_BIG), { chars: text.length.toLocaleString(), max: LIMITS.INPUT_MAX.toLocaleString() }), 'aside', false);
    // Long pastes are kept as a local text attachment (pegado.txt). A file you gave from the 📎 is named as it is
    // (share.js: its name and kind). The preview belongs to the UI only; the complete text remains in the user
    // message sent to the provider.
    const attachment = attach?.name
      ? { name: String(attach.name), kind: String(attach.kind || 'file'), chars: text.length }
      : text.length > LIMITS.COUNT_FROM ? { name: 'pegado.txt', kind: 'text', chars: text.length } : null;
    if (!chat || !text) return reply('…', 'aside', false);
    // (study) an answer to her question, "hazme preguntas", or a «sí» to her offer: the exam (study.js). Any other message
    // leaves it, and she says so first. A file or a picture is never part of an exam.
    if (!attach) {
      const studied = await study.handle(text, { conv: window.capriConv, reply });
      if (studied.handled) return;
      if (studied.notice) lead = studied.notice;
    }
    // (1.16.x) the quick things (a picture, a game, an app, music) are asked in short messages only: a long text or a file
    // is for her to read, and words in it ("make", "crear"…) are not orders
    const short = !attach && text.length <= 400;
    const requestedImage = short ? imageRequest(text) : '';
    if (requestedImage) {
      const made = await window.host.imageGenerate(requestedImage).catch(() => ({ ok: false, code: 'offline' }));
      const words = IMAGE_LINES[lang()] || IMAGE_LINES.en;
      if (!made?.ok) return reply(made?.code === 'unsafe' ? words.unsafe : words.failed, 'aside', false);
      send('appchat:reply', { id, text: words.done, face: 'laugh', ok: true, image: made.url });
      dev?.chatVoice?.say?.(words.done, `app-${id}`);
      return;
    }
    dev?.chatVoice?.warm?.(); // (1.11.8) her voice starts loading while her AI writes
    try {
      dev.capri?.pulse?.(); // (over your screen too: she heard you)
      // what she does right away (games, history, a WhatsApp message, music, an app…), not asked to her AI
      const checked = short ? await selfAsk(text, lang()) : null;
      if (checked) return reply(checked.line, checked.face);
      const did = short ? extraAsk(text, lang()) : null;
      if (did) {
        // (1.17.0) expenses: in this phone's history (to read again), but never in the account copy
        if (did.private) send('chatlog:add', { q: text, a: did.line, at: Date.now(), c: window.capriConv, p: true });
        return reply(did.line, did.face);
      }
      const asked = short ? chat.asked?.(text) : null;
      if (asked && !['look', 'close', 'files', 'shot'].includes(asked.kind)) {
        chat.listApps?.();
        const done = await chat.doNow(asked).catch(() => null);
        if (done?.line) {
          chat.history.push({ role: 'user', content: storedText(text) });
          dev.chatVoiceSkip = true; chat.remember({ role: 'assistant', content: done.line }); dev.chatVoiceSkip = false;
          return reply(done.line, done.face || 'smug');
        }
      }
      const status = await window.host.chatStatus().catch(() => ({ ok: false }));
      if (!status.ok) return reply(NO_AI[lang()] || NO_AI.en, 'aside', false);
      dev.voicelines?.waiting?.(); // (1.12.0) her recorded voice while her AI thinks, now and then
      const messages = [
        { role: 'system', content: chat.persona() },
        // (1.16.x) the newest of the conversation that fit in her room (a long earlier message doesn't push the rest out)
        ...fitHistory(chat.history.slice(-30)),
        { role: 'user', content: `${attachment ? `[Adjunto ${attachment.name}${attachment.kind && attachment.kind !== 'text' ? ` (${attachment.kind})` : ''}, ${attachment.chars} caracteres. Lee todo el contenido.]\n` : ''}${text}\n\n(Note for you, never repeat it: ${chat.languageNote()})` },
      ];
      // (1.11.8) her voice starts on her answer's first sentence, while her AI is still writing the rest
      const sendId = Date.now();
      dev.chatVoice?.follow?.(sendId, `app-${id}`);
      // and the Chat tab shows it as it's written
      let written = '';
      let shownAt = 0;
      const off = on('chat:delta', ({ id: sid, text: piece } = {}) => {
        if (sid !== sendId) return;
        written += String(piece || '');
        const now = clean(written);
        if (now && Date.now() - shownAt > 120) { shownAt = Date.now(); send('appchat:partial', { id, text: now }); }
      });
      const res = await window.host.chatSend({ id: sendId, messages }).catch((err) => ({ ok: false, error: err.message }));
      if (typeof off === 'function') off();
      // (what she already wrote stays her answer, even if the end of it didn't come)
      if (!res?.ok && clean(written)) res.ok = true, res.text = written;
      if (!res?.ok) return reply(res?.code === 'busy' ? res?.busyText || chat.t?.swamped : res?.code === 'too_long' ? TOO_LONG[lang()] : chat.t?.failed || '…', 'wide', false);
      // (study) the summary of a document just shared is followed by her offer of exam questions
      const said = (clean(res.text) || '…') + study.takeOffer(window.capriConv);
      chat.history.push({ role: 'user', content: storedText(text) }); // (a long one: its start, in your history)
      dev.chatVoiceSkip = true; chat.remember({ role: 'assistant', content: said }); dev.chatVoiceSkip = false; // (into your history too: chatlog.js; said by reply())
      reply(said, mood(said));
    } catch (err) {
      console.error('[capri] app chat', err);
      reply('…', 'wide', false);
    }
  }
}

function imageRequest(text) {
  const value = String(text || '').trim();
  if (!/\b(?:haz|genera|crea|dibuja|produce|make|create|generate|draw)\b/i.test(value)) return '';
  const match = value.match(/(?:haz|genera|crea|dibuja|produce|make|create|generate|draw)(?:\s+(?:una?|an?|a)\s+)?(?:imagen|image|foto|picture|dibujo|drawing)?(?:\s+(?:de|of|about))?\s*(.+)$/i);
  return match?.[1]?.trim() || value;
}

const IMAGE_LINES = {
  es: { done: 'Listo: te preparé la imagen.', unsafe: 'No puedo crear esa imagen. Prueba con una idea apta para todo público.', failed: 'No pude crearla ahora. Comprueba tu conexión e inténtalo otra vez.' },
  en: { done: 'Done — I made the picture for you.', unsafe: 'I can’t make that picture. Try a family-friendly idea.', failed: 'I couldn’t make it this time. Check your connection and try again.' },
  fr: { done: 'Voilà, je t’ai préparé l’image.', unsafe: 'Je ne peux pas créer cette image. Essaie une idée tout public.', failed: 'Je n’ai pas pu la créer. Vérifie ta connexion et réessaie.' },
  pt: { done: 'Pronto: preparei a imagem.', unsafe: 'Não posso criar essa imagem. Tente uma ideia para todos.', failed: 'Não consegui criar agora. Confira a conexão e tente de novo.' },
  ru: { done: 'Готово — я создала картинку.', unsafe: 'Я не могу создать такую картинку. Попробуй безопасную идею.', failed: 'Не получилось создать. Проверь соединение и попробуй ещё раз.' },
  vi: { done: 'Xong rồi, mình đã tạo ảnh cho bạn.', unsafe: 'Mình không thể tạo ảnh đó. Hãy thử ý tưởng phù hợp mọi người.', failed: 'Mình chưa tạo được. Kiểm tra mạng rồi thử lại nhé.' },
  ja: { done: 'できたよ。画像を作ったの。', unsafe: 'その画像は作れないよ。みんな向けの案を試してね。', failed: '今は作れなかった。接続を確認してもう一度試してね。' },
  de: { done: 'Fertig — ich habe das Bild erstellt.', unsafe: 'Dieses Bild kann ich nicht erstellen. Versuch eine jugendfreie Idee.', failed: 'Ich konnte es gerade nicht erstellen. Prüfe die Verbindung und versuch es erneut.' },
  it: { done: 'Fatto: ho preparato l’immagine.', unsafe: 'Non posso creare quell’immagine. Prova un’idea adatta a tutti.', failed: 'Non sono riuscita a crearla. Controlla la connessione e riprova.' },
};

const WAIT = {
  es: 'Dame un segundo, sigo pensando lo de antes.',
  en: 'Give me a second, still thinking about the last one.',
  fr: 'Une seconde, je réfléchis encore au message d’avant.',
  pt: 'Me dá um segundo, ainda tô pensando na anterior.',
  ru: 'Секунду, я ещё думаю над прошлым.',
  vi: 'Chờ mình một giây, mình vẫn đang nghĩ về câu trước.',
  ja: 'ちょっと待って、さっきのことをまだ考えてるの。',
  de: 'Gib mir eine Sekunde, ich denke noch über das Letzte nach.',
  it: 'Dammi un secondo, sto ancora pensando all’ultimo.',
};
const NO_AI = {
  es: 'Todavía no tengo una IA para hablar. Elige una en Ajustes › Su IA y vuelve.',
  en: 'I don’t have an AI to talk with yet. Pick one in Settings › Her AI and come back.',
  fr: 'Je n’ai pas encore d’IA pour parler. Choisis-en une dans Réglages › Son IA.',
  pt: 'Ainda não tenho uma IA pra conversar. Escolha uma em Ajustes › A IA dela.',
  ru: 'У меня пока нет ИИ для разговора. Выбери его в Настройках › Её ИИ.',
  vi: 'Mình chưa có AI để trò chuyện. Hãy chọn một cái trong Cài đặt › AI của cô ấy rồi quay lại nhé.',
  ja: 'まだ話すためのAIがないの。設定 › 彼女のAI で選んでから戻ってきて。',
  de: 'Ich habe noch keine KI zum Reden. Wähl eine in Einstellungen › Ihre KI und komm zurück.',
  it: 'Non ho ancora un’IA per parlare. Scegline una in Impostazioni › La sua IA e torna qui.',
};
const TOO_LONG = {
  es: 'El proveedor no aceptó todo el texto. El archivo pegado.txt se conservó; prueba con una IA con más contexto.',
  en: 'The provider could not accept all the text. pegado.txt was kept; try an AI with a larger context.',
  fr: 'Le fournisseur n’a pas accepté tout le texte. pegado.txt est conservé ; essaie une IA avec plus de contexte.',
  pt: 'O provedor não aceitou todo o texto. pegado.txt foi guardado; tente uma IA com mais contexto.',
  ru: 'Провайдер не принял весь текст. pegado.txt сохранён; попробуй ИИ с большим контекстом.',
  vi: 'Nhà cung cấp không nhận hết văn bản. pegado.txt đã được giữ lại; hãy thử AI có ngữ cảnh lớn hơn.',
  ja: 'プロバイダーが全文を受け付けませんでした。pegado.txt は保存されています。より大きなコンテキストのAIを試してください。',
  de: 'Der Anbieter konnte den gesamten Text nicht annehmen. pegado.txt blieb erhalten; versuche eine KI mit größerem Kontext.',
  it: 'Il provider non ha accettato tutto il testo. pegado.txt è stato conservato; prova un’IA con più contesto.',
};
