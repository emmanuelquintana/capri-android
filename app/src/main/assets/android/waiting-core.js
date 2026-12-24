// (1.17.x) While her chat waits for the AI: what is happening, a cancel button, and a failed answer said in one
// phrase with the button that fixes it. Words only: no window, no imports, so it runs in Node too
// (tools/tests/waiting-core.test.mjs). waiting.js wraps host.chatSend and puts these words on her panel.
//   LANGS:                     the 9 app languages
//   stageOf(secs):             null | 'thinking' | 'still' | 'long'
//   waitLine(lang, stage, {fell, name}): what she says while she waits ('' when there is nothing to say)
//   cancelLabel / cancelledLine(lang)
//   fixLabel(lang, fix):       the button's words for a fix id ('' when unknown)
//   failLine(lang, kind):      one short sentence for a failed answer
//   planFor(res, {free, online}): { kind, fix } for a chatSend failure, or null (stopped, too long)
//   planFromProblem(problem):  { kind, fix } for one selfcheck problem ({ id, fix }), or null

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];

const T = {
  es: {
    thinking: 'Pensando…', still: 'Sigo pensando, la IA tarda un poco…', long: 'Está tardando más de lo normal. Puedes cancelar si quieres.',
    fell: '{name} está ocupada, pruebo otra IA…', generic: 'la IA',
    cancel: 'Cancelar', cancelled: 'Listo, lo cancelé.',
  },
  en: {
    thinking: 'Thinking…', still: 'Still thinking, the AI is taking a little while…', long: 'It is taking longer than usual. You can cancel if you want.',
    fell: '{name} is busy, I’m trying another AI…', generic: 'the AI',
    cancel: 'Cancel', cancelled: 'Done, I cancelled it.',
  },
  fr: {
    thinking: 'Je réfléchis…', still: 'Je réfléchis encore, l’IA prend un peu de temps…', long: 'Ça prend plus de temps que d’habitude. Tu peux annuler si tu veux.',
    fell: '{name} est occupée, j’essaie une autre IA…', generic: 'l’IA',
    cancel: 'Annuler', cancelled: 'C’est fait, je l’ai annulé.',
  },
  pt: {
    thinking: 'Pensando…', still: 'Sigo pensando, a IA demora um pouco…', long: 'Está demorando mais que o normal. Você pode cancelar se quiser.',
    fell: '{name} está ocupada, tento outra IA…', generic: 'a IA',
    cancel: 'Cancelar', cancelled: 'Pronto, cancelei.',
  },
  ru: {
    thinking: 'Думаю…', still: 'Всё ещё думаю, ИИ немного медлит…', long: 'Это занимает больше времени, чем обычно. Можно отменить.',
    fell: '{name} занят, пробую другой ИИ…', generic: 'ИИ',
    cancel: 'Отменить', cancelled: 'Готово, отменила.',
  },
  vi: {
    thinking: 'Đang nghĩ…', still: 'Mình vẫn đang nghĩ, AI hơi chậm…', long: 'Lâu hơn bình thường. Bạn có thể hủy nếu muốn.',
    fell: '{name} đang bận, mình thử AI khác…', generic: 'AI',
    cancel: 'Hủy', cancelled: 'Xong, mình đã hủy.',
  },
  ja: {
    thinking: '考えてるよ…', still: 'まだ考えてるよ、AIが少し時間がかかってる…', long: 'いつもより時間がかかってるよ。やめたければキャンセルできるよ。',
    fell: '{name}は混んでるので、別のAIを試すね…', generic: 'AI',
    cancel: 'キャンセル', cancelled: 'わかった、キャンセルしたよ。',
  },
  de: {
    thinking: 'Ich denke nach…', still: 'Ich denke noch, die KI braucht etwas…', long: 'Es dauert länger als sonst. Du kannst abbrechen, wenn du willst.',
    fell: '{name} ist beschäftigt, ich probiere eine andere KI…', generic: 'die KI',
    cancel: 'Abbrechen', cancelled: 'Erledigt, ich habe es abgebrochen.',
  },
  it: {
    thinking: 'Sto pensando…', still: 'Sto ancora pensando, l’IA ci mette un po’…', long: 'Sta impiegando più del solito. Puoi annullare se vuoi.',
    fell: '{name} è occupata, provo un’altra IA…', generic: 'l’IA',
    cancel: 'Annulla', cancelled: 'Fatto, l’ho annullato.',
  },
};

