// Long messages and files (1.16.x, community: "poder escribir mensajes mucho más largos a Capri: mandaba código de
// un mod de Minecraft… el código se corta a la mitad"). Pure helpers, no DOM and no bridge: appchat.js uses them for
// what you write, share.js for what you share, and tools/tests/longtext.test.mjs checks them.

// Sizes, in characters. One place, so the chat, the files and the history agree.
export const LIMITS = Object.freeze({
  INPUT_MAX: 210000, // one message to her: a whole document (DOC_MAX) with the question (more: said plainly, sent in numbered parts)
  COUNT_FROM: 2000, // the chat shows a small counter from here on (and a long paste goes as pegado.txt)
  HISTORY_BUDGET: 60000, // what of the conversation she has in mind for a new message (the newest first)
  STORED_MAX: 12000, // a long message kept in your history: the start of it (what she was sent is in her answer)
  DOC_MAX: 200000, // a document's or a text file's text, as she gets it (said when it was cut)
  DOC_BYTES_MAX: 800000, // the bytes read of a text file before decoding (4 bytes a letter at most, so DOC_MAX fits)
  PART_MAX: 50, // parts in a long message written in pieces
  PART_TTL_MS: 10 * 60 * 1000, // parts not finished in ten minutes are forgotten
});

/**
 * An answer cleaned as she says it (`cleaner`: the shared clean(), which takes the marks out of the text), except
 * for the code in it: a fenced block (```…```) is kept as it was written, so `my_var`, `# comment` and `*` survive.
 */
export function cleanKeepingCode(text, cleaner) {
  const parts = String(text ?? '').split(/(```[\s\S]*?(?:```|$))/);
  return parts.map((p, i) => (i % 2 === 1 ? p : cleaner(p))).join('').trim();
}

/** The first `max` characters, never splitting a pair of surrogates. */
export function clip(text, max) {
  const s = String(text ?? '');
  if (s.length <= max) return { text: s, cut: false };
  let end = max;
  const code = s.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1; // a high surrogate at the cut: left for the next part
  return { text: s.slice(0, end), cut: true };
}

/** What of a long message stays in your history: its start, and a note that it was cut there. */
export function storedText(text, max = LIMITS.STORED_MAX) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  return `${clip(s, max).text}\n[…text trimmed in this history; the whole text was sent when it was written]`;
}

/**
 * The newest messages that fit in `budget` characters. The last one always stays, even if it alone is longer
 * (the message being answered is never dropped); older ones go first, whole, never cut in the middle.
 */
export function fitHistory(messages, budget = LIMITS.HISTORY_BUDGET) {
  const list = Array.isArray(messages) ? messages : [];
  const out = [];
  let used = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const size = String(list[i]?.content ?? '').length;
    if (out.length > 0 && used + size > budget) break;
    out.unshift(list[i]);
    used += size;
  }
  return out;
}

// «Parte 2/5:» at the start of a message: a long text written in pieces. The mark has to end the way a mark does
// (a colon, a bracket, a dash or the end of the line), so «parte 1/2 del examen es fácil» is just a sentence.
const PART = /^\s*\[?\s*(?:parte|part|partie|часть|phần|パート|teil)\s*(\d{1,2})\s*(?:\/|de|of|sur|von|из|di)\s*(\d{1,2})\s*\]?(?=\s*[:)\]\-—]|[ \t]*(?:\r?\n|$))\s*[:)\]\-—]?[ \t]*(?:\r?\n)?/iu;

/** { n, total, body } when the message is a numbered part of a longer one, else null. */
export function parsePart(text) {
  const m = PART.exec(String(text ?? ''));
  if (!m) return null;
  const n = Number(m[1]);
  const total = Number(m[2]);
  if (total < 2 || total > LIMITS.PART_MAX || n < 1 || n > total) return null;
  return { n, total, body: String(text).slice(m[0].length) };
}

/**
 * The parts of one long message, as they come (in any order). One set at a time: a part 1 starts a new set, and a
 * set not finished within PART_TTL_MS is forgotten. Complete: { status: 'complete', text } with all of it in order.
 */
export class PartBuffer {
  constructor(ttl = LIMITS.PART_TTL_MS) {
    this.ttl = ttl;
    this.cur = null;
  }

