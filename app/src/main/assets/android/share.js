// "Compartir → Capri" (1.9.0, the community: "que puedas compartir cosas como videos o imágenes a
// Capri, así como pasa con ChatGPT"). Any app's share button: ShareActivity.kt takes the picture (a
// video as three of its frames) and her page gets `share:in`. She opens her chat and reacts to it
// like a friend you sent it to, with the conversation so far in mind; then you go on talking about it.
// A text or a link alone goes in as your message. Her AI has to see pictures for the rest (as for
// her looks at your screen): she says so if hers can't.

import { call, on, send } from './native.js';
import { listenSeconds, videoLink } from './video-core.js'; // (1.14.0) how long a video's sound, and the links to videos
import { receiptPhoto } from './receipt.js'; // (1.17.0) «foto del ticket»: read on the device, proposed, saved only after your yes
import { wantsReceipt } from './receipt-core.js';
// (1.18) the picture of a warranty's ticket: kept on this device only (care.js, care-photo.js)
import { LIMITS, clip, decodeText } from './longtext.js'; // (1.16.x) a text file's bytes, decoded; a long one kept to DOC_MAX
import { reader } from './reader.js'; // (1.17.0) a link's page and a voice note, read and told in a few lines
import { sharedLink } from './page-core.js';
import { wants as scamWants, armed as scamArmed, asksScam } from './scam-core.js'; // (1.18) «¿esto es estafa?»
import { lockedLine } from './lock.js'; // (1.17) the app lock