const FIX = {
  es: { ai_free: 'Usar la IA gratis', retry: 'Reintentar', wifi: 'Abrir Wi-Fi', mic: 'Dar permiso del micrófono', voice_on: 'Encender mis oídos', volume: 'Subir volumen', overlay: 'Dar permiso para aparecer', battery: 'Quitar restricción de batería', notify: 'Activar avisos' },
  en: { ai_free: 'Use the free AI', retry: 'Try again', wifi: 'Open Wi-Fi', mic: 'Give microphone permission', voice_on: 'Turn my ears on', volume: 'Turn volume up', overlay: 'Allow showing over apps', battery: 'Remove battery restriction', notify: 'Turn on notifications' },
  fr: { ai_free: 'Utiliser l’IA gratuite', retry: 'Réessayer', wifi: 'Ouvrir le Wi-Fi', mic: 'Autoriser le micro', voice_on: 'Rallumer mes oreilles', volume: 'Monter le volume', overlay: 'Autoriser l’affichage par-dessus', battery: 'Retirer la restriction de batterie', notify: 'Activer les notifications' },
  pt: { ai_free: 'Usar a IA grátis', retry: 'Tentar de novo', wifi: 'Abrir Wi-Fi', mic: 'Dar permissão do microfone', voice_on: 'Ligar meus ouvidos', volume: 'Aumentar o volume', overlay: 'Dar permissão para aparecer', battery: 'Tirar a restrição de bateria', notify: 'Ativar avisos' },
  ru: { ai_free: 'Использовать бесплатный ИИ', retry: 'Повторить', wifi: 'Открыть Wi-Fi', mic: 'Разрешить микрофон', voice_on: 'Включить мои уши', volume: 'Сделать громче', overlay: 'Разрешить показ поверх приложений', battery: 'Снять ограничение батареи', notify: 'Включить уведомления' },
  vi: { ai_free: 'Dùng AI miễn phí', retry: 'Thử lại', wifi: 'Mở Wi-Fi', mic: 'Cấp quyền micro', voice_on: 'Bật lại tai', volume: 'Tăng âm lượng', overlay: 'Cấp quyền hiển thị trên ứng dụng', battery: 'Gỡ hạn chế pin', notify: 'Bật thông báo' },
  ja: { ai_free: '無料のAIを使う', retry: 'もう一度', wifi: 'Wi-Fiを開く', mic: 'マイクの許可を出す', voice_on: '耳をオンにする', volume: '音量を上げる', overlay: '表示の許可を出す', battery: 'バッテリーの制限をはずす', notify: '通知をオンにする' },
  de: { ai_free: 'Die kostenlose KI nutzen', retry: 'Nochmal versuchen', wifi: 'WLAN öffnen', mic: 'Mikrofon-Erlaubnis geben', voice_on: 'Meine Ohren einschalten', volume: 'Lautstärke erhöhen', overlay: 'Anzeige-Erlaubnis geben', battery: 'Akku-Beschränkung aufheben', notify: 'Benachrichtigungen aktivieren' },
  it: { ai_free: 'Usa l’IA gratuita', retry: 'Riprova', wifi: 'Apri Wi-Fi', mic: 'Dai il permesso del microfono', voice_on: 'Riaccendi le mie orecchie', volume: 'Alza il volume', overlay: 'Dai il permesso di apparire', battery: 'Rimuovi la restrizione della batteria', notify: 'Attiva gli avvisi' },
};

