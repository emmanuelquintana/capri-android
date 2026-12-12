// "Compartir → Capri" (1.9.0, the community: "que puedas compartir cosas como videos o imágenes a
// Capri, así como pasa con ChatGPT"). Any app's share button: ShareActivity.kt takes the picture (a
// video as three of its frames) and her page gets `share:in`. She opens her chat and reacts to it
// like a friend you sent it to, with the conversation so far in mind; then you go on talking about it.
// A text or a link alone goes in as your message. Her AI has to see pictures for the rest (as for
// her looks at your screen): she says so if hers can't.

import { call, on, send } from './native.js';
import { listenSeconds, videoLink } from './video-core.js'; // (1.14.0) how long a video's sound, and the links to videos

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
  es: '⚠️ Este PDF parece ser solo imágenes; no encontré texto seleccionable.',
  en: '⚠️ This PDF appears to contain images only; no selectable text was found.',
  fr: '⚠️ Ce PDF semble contenir uniquement des images ; aucun texte sélectionnable trouvé.',
  pt: '⚠️ Este PDF parece conter apenas imagens; não encontrei texto selecionável.',
  ru: '⚠️ Похоже, в PDF только изображения; выделяемый текст не найден.',
  vi: '⚠️ PDF này có vẻ chỉ có hình ảnh; không tìm thấy văn bản có thể chọn.',
  ja: '⚠️ このPDFは画像のみのようです。選択できるテキストがありません。',
  de: '⚠️ Dieses PDF enthält anscheinend nur Bilder; kein auswählbarer Text gefunden.',
  it: '⚠️ Questo PDF sembra contenere solo immagini; non ho trovato testo selezionabile.',
};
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

export function sharing() {
  const dev = window.dev;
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
    const say = (line) => (app ? window.capriAppAnswer?.({ id: app, text: line }) : chat.send(line));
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
    if (got.kind === 'pdf' && got.doc) {
      const name = got.name ? ` (${got.name})` : '';
      say(`${said2.pdf}${name}${text ? `: ${text}` : ''}\n\n(Note for you, never repeat it: this PDF's text was extracted on the device, page by page. Read all of it and help like a study and work buddy. The text:\n"""\n${String(got.doc)}\n""")`);
      return;
    }
    if (got.kind === 'doc' && got.doc) {
      const name = got.name ? ` (${got.name})` : '';
      say(`${said2.doc}${name}${text ? `: ${text}` : ''}\n\n(Note for you, never repeat it: this is the document's text. Read it and help with it as yourself, like a study and work buddy: what it's about in a few lines, and anything they asked (mistakes, a summary, ideas to make it better, answers to its exercises explained step by step). The text:\n"""\n${String(got.doc).slice(0, 12000)}\n""")`);
      return;
    }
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
    if (got.kind === 'text' || !got.image) {
      // (1.14.0) a link to a video: she can't open it, so she says how to get her to hear it
      const platform = text ? videoLink(text) : '';
      if (platform) say(`${text}\n\n(Note for you, never repeat it: this message holds a link to a video on ${platform === 'other' ? 'a video site' : platform}. You cannot open links or download videos from platforms. React like a friend and tell them in one short line that if they open it, play it and say "escucha este video", you will listen to its audio. ${chat.languageNote()})`);
      else if (text) say(text);
      else if (app) send('appchat:reply', { id: app, text: '…', face: 'aside', ok: false });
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
      prompt: `${text || '(no message, just this)'}\n\n(Note for you, never repeat it: the user just shared ${what} with you from another app, like sending it to a friend. React to what's in it as yourself, in a few sentences: what it is, what you think, a joke if it fits; if they asked something about it, answer that. ${chat.languageNote()})${ear}`,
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
  return { hear, song, video: (quote) => song(quote, 'system') };
}