const SAID = {
  es: { image: '📷 Te mandé una imagen', video: '🎬 Te mandé un video' },
  en: { image: '📷 Sent you a picture', video: '🎬 Sent you a video' },
  fr: { image: '📷 Je t’ai envoyé une image', video: '🎬 Je t’ai envoyé une vidéo' },
  pt: { image: '📷 Te mandei uma imagem', video: '🎬 Te mandei um vídeo' },
  ru: { image: '📷 Картинка для тебя', video: '🎬 Видео для тебя' },
  vi: { image: '📷 Gửi bạn một bức ảnh', video: '🎬 Gửi bạn một video' },
  ja: { image: '📷 画像を送ったよ', video: '🎬 動画を送ったよ' },
  de: { image: '📷 Hab dir ein Bild geschickt', video: '🎬 Hab dir ein Video geschickt' },
  it: { image: '📷 Ti ho mandato una foto', video: '🎬 Ti ho mandato un video' },
};
// (1.12.0) documents and sounds
const SAID2 = {
  es: { pdf: '📄 Te mandé un PDF', doc: '📝 Te mandé un documento', audio: '🎵 Te mandé un audio', nomic: 'No pude usar el micrófono. ¿Me diste permiso?', noear: 'Para escuchar audios necesito Gemini: ponme una clave gratis de Gemini en Ajustes › IA (puede ser además de la que ya tienes).', novideo: 'No oí nada del video. Ponlo a sonar con el volumen puesto; algunas apps (como Netflix) no dejan capturar su audio.' },
  en: { pdf: '📄 Sent you a PDF', doc: '📝 Sent you a document', audio: '🎵 Sent you an audio', nomic: 'I couldn’t use the mic. Did you give me permission?', noear: 'To listen to audio I need Gemini: give me a free Gemini key in Settings › AI (it can be on top of the one you have).', novideo: 'I didn’t hear anything from the video. Play it with the volume up; some apps (like Netflix) don’t let their sound be captured.' },
  fr: { pdf: '📄 Je t’ai envoyé un PDF', doc: '📝 Je t’ai envoyé un document', audio: '🎵 Je t’ai envoyé un audio', nomic: 'Je n’ai pas pu utiliser le micro. Tu m’as donné la permission ?', noear: 'Pour écouter un audio il me faut Gemini : donne-moi une clé Gemini gratuite dans Réglages › IA.', novideo: 'Je n’ai rien entendu de la vidéo. Lance-la avec le volume monté ; certaines applis (comme Netflix) ne laissent pas capturer leur son.' },
  pt: { pdf: '📄 Te mandei um PDF', doc: '📝 Te mandei um documento', audio: '🎵 Te mandei um áudio', nomic: 'Não consegui usar o microfone. Você me deu permissão?', noear: 'Pra ouvir áudios eu preciso do Gemini: coloca uma chave grátis do Gemini em Ajustes › IA.', novideo: 'Não ouvi nada do vídeo. Coloca pra tocar com o volume no alto; alguns apps (como a Netflix) não deixam capturar o áudio.' },
  ru: { pdf: '📄 PDF для тебя', doc: '📝 Документ для тебя', audio: '🎵 Аудио для тебя', nomic: 'Не получилось включить микрофон. Ты дал разрешение?', noear: 'Чтобы слушать аудио, мне нужен Gemini: добавь бесплатный ключ Gemini в Настройки › ИИ.', novideo: 'Я ничего не услышала из видео. Включи его на полную громкость; некоторые приложения (например, Netflix) не дают записать их звук.' },
  vi: { pdf: '📄 Gửi bạn một PDF', doc: '📝 Gửi bạn một tài liệu', audio: '🎵 Gửi bạn một đoạn âm thanh', nomic: 'Mình không dùng được micro. Bạn đã cho phép chưa?', noear: 'Để nghe âm thanh mình cần Gemini: thêm khóa Gemini miễn phí trong Cài đặt › AI.', novideo: 'Mình không nghe thấy gì từ video. Hãy phát video với âm lượng bật lên; một số app (như Netflix) không cho ghi âm thanh của chúng.' },
  ja: { pdf: '📄 PDFを送ったよ', doc: '📝 文書を送ったよ', audio: '🎵 音声を送ったよ', nomic: 'マイクが使えなかった。許可してくれた？', noear: '音声を聞くにはGeminiが必要：設定 › AI で無料のGeminiキーを追加してね。', novideo: '動画の音が聞こえなかった。音量を上げて再生してみて。Netflixなど一部のアプリは音を取り込ませてくれないよ。' },
  de: { pdf: '📄 Hab dir ein PDF geschickt', doc: '📝 Hab dir ein Dokument geschickt', audio: '🎵 Hab dir ein Audio geschickt', nomic: 'Ich konnte das Mikro nicht benutzen. Hast du es erlaubt?', noear: 'Um Audio zu hören, brauche ich Gemini: gib mir einen kostenlosen Gemini-Schlüssel unter Einstellungen › KI.', novideo: 'Ich habe nichts aus dem Video gehört. Spiel es mit voller Lautstärke ab; manche Apps (wie Netflix) erlauben es nicht, ihren Ton aufzunehmen.' },
  it: { pdf: '📄 Ti ho mandato un PDF', doc: '📝 Ti ho mandato un documento', audio: '🎵 Ti ho mandato un audio', nomic: 'Non sono riuscita a usare il microfono. Mi hai dato il permesso?', noear: 'Per ascoltare un audio mi serve Gemini: dammi una chiave Gemini gratis in Impostazioni › IA.', novideo: 'Non ho sentito niente dal video. Fallo partire con il volume alto; alcune app (come Netflix) non lasciano registrare il loro audio.' },
};
const PDF_NOTICE = {
  es: '⚠️ Este PDF es una imagen: no tiene texto que pueda leer. Manda una foto o captura.',
  en: '⚠️ This PDF is an image: it has no text I can read. Send a photo or a screenshot.',
  fr: '⚠️ Ce PDF est une image : il n’a pas de texte que je puisse lire. Envoie une photo ou une capture.',
  pt: '⚠️ Este PDF é uma imagem: não tem texto que eu possa ler. Manda uma foto ou captura.',
  ru: '⚠️ Это PDF из картинок: текста, который я могу прочитать, нет. Пришли фото или скриншот.',
  vi: '⚠️ PDF này là hình ảnh: không có văn bản nào mình đọc được. Gửi ảnh chụp hoặc ảnh màn hình nhé.',
  ja: '⚠️ このPDFは画像なので、読めるテキストがありません。写真かスクリーンショットを送ってね。',
  de: '⚠️ Dieses PDF ist ein Bild: es hat keinen Text, den ich lesen kann. Schick ein Foto oder einen Screenshot.',
  it: '⚠️ Questo PDF è un’immagine: non ha testo che posso leggere. Mandami una foto o una schermata.',
};
// (1.16.x) a PDF I can't read as text, said plainly (never a silence): encrypted, too big, or it broke while reading
const PDF_CODE = {
  encrypted: {
    es: 'Este PDF tiene contraseña, así que no puedo leerlo. Quítale la protección, guárdalo y mándamelo otra vez.',
    en: 'This PDF is password-protected, so I can’t read it. Remove the protection, save it and send it again.',
    fr: 'Ce PDF est protégé par un mot de passe, je ne peux pas le lire. Retire la protection, enregistre-le et renvoie-le.',
    pt: 'Este PDF tem senha, então não consigo ler. Tira a proteção, salva e manda de novo.',
    ru: 'Этот PDF защищён паролем, я не могу его прочитать. Сними защиту, сохрани и пришли снова.',
    vi: 'PDF này có mật khẩu nên mình không đọc được. Hãy gỡ mật khẩu, lưu lại rồi gửi lại nhé.',
    ja: 'このPDFはパスワードで保護されていて読めないの。保護を外して保存し直して送ってね。',
    de: 'Dieses PDF ist passwortgeschützt, ich kann es nicht lesen. Entferne den Schutz, speichere es und schick es noch einmal.',
    it: 'Questo PDF è protetto da password, non posso leggerlo. Rimuovi la protezione, salvalo e rimandamelo.',
  },
  large: {
    es: 'Este PDF es demasiado grande para leerlo aquí. Mándame solo las páginas que te interesan.',
    en: 'This PDF is too large to read here. Send me just the pages you care about.',
    fr: 'Ce PDF est trop gros pour être lu ici. Envoie-moi seulement les pages qui t’intéressent.',
    pt: 'Este PDF é grande demais pra ler aqui. Me manda só as páginas que você quer.',
    ru: 'Этот PDF слишком большой, чтобы читать его здесь. Пришли только нужные страницы.',
    vi: 'PDF này quá lớn để đọc ở đây. Hãy gửi mình chỉ những trang bạn cần.',
    ja: 'このPDFは大きすぎてここでは読めないよ。必要なページだけ送ってね。',
    de: 'Dieses PDF ist zu groß, um es hier zu lesen. Schick mir nur die Seiten, die dich interessieren.',
    it: 'Questo PDF è troppo grande per leggerlo qui. Mandami solo le pagine che ti interessano.',
  },
  error: {
    es: 'No pude leer este PDF. Prueba a mandar una captura de la página.',
    en: 'I couldn’t read this PDF. Try sending a screenshot of the page.',
    fr: 'Je n’ai pas pu lire ce PDF. Essaie d’envoyer une capture de la page.',
    pt: 'Não consegui ler este PDF. Tenta mandar uma captura da página.',
    ru: 'Не получилось прочитать этот PDF. Попробуй прислать скриншот страницы.',
    vi: 'Mình không đọc được PDF này. Hãy thử gửi ảnh chụp màn hình trang nhé.',
    ja: 'このPDFを読めなかったよ。ページのスクリーンショットを送ってみて。',
    de: 'Ich konnte dieses PDF nicht lesen. Versuch einen Screenshot der Seite zu schicken.',
    it: 'Non sono riuscita a leggere questo PDF. Prova a mandare una schermata della pagina.',
  },
};
// (1.16.x) a text file or a document whose words were cut to fit (LIMITS.DOC_MAX): said, and why
const CUT_NOTE = 'Note for you, never repeat it: the file was longer than what fits, so only its beginning is here. Say so in one short line, in their language, and work with what is there.';
// (1.13.0, community: "que te ayude a instalar apks y archivos… un resumen de cada archivo") an APK or any other file
const SAID3 = {
  es: { apk: '📦 Te mandé un APK', file: '📁 Te mandé un archivo' },
  en: { apk: '📦 Sent you an APK', file: '📁 Sent you a file' },
  fr: { apk: '📦 Je t’ai envoyé un APK', file: '📁 Je t’ai envoyé un fichier' },
  pt: { apk: '📦 Te mandei um APK', file: '📁 Te mandei um arquivo' },
  ru: { apk: '📦 APK для тебя', file: '📁 Файл для тебя' },
  vi: { apk: '📦 Gửi bạn một tệp APK', file: '📁 Gửi bạn một tệp' },
  ja: { apk: '📦 APKを送ったよ', file: '📁 ファイルを送ったよ' },
  de: { apk: '📦 Hab dir eine APK geschickt', file: '📁 Hab dir eine Datei geschickt' },
  it: { apk: '📦 Ti ho mandato un APK', file: '📁 Ti ho mandato un file' },
};
// (1.14.0) "Escuchando… 30 s": the line shown while she listens to a video's sound
const LISTENING = {
  es: '🎧 Escuchando… {n} s', en: '🎧 Listening… {n} s', fr: '🎧 J’écoute… {n} s', pt: '🎧 Ouvindo… {n} s', ru: '🎧 Слушаю… {n} с',
  vi: '🎧 Đang nghe… {n} giây', ja: '🎧 聞いてる… {n}秒', de: '🎧 Ich höre zu… {n} s', it: '🎧 Ascolto… {n} s',
};
const fmt = (line, vars) => String(line || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

// (1.16.x) a text file's words: its bytes (base64, from ShareActivity) decoded here, or the text already read; a long one kept to DOC_MAX
function docBody(got) {
  const bytes = got.raw ? Uint8Array.from(atob(String(got.raw)), (c) => c.charCodeAt(0)) : null;
  const text = bytes ? decodeText(bytes).text : String(got.doc || '');
  const kept = clip(text.trim(), LIMITS.DOC_MAX);
  return { text: kept.text, cut: kept.cut || Boolean(got.cut) };
}

export function sharing() {
  const dev = window.dev;
  const read = reader({ done: (app, answer, ok) => done(app, answer, ok) });
  on('share:in', () => take().catch((err) => console.error('[capri] share', err)));

  async function take() {
    const got = await call('share:take');
    if (!got || !dev.chat) return;
    const { chat, panel, brain } = dev;
    const lang = SAID[brain?.lang] ? brain.lang : 'en';
    // (1.12.0, Emma: "cuando cargo docs no se ven aquí, se ven en el otro chat") a file from the app's Chat tab (its 📎)
    // is answered there, not in her bubble's chat over your screen
    const app = got.app ? String(got.app) : '';
    if (!app) {
      await chat.start();
      if (!chat.open) return; // (her setup first: no AI yet)
    }
    for (let i = 0; i < 60 && chat.turn; i++) await new Promise((r) => setTimeout(r, 500));
    const text = String(got.text || '').trim();
    const said2 = SAID2[brain?.lang] || SAID2.en;
    // (1.16.x) the file's name and kind go with it, so her answer says what she was given (appchat.js)
    const attach = got.name ? { name: got.name, kind: got.kind } : null;
    const say = (line) => (app ? window.capriAppAnswer?.({ id: app, text: line, attach }) : chat.send(line));
    // a line of hers that is not a question for her AI (a file she can't read): said in the chat, nothing sent
    const notice = (line) => {
      if (app) return send('appchat:reply', { id: app, text: line, face: 'aside', ok: false });
      panel.setActions?.([]);
      panel.setChatBusy(false);
      panel.setFace('aside');
      panel.stream(line, { done: true });
    };
    // (1.17) the app is locked: nothing shared is read (receipts, links, voice notes, files) until it's opened
    const held = lockedLine();
    if (held) return notice(held);
    // (1.13.0) an APK or a file she doesn't read: the facts go in, she explains them like a friend who knows phones
    if ((got.kind === 'apk' || got.kind === 'file') && got.doc) {
      const said3 = SAID3[brain?.lang] || SAID3.en;
      const name = got.name ? ` (${got.name})` : '';
      const how = got.kind === 'apk'
        ? 'what this app is and who makes it if you know, whether the version is new or old, and whether any permission looks odd for what it is. Say that Android is about to show its installer so they decide, and that you will never install anything by yourself. If it looks suspicious, say so plainly.'
        : 'what kind of file this is, what usually opens it, what it might contain (guess only from the name, type, size and the entries listed) and whether it is safe to open. You cannot open it yourself: say so if they ask for its contents.';
      say(`${said3[got.kind]}${name}${text ? `: ${text}` : ''}\n\n(Note for you, never repeat it: these are the facts of the file. Tell them, in a few short lines and as yourself, ${how} The facts:\n"""\n${String(got.doc).slice(0, 4000)}\n""")`);
      return;
    }
    // (1.12.0) a Word or text file: its words go in with your message, and she works on them like a friend who reads it
    // (1.16.x) a PDF that can't be read as text (encrypted, too big, or it broke): said plainly, what to do
    if (got.kind === 'pdf' && got.pdfCode) {
      const msg = PDF_CODE[got.pdfCode]?.[lang] || PDF_CODE[got.pdfCode]?.en || PDF_CODE.error.en;
      notice(msg);
      return;
    }
    if (got.kind === 'pdf' && got.doc) {
      const name = got.name ? ` (${got.name})` : '';
      dev.study?.remember({ text: got.doc, name: got.name, conv: window.capriConv, offer: Boolean(app) }); // (study) her exam can use it (study.js)
      say(`${said2.pdf}${name}${text ? `: ${text}` : ''}\n\n(Note for you, never repeat it: this PDF's text was extracted on the device, page by page. Read all of it and help like a study and work buddy.${got.cut ? ` ${CUT_NOTE}` : ''} The text:\n"""\n${String(got.doc)}\n""")`);
      return;
    }
    if (got.kind === 'doc' && (got.doc || got.raw)) {
      const name = got.name ? ` (${got.name})` : '';
      const body = docBody(got);
      dev.study?.remember({ text: body.text, name: got.name, conv: window.capriConv, offer: Boolean(app) }); // (study) her exam can use it (study.js)
      say(`${said2.doc}${name}${text ? `: ${text}` : ''}\n\n(Note for you, never repeat it: this is the document's text. Read it and help with it as yourself, like a study and work buddy: what it's about in a few lines, and anything they asked (mistakes, a summary, ideas to make it better, answers to its exercises explained step by step).${body.cut ? ` ${CUT_NOTE}` : ''} The text:\n"""\n${body.text}\n""")`);
      return;
    }
    // (1.17.0) a voice note: written down by her ears (offline first), and told in a few lines (reader.js)
    if (got.kind === 'voicenote') return read.voiceNote(got, app);
    // (1.12.0) a song or a sound: Gemini hears it (host.js hearSound)
    if (got.kind === 'audio' && got.audio) return hear({ audio: got.audio, format: got.format, quote: [said2.audio, got.name, text].filter(Boolean).join(' · '), text, app });
    // (1.14.0) a video shared with her: its sound is heard (with one of its frames); without a Gemini key the frames answer below
    let bubble = false; // (the quote is already on the chat, from hear)
    let ear = ''; // (her note, for the frames answer: she can't hear this video's sound)
    if (got.kind === 'video' && got.audio) {
      const heard = await hear({ audio: got.audio, format: got.format, quote: [SAID[lang].video, text].filter(Boolean).join(': '), text, app, image: got.image || '', video: true, quiet: true });
      if (heard?.code !== 'noear') return;
      if (!got.image) return done(app, said2.noear, false); // (no picture either: only the reason to say)
      bubble = !app;
      ear = `\n\n(Note for you, never repeat it: you could not hear the sound of this video. Say so in one short line at the end, in their language: ${said2.noear})`;
    }
    // (1.16.x) an image-only PDF that came without its picture: said as it is (no picture to look at)
    if (got.kind === 'pdf' && !got.image) {
      notice(PDF_NOTICE[lang] || PDF_NOTICE.en);
      return;
    }
    if (got.kind === 'text' || !got.image) {
      // (1.14.0) a link to a video: she can't open it, so she says how to get her to hear it
      const platform = text ? videoLink(text) : '';
      // (1.17.0) a link to an article or a page: the phone opens it and she tells it in a few lines (a video's link goes on below)
      // (1.18) she was asked «¿esto es estafa?» (or it is said with the text): she looks for signs, never opens it
      if (got.kind === 'text' && text && scamWants(text)?.check && await read.scam({ text }, app)) return;
      // (1.18) she was waiting for a recipe (or you shared it with «cocinemos…»): she cooks it with you, never just tells it
      if (got.kind === 'text' && text && window.dev?.cook?.wants?.(text)) {
        const cooked = await Promise.resolve(window.dev.cook.fromChat(text)).catch(() => null);
        if (cooked?.line) return done(app, cooked.line, true);
      }
      if (got.kind === 'text' && !platform && sharedLink(text) && await read.link(text, app)) return;
      if (platform) say(`${text}\n\n(Note for you, never repeat it: this message holds a link to a video on ${platform === 'other' ? 'a video site' : platform}. You cannot open links or download videos from platforms. React like a friend and tell them in one short line that if they open it, play it and say "escucha este video", you will listen to its audio. ${chat.languageNote()})`);
      else if (text) say(text);
      else if (app) send('appchat:reply', { id: app, text: '…', face: 'aside', ok: false });
      return;
    }
    // (1.18) a screenshot or photo, after «¿esto es estafa?» (or asked with it): she reads it for signs of a scam
    if (got.kind === 'image' && got.image && (scamArmed() || asksScam(text))) return void await read.scam({ text, image: got.image }, app);
    // (1.17.0) a receipt: the photo is read on the device and she proposes the expense; nothing is saved without your yes, and the
    // photo goes nowhere (unless her AI must read it and you say so, each time). All of it stays private (not her AI's context, not the account copy)
    if (got.kind === 'image' && got.image && dev.care?.wantsPhoto?.(text)) {
      const quote = [SAID[lang].image, text].filter(Boolean).join(': ');
      const first = await dev.care.attachPhoto(got.image);
      if (app) {
        send('appchat:reply', { id: app, text: first.line, face: first.face, ok: true });
        dev.chatVoice?.say?.(first.line, `app-${app}`);
      } else {
        panel.setActions?.([]);
        panel.chatTurn({ quote, face: 'surprised' });
        panel.setChatBusy(false);
        panel.setFace(first.face);
        panel.stream(first.line, { done: true });
      }
      send('chatlog:add', { q: quote, a: first.line, at: Date.now(), c: window.capriConv, p: true });
      return;
    }
    if (got.kind === 'image' && got.image && wantsReceipt(text)) {
      const quote = [SAID[lang].image, text].filter(Boolean).join(': ');
      const first = await receiptPhoto({ image: got.image, lang });
      if (app) {
        send('appchat:reply', { id: app, text: first.line, face: first.face, ok: true });
        dev.chatVoice?.say?.(first.line, `app-${app}`);
      } else {
        panel.setActions?.([]);
        panel.chatTurn({ quote, face: 'surprised' });
        panel.setChatBusy(false);
        panel.setFace(first.face);
        panel.stream(first.line, { done: true });
      }
      send('chatlog:add', { q: quote, a: first.line, at: Date.now(), c: window.capriConv, p: true });
      return;
    }
    const id = Date.now();
    chat.turn = id;
    const quote = [said2[got.kind] || SAID[lang][got.kind] || SAID[lang].image, got.pdfNoText ? (PDF_NOTICE[lang] || PDF_NOTICE.en) : '', text].filter(Boolean).join(': ');
    chat.history.push({ role: 'user', content: quote });
    if (!app) {
      panel.setActions?.([]);
      if (!bubble) panel.chatTurn({ quote, face: 'surprised' });
      panel.setChatBusy(true);
    }
    const what = got.kind === 'video'
      ? 'three frames of a video (from its start, middle and end, side by side)'
      : got.kind === 'pdf'
        ? `${got.pdfNoText ? 'an image-only PDF (no selectable text was found)' : 'the first pages of a PDF document'}${got.name ? ` called "${got.name}"` : ''}, side by side (read them and help like a study and work buddy: what it's about, and what they ask: mistakes, a summary, ideas, or the answers to its exercises explained step by step)`
        : 'a picture';
    const res = await window.host.lookSay({
      id: window.host.lookPut(got.image),
      persona: chat.lookPersona(),
      history: chat.history.slice(-12, -1),
      prompt: `${text || '(no message, just this)'}\n\n(Note for you, never repeat it: the user just shared ${what} with you from another app, like sending it to a friend. React to what's in it as yourself, in a few sentences: what it is, what you think, a joke if it fits; if they asked something about it, answer that. ${chat.languageNote()})${dev.school?.tutor?.(text, { image: true }) ? ` (Note for you, never repeat it, it replaces the instruction to just react: ${dev.school.tutor(text, { image: true })})` : ''}${ear}`,
    });
    if (chat.turn !== id) return;
    chat.turn = 0;
    const tl = brain.t.look;
    let answer;
    if (!res?.ok) {
      const model = String(res?.model || '…').replace(/:latest$/, '');
      chat.history.pop();
      answer = res?.code === 'novision' ? fmt(tl.noVision, { model }) : res?.code === 'noai' ? tl.noAI : fmt(tl.failed, { error: res?.error || '…' });
    } else {
      answer = String(res.text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim() || '…';
      if (app) dev.chatVoiceSkip = true;
      chat.remember({ role: 'assistant', content: answer });
      dev.chatVoiceSkip = false;
    }
    done(app, answer, !!res?.ok);
  }

  // her answer: in the app's Chat tab (and said with her voice), or in her bubble's chat
  function done(app, answer, ok) {
    const { panel } = dev;
    if (app) {
      send('appchat:reply', { id: app, text: answer, face: ok ? 'laugh' : 'wide', ok });
      if (ok) dev.chatVoice?.say?.(answer, `app-${app}`);
      return;
    }
    panel.setFace(ok ? 'laugh' : 'wide');
    panel.stream(answer, { done: true });
    panel.setChatBusy(false);
  }

  // a sound, heard by her AI (Gemini): what song it is, who sings it, what she thinks of it
  // (1.14.0) video: the sound of a video (and one picture of it, when there is one). quiet: a missing Gemini key is returned
  // ({ code: 'noear' }) and nothing is posted, so the caller can answer another way
  async function hear({ audio, format, quote, text, app = '', image = '', video = false, quiet = false }) {
    const { chat, panel } = dev;
    const id = Date.now();
    chat.turn = id;
    chat.history.push({ role: 'user', content: quote });
    if (!app) {
      panel.setActions?.([]);
      panel.chatTurn({ quote, face: 'surprised' });
      panel.setChatBusy(true);
    }
    const res = await window.host.hearSay({
      audio, format, image,
      persona: chat.lookPersona(),
      history: chat.history.slice(-8, -1),
      prompt: video
        ? `${text || '(no message, just this)'}\n\n(Note for you, never repeat it: the user had you listen to the audio of a video${image ? ' and look at one screenshot of it' : ''}. Tell them, as yourself and in a few short sentences: what the video is about, the key things said (quote one or two short lines, in the language spoken, and translate them if it differs from the user's language), the mood; if it is only music say so and, if you recognize it, which song. Never claim to have seen or heard what is not there; if the audio is mostly silent or unclear, say so. If they asked something about it, answer that. ${chat.languageNote()})`
        : `${text || '(no message, just this)'}\n\n(Note for you, never repeat it: the user shared a sound with you. If it's music: say which song it is and who sings it if you recognize it (say so honestly if you aren't sure), and what you think of it. If it's someone talking: what they say, briefly. Answer as yourself, a few sentences. ${chat.languageNote()})`,
    });
    if (chat.turn !== id) return;
    chat.turn = 0;
    if (quiet && res?.code === 'noear') {
      chat.history.pop();
      return res;
    }
    let answer;
    if (!res?.ok) {
      chat.history.pop();
      const s2 = SAID2[dev.brain?.lang] || SAID2.en;
      answer = res?.code === 'noear' ? s2.noear : fmt(dev.brain.t.look.failed, { error: res?.error || '…' });
    } else {
      answer = String(res.text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim() || '…';
      if (app) dev.chatVoiceSkip = true;
      chat.remember({ role: 'assistant', content: answer });
      dev.chatVoiceSkip = false;
    }
    done(app, answer, !!res?.ok);
  }
  // "Capri, ¿qué canción es esta?": she listens for 10 s (Ears.kt: her ears step aside meanwhile), then hears it
  // (1.14.0) source 'system' is a video: listenSeconds(quote) of its sound, and one picture of its screen at the end
  async function song(quote, source = 'mic') {
    const { chat, brain } = dev;
    await chat.start();
    if (!chat.open) return;
    for (let i = 0; i < 60 && chat.turn; i++) await new Promise((r) => setTimeout(r, 500));
    const video = source === 'system';
    const secs = video ? listenSeconds(quote) : 10;
    dev.panel.chatTurn({ quote: video ? fmt(LISTENING[brain?.lang] || LISTENING.en, { n: secs }) : `🎧 ${quote}`, face: 'focus' });
    const rec = await window.host.hearRecord(secs, source, video);
    if (!rec?.audio) {
      const s2 = SAID2[brain?.lang] || SAID2.en;
      return dev.panel.stream((video ? s2.novideo : s2.nomic) || '…', { done: true });
    }
    return hear({ audio: rec.audio, format: 'wav', quote: `🎧 ${quote}`, text: quote, image: rec.image || '', video });
  }
  return { hear, song, video: (quote) => song(quote, 'system'), link: (text, app) => read.link(text, app), scam: (text, app) => read.scam({ text }, app) };
}