const FAIL = {
  es: { key: 'La clave de tu IA no funciona.', busy: 'La IA está ocupada ahora mismo.', freebusy: 'La IA gratis está muy ocupada, prueba en un momento.', offline: 'No tengo internet.', mic: 'No puedo usar el micrófono.', ears: 'Mis oídos se apagaron.', other: 'Algo falló al contestar.' },
  en: { key: 'Your AI key doesn’t work.', busy: 'The AI is busy right now.', freebusy: 'The free AI is very busy, try in a moment.', offline: 'I have no internet.', mic: 'I can’t use the microphone.', ears: 'My ears went off.', other: 'Something went wrong answering.' },
  fr: { key: 'La clé de ton IA ne marche pas.', busy: 'L’IA est occupée pour le moment.', freebusy: 'L’IA gratuite est très occupée, réessaie dans un instant.', offline: 'Je n’ai pas internet.', mic: 'Je ne peux pas utiliser le micro.', ears: 'Mes oreilles se sont éteintes.', other: 'Quelque chose a échoué en répondant.' },
  pt: { key: 'A chave da sua IA não funciona.', busy: 'A IA está ocupada agora.', freebusy: 'A IA grátis está muito ocupada, tente em instantes.', offline: 'Estou sem internet.', mic: 'Não consigo usar o microfone.', ears: 'Meus ouvidos se apagaram.', other: 'Algo falhou ao responder.' },
  ru: { key: 'Ключ твоего ИИ не работает.', busy: 'ИИ сейчас занят.', freebusy: 'Бесплатный ИИ очень занят, попробуй через минуту.', offline: 'У меня нет интернета.', mic: 'Я не могу использовать микрофон.', ears: 'Мои уши выключились.', other: 'Что-то пошло не так при ответе.' },
  vi: { key: 'Khóa AI của bạn không hoạt động.', busy: 'AI đang bận lúc này.', freebusy: 'AI miễn phí đang rất bận, thử lại sau chút nhé.', offline: 'Mình không có internet.', mic: 'Mình không dùng được micro.', ears: 'Tai của mình đã tắt.', other: 'Có lỗi khi trả lời.' },
  ja: { key: 'AIのキーが使えないよ。', busy: 'AIは今混んでるよ。', freebusy: '無料のAIがとても混んでるよ。少ししてからまた試してね。', offline: 'インターネットにつながってないよ。', mic: 'マイクが使えないよ。', ears: '耳がオフになっちゃった。', other: '返事の途中で何か失敗したよ。' },
  de: { key: 'Der Schlüssel deiner KI funktioniert nicht.', busy: 'Die KI ist gerade beschäftigt.', freebusy: 'Die kostenlose KI ist sehr beschäftigt, probier es gleich noch mal.', offline: 'Ich habe kein Internet.', mic: 'Ich kann das Mikrofon nicht benutzen.', ears: 'Meine Ohren sind ausgegangen.', other: 'Beim Antworten ist etwas schiefgegangen.' },
  it: { key: 'La chiave della tua IA non funziona.', busy: 'L’IA è occupata in questo momento.', freebusy: 'L’IA gratuita è molto occupata, riprova tra poco.', offline: 'Non ho internet.', mic: 'Non posso usare il microfono.', ears: 'Le mie orecchie si sono spente.', other: 'Qualcosa è andato storto nella risposta.' },
};

const pick = (lang) => (T[lang] ? lang : 'en');

/** Which stage of waiting it is, by the seconds gone: nothing before 4 s. */
export function stageOf(secs) {
  if (secs < 4) return null;
  if (secs < 12) return 'thinking';
  if (secs < 30) return 'still';
  return 'long';
}

/** What she says while she waits. [fell]: the AI she was on is busy and she is trying another (name = its label). */
export function waitLine(lang, stage, { fell, name } = {}) {
  const t = T[pick(lang)];
  if (fell) return t.fell.replace('{name}', String(name || '').trim() || t.generic);
  if (stage === 'thinking' || stage === 'still' || stage === 'long') return t[stage];
  return '';
}

export function cancelLabel(lang) {
  return T[pick(lang)].cancel;
}

export function cancelledLine(lang) {
  return T[pick(lang)].cancelled;
}