  add(part, now = Date.now()) {
    if (this.cur && now - this.cur.at > this.ttl) this.cur = null;
    if (!this.cur || this.cur.total !== part.total || (part.n === 1 && this.cur.parts.has(1))) {
      this.cur = { total: part.total, at: now, parts: new Map() };
    }
    this.cur.parts.set(part.n, part.body);
    this.cur.at = now;
    if (this.cur.parts.size < part.total) return { status: 'waiting', n: part.n, total: part.total, have: this.cur.parts.size };
    let text = '';
    for (let i = 1; i <= part.total; i++) {
      const body = this.cur.parts.get(i) ?? '';
      text += (text && !text.endsWith('\n') ? '\n' : '') + body;
    }
    this.cur = null;
    return { status: 'complete', text: text.trim() };
  }
}

/**
 * The text of a file's bytes: BOM first, then UTF-8 (a letter cut by the end of the bytes is allowed), UTF-16 (many
 * zero bytes, or no BOM), else Windows-1252 (what Latin-1 files and most old Word files are). Never throws.
 * Returns { text, encoding }.
 */
export function decodeText(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const run = (label, data) => new TextDecoder(label).decode(data);
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: run('utf-8', b.subarray(3)), encoding: 'utf-8' };
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return { text: run('utf-16le', b.subarray(2)), encoding: 'utf-16le' };
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return { text: run('utf-16be', b.subarray(2)), encoding: 'utf-16be' };
  const odd = countZeros(b, 1);
  const even = countZeros(b, 0);
  if (odd + even > b.length / 10) {
    // UTF-16 without a BOM: the zero bytes sit on the side of the ASCII letters (odd = little-endian, even = big-endian)
    const encoding = even > odd ? 'utf-16be' : 'utf-16le';
    return { text: run(encoding, b), encoding };
  }
  for (let drop = 0; drop <= 3 && drop <= b.length; drop++) {
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(0, b.length - drop)), encoding: 'utf-8' };
    } catch {
      // not UTF-8 (or cut in the middle of a letter): another try
    }
  }
  return { text: run('windows-1252', b), encoding: 'windows-1252' };
}

function countZeros(b, from = 1) {
  let n = 0;
  for (let i = from; i < b.length; i += 2) if (b[i] === 0) n++;
  return n;
}

// Texts for you, in the chat's nine languages (the same keys as the rest of her pages).
const L = (es, en, fr, pt, ru, vi, ja, de, it) => ({ es, en, fr, pt, ru, vi, ja, de, it });
export const RECEIVED = L(
  'Recibido (parte {i}/{n}). Mándame la siguiente.',
  'Received (part {i}/{n}). Send the next one.',
  'Reçu (partie {i}/{n}). Envoie la suivante.',
  'Recebido (parte {i}/{n}). Manda a próxima.',
  'Получила (часть {i}/{n}). Присылай следующую.',
  'Đã nhận (phần {i}/{n}). Gửi phần tiếp theo nhé.',
  '受け取ったよ（パート {i}/{n}）。次をちょうだい。',
  'Erhalten (Teil {i}/{n}). Schick den nächsten.',
  'Ricevuto (parte {i}/{n}). Mandami la prossima.',
);
export const TOO_BIG = L(
  'Ese mensaje tiene {chars} caracteres y el máximo por mensaje es {max}. Mándalo en partes: empieza cada una con «Parte 1/3:», «Parte 2/3:»…',
  'That message has {chars} characters and the limit per message is {max}. Send it in parts: start each one with “Part 1/3:”, “Part 2/3:”…',
  'Ce message fait {chars} caractères et la limite par message est de {max}. Envoie-le en parties : commence chacune par « Partie 1/3 : », « Partie 2/3 : »…',
  'Essa mensagem tem {chars} caracteres e o limite por mensagem é {max}. Manda em partes: começa cada uma com «Parte 1/3:», «Parte 2/3:»…',
  'В этом сообщении {chars} символов, а лимит на одно сообщение — {max}. Отправь по частям: каждую начни с «Часть 1/3:», «Часть 2/3:»…',
  'Tin nhắn này có {chars} ký tự, giới hạn mỗi tin là {max}. Hãy gửi theo phần: mỗi phần bắt đầu bằng «Phần 1/3:», «Phần 2/3:»…',
  'このメッセージは{chars}文字で、1通の上限は{max}文字だよ。「パート 1/3:」「パート 2/3:」のように分けて送ってね。',
  'Diese Nachricht hat {chars} Zeichen, das Limit pro Nachricht ist {max}. Schick sie in Teilen: beginne jeden mit „Teil 1/3:“, „Teil 2/3:“…',
  'Questo messaggio ha {chars} caratteri e il limite per messaggio è {max}. Mandalo a parti: inizia ciascuna con «Parte 1/3:», «Parte 2/3:»…',
);