/** The button's words for a fix id ('' when unknown). */
export function fixLabel(lang, fix) {
  return (FIX[pick(lang)] || {})[fix] || '';
}

/** One short sentence for a failed answer ('' when the kind is unknown). */
export function failLine(lang, kind) {
  return (FAIL[pick(lang)] || {})[kind] || '';
}

const OFFLINE = /offline|network|fetch failed/i;
const KEY = /\b40[13]\b|invalid|unauthor|api key|nokey|nourl/i;

/**
 * The failed chatSend result ({ ok:false, error, code, busyText }) as a kind and the button that fixes it.
 * [free]: the answer came from the free AI. [online]: the phone has a network. null: nothing to offer.
 */
export function planFor(res, { free = false, online = true } = {}) {
  const error = String(res?.error || '');
  const code = res?.code || '';
  if (error === 'stopped' || code === 'too_long') return null;
  if (online === false || OFFLINE.test(error)) return { kind: 'offline', fix: 'wifi' };
  if (code === 'signin' || KEY.test(error)) return { kind: 'key', fix: free ? 'retry' : 'ai_free' };
  if (code === 'busy') return free ? { kind: 'freebusy', fix: 'retry' } : { kind: 'busy', fix: 'ai_free' };
  if (code === 'gone' || code === 'noai') return free ? { kind: 'other', fix: 'retry' } : { kind: 'busy', fix: 'ai_free' };
  return { kind: 'other', fix: 'retry' };
}

/** One selfcheck problem ({ id, fix }, from selfcheck-core problems()) as a kind and its fix; null when it has no fix. */
export function planFromProblem(problem) {
  const fix = problem?.fix;
  if (!fix) return null;
  const kinds = { mic: 'mic', silence: 'mic', ears: 'ears', offline: 'offline' };
  const kind = kinds[problem?.id];
  return kind ? { kind, fix } : null;
}

// (1.17) «cancela» while she is still thinking: the whole utterance is one cancel phrase (her name or oye/hey/ok before it is fine)
const CANCEL_WORDS = [
  'cancela', 'cancelar', 'cancélalo', 'déjalo', 'olvídalo', 'no importa', 'ya no', 'para', 'detente',
  'cancel', 'cancel that', 'never mind', 'forget it', 'stop', 'stop it',
  'annule', 'laisse tomber', 'oublie', 'arrête',
  'deixa pra lá', 'esquece',
  'отмена', 'отмени', 'забудь', 'стоп', 'хватит',
  'hủy', 'thôi', 'bỏ qua', 'dừng lại',
  'キャンセル', 'やめて', 'いいよ', 'ストップ',
  'abbrechen', 'abbrechen bitte', 'vergiss es', 'stopp',
  'annulla', 'lascia stare', 'lascia perdere', 'ferma',
];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
const CANCEL_ALT = [...new Set(CANCEL_WORDS)].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
const CANCEL_SAY = new RegExp(
  `^(?:(?:oye|hey|ok)[\\s,.!?]+)?(?:(?:capri|kapri|capi|капри|カプリ)[\\s,.!?:、。！？]*)?(?:${CANCEL_ALT})[\\s.!?¡¿…,;:。、！？]*$`,
  'iu',
);

/** True when the utterance is only a cancel word (max 5 words), e.g. «cancela», «Capri, cancela», «never mind». */
export function isCancelSay(text) {
  const said = String(text || '').trim();
  if (!said || said.split(/\s+/).length > 5) return false;
  return CANCEL_SAY.test(said);
}

/**
 * Doctor.kt's facts ({ mic, voiceOn, ears, busy }) as the problem to tell her about and its fix, or null.
 * Nothing when voice is off on purpose (never nag) or a call is on.
 */
export function micKind(facts) {
  if (facts?.voiceOn !== true || facts.busy) return null;
  if (facts.mic === false) return { kind: 'mic', fix: 'mic' };
  if (facts.ears === 'silenced') return { kind: 'mic', fix: 'mic' };
  if (/^error/.test(String(facts.ears || ''))) return { kind: 'ears', fix: 'voice_on' };
  return null;
}
