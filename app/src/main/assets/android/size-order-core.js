// Tamaño de Capri por voz: «hazte más grande», «ponte más chica», «hazte lo más pequeña posible», «tamaño normal»
// (config «scale», los cinco tamaños del selector: Mini, Chica, Normal, Grande, Enorme). Palabras puras, sin DOM ni
// ventana, así corre también en Node (tools/tests/size-order-core.test.mjs). La MISMA copia está en capri-android
// (app/src/main/assets/android/size-order-core.js) y en capri-desktop (web/android/size-order-core.js, que trae
// tools/sync-android.mjs): si cambias una, cambia la otra.
//   askedSize(raw):               { dir:'up'|'down', steps:1|2 } | { level:0.35|0.6|1.0 } | null
//   nextScale(current, order):    la escala nueva entre los cinco tamaños (un nivel, o los pasos desde el más cercano)
//   sizeResult(current, order):   { ok:true, scale, dir? } | { ok:true, limit:'max'|'min' } (ya no puede crecer / encoger)
//   sizeLine(lang, result):       { line, face }: su frase para eso (un fallo también)
//
// Lo que NO es una orden: una frase sin ella misma (o sin la palabra «tamaño»: «más grande» a secas), una negación,
// y todo lo que es de otra cosa: volumen, brillo, letra o fuente, pantalla o ventana (esas van por su orden o por su IA).

// ---------- los tamaños (scale), como en el selector ----------
export const SIZES = [0.35, 0.45, 0.6, 0.8, 1.0];

// El tamaño de la lista más cercano a scale; en empate, el más chico. Lo que no es número, va al Normal (0.6).
export function nearest(scale) {
  if (!Number.isFinite(scale)) return 0.6;
  let best = SIZES[0];
  for (const s of SIZES) if (Math.abs(scale - s) < Math.abs(scale - best)) best = s;
  return best;
}

// ¿Son el mismo tamaño? (la escala guardada puede venir con decimales de más)
export function sameSize(a, b) {
  return Math.abs(a - b) < 0.02;
}

// ---------- las palabras, como las escribe el reconocedor: sin acentos ni mayúsculas (como phone-orders-core) ----------
const clean = (raw) => {
  let t = String(raw ?? '')
    .normalize('NFD')
    .replace(/([\u0000-ɏЀ-ӿḀ-ỿ])\p{M}+/gu, '$1')
    .replace(/[’`´]/g, "'")
    .replace(/[¿?¡!.,;:«»“”"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
  for (;;) {
    const next = t.replace(LEAD, '').replace(TAIL, '').trim();
    if (next === t) return t;
    t = next;
  }
};
const LEAD = /^(?:(?:capri|kapri|капри|カプリ|oye|hey|ey|ok|okay|ya|bueno|vamos|porfa|por favor|please|pls|s'il te plait|pour favor|bitte|por favour|пожалуйста|onegai)\s+)/u;
const TAIL = /\s+(?:por favor|porfa|por fa|please|pls|s'il te plait|pour favor|bitte|por favour|пожалуйста|onegai)$/u;

// una palabra suelta (latina, cirílica), o la japonesa tal cual (sin frontera: el kana no separa palabras)
const W = (src, cjk = '') => new RegExp(String.raw`(?<![\p{L}])(?:${src})(?![\p{L}])` + (cjk ? `|${cjk}` : ''), 'u');

// ---------- lo que es de otra orden: nunca es tamaño ----------
const VOLUME = W(String.raw`volum\p{L}*|sound\p{L}*|sonido|som|son|audio|altavoz\p{L}*|lautst\p{L}*|громкост\p{L}*|звук\p{L}*|am luong|silenci\p{L}*|mute\p{L}*|mudo|muet\p{L}*|stumm\p{L}*|muto`, '音量|消音');
const BRIGHT = W(String.raw`brill\p{L}*|bright\p{L}*|brilh\p{L}*|luminos\p{L}*|helligkeit|heller|яркост\p{L}*|ярче|светл\p{L}*|do sang|sang hon`, '明るさ|明るく|明るい|輝度');
const TEXTO = W(String.raw`text\p{L}*|letr\p{L}*|letter\p{L}*|fuente\p{L}*|fonts?|police\p{L}*|schrift\p{L}*|шрифт\p{L}*|tipograf\p{L}*|fonte\p{L}*|co chu|chu`, '文字|フォント|字');
const PANTALLA = W(String.raw`pantall\p{L}*|screen\p{L}*|ecran|bildschirm\p{L}*|schermo|tela|экран\p{L}*|man hinh|zoom\p{L}*|ventan\p{L}*|window\p{L}*|fenetre\p{L}*|fenster|finestra|janela|окн\p{L}*|cua so`, '画面|ウィンドウ|ズーム');
// «no te hagas más grande», «não», «pas», «nicht», «non», «не», «không», «ない»
const NEG = W(String.raw`no|non|ne|pas|nicht|nein|nao|не|khong`, 'ない|じゃ');

// ---------- ella misma: la orden empieza con el verbo de ser (hazte, ponte, fais-toi, werde, стань, hãy…) ----------
const SELF = new RegExp(String.raw`^(?:(?:ahora|ya|now|maintenant|agora|jetzt|adesso|сейчас|ngay|bay gio)\s+)?(?:hazte|ponte|vuelvete|agrandate|encogete|achicate|hacete|se(?=\s+(?:mas|muy|mucho|bastante|un|poco|lo|tan|bien|grande|chica|chico|pequen\p{L}*|enorme|mini|gigante)(?![\p{L}]))|make yourself|make you|get|be|become|grow|shrink|faca-se|fique|seja|fica|torne-se|cresce|encolhe|fais-toi|fais toi|mets-toi|mets toi|sois|deviens|agrandis-toi|agrandis toi|rapetisse-toi|rapetisse toi|werde|mach dich|sei|fatti|diventa|sii|ingrandisciti|rimpicciolisciti|стань|будь|сделай себя|сделаи себя|сделайся|сделаись|увеличься|уменьшься|hay(?= (?:to|lon|be|nho))|tro nen|lam minh|lam cho minh|nho lai)(?![\p{L}])`, 'u');
const SELF_JA = /大きく|小さく/u;

// ---------- la palabra «tamaño» (con ella, tiene que haber una dirección) ----------
const SIZE_W = W(String.raw`tamano\p{L}*|tamanho\p{L}*|sizes?|tailles?|gro(?:ß|ss|s)e(?![\p{L}])|dimensione|dimensioni|grandezza|размер\p{L}*|kich thuoc`, 'サイズ|大きさ');
// «el tamaño de la ventana»: el tamaño de otra cosa, no el suyo
const SIZE_OF = W(String.raw`(?:tamano\p{L}*|tamanho\p{L}*|sizes?|tailles?|gro(?:ß|ss|s)e|dimensione|grandezza|размер\p{L}*|kich thuoc)\s+(?:de|del|of|von|di|do|da|des|d'|no)`);
// «tamaño normal», «normal size», «tamanho original», «Standardgröße»…
const NORMAL_W = W(String.raw`normal\p{L}*|original\p{L}*|por defecto|predeterminad\p{L}*|estandar|standard|default|regular|par defaut|d'origine|padrao|predefin\p{L}*|по умолчанию|обычн\p{L}*|стандартн\p{L}*|mac dinh|binh thuong|通常|元|標準|普通|デフォルト`);
// «lo más pequeña posible», «mini», «smallest», «le plus petit possible»…
const EXT_MIN = new RegExp(String.raw`(?<![\p{L}])(?:mini|minuscul\p{L}*|smallest|tiniest|as small as possible|lo mas (?:pequen|chic|peque)\p{L}* posible|la mas (?:pequen|chic|peque)\p{L}* posible|le plus petit\p{L}*|la plus petite possible|so klein wie moglich|am kleinsten|piu piccol\p{L}* possibile|сам\p{L}* мал\p{L}*|be nhat|nho nhat)(?![\p{L}])|最小|一番小さく|いちばん小さく|最も小さく`, 'u');
// «enorme», «gigante», «lo más grande posible», «huge», «biggest»…
const EXT_MAX = new RegExp(String.raw`(?<![\p{L}])(?:huge|giant\p{L}*|gigant\p{L}*|enorm\p{L}*|riesig\p{L}*|biggest|as big as possible|lo mas grande posible|la mas grande posible|le plus grand\p{L}* possible|la plus grande possible|am grossten|so gross wie moglich|piu grande possibile|сам\p{L}* больш\p{L}*|огромн\p{L}*|громадн\p{L}*|lon nhat|to nhat|rat lon|khong lo)(?![\p{L}])|最大|一番大きく|いちばん大きく|最も大きく|巨大`, 'u');

// ---------- las direcciones ----------
const UP_W = W(String.raw`grandes?|grand|mayor\p{L}*|agrand\p{L}*|crec\p{L}*|cresc\p{L}*|aument\p{L}*|bigger|larger|grow(?!\s+up)|taller|big|bigg\p{L}*|increase\p{L}*|ingrand\p{L}*|maior\p{L}*|maggior\p{L}*|gro(?:ß|ss|s)er\p{L}*|groß(?![\p{L}])|wachs\p{L}*|больш\p{L}*|крупн\p{L}*|побольш\p{L}*|вырост\p{L}*|lon hon|to hon|lon len|to len`, '大きく|大きい|大きめ|でかく|でかい');
const DOWN_W = W(String.raw`chic\p{L}*|peque\p{L}*|petit\p{L}*|achic\p{L}*|encog\p{L}*|encolh\p{L}*|reduc\p{L}*|smaller|small(?!est)|tiny|shrink\p{L}*|less|menos|moins|meno|weniger|menor\p{L}*|piccol\p{L}*|rimpicciol\p{L}*|rapetiss\p{L}*|klein\p{L}*|schrumpf\p{L}*|verkleiner\p{L}*|мельч\p{L}*|меньш\p{L}*|поменьш\p{L}*|мал\p{L}*|мелк\p{L}*|уменьш\p{L}*|nho hon|be hon|nho lai|be lai|nho len|be len|nho xiu|be xiu|nho`, '小さく|小さい|小さめ|ちっちゃく|ちっちゃい');
// «menos grande» = más chica; «moins grande» = plus petite: el «menos» da la vuelta a la palabra que sigue
const LESS = /(?<![\p{L}])(?:menos|moins|meno|weniger)\s+(\p{L}+)/u;
// «un poco» es un paso; «mucho / bastante / muy / bien / a lot / very» son dos
const A_LOT = W(String.raw`mucho\p{L}*|bastante|muy|muito|bien|bem|a lot|lots|much|very|really|tres|beaucoup|sehr|viel\p{L}*|molto|очень|сильно|намного|rat|nhieu`, 'とても|すごく|かなり|たくさん');

/**
 * Lo que pide sobre su tamaño, o null. Una sola orden (una frase corta); las encadenadas las parte splitPhoneChain /
 * splitChain y cada parte pasa por aquí.
 */
export function askedSize(raw) {
  const t = clean(raw);
  if (!t || t.split(' ').length > 9) return null;
  if (NEG.test(t) || VOLUME.test(t) || BRIGHT.test(t) || TEXTO.test(t) || PANTALLA.test(t)) return null;
  const self = SELF.test(t) || SELF_JA.test(t);
  const size = SIZE_W.test(t);
  if (!self && !size) return null;
  if (!self && SIZE_OF.test(t)) return null;
  // los extremos y el normal, antes que la dirección («lo más pequeña posible» tiene «pequeña»)
  if (EXT_MIN.test(t)) return { level: 0.35 };
  if (EXT_MAX.test(t)) return { level: 1.0 };
  if (size && NORMAL_W.test(t)) return { level: 0.6 };
  let up = false, down = false, rest = t;
  const less = LESS.exec(t);
  if (less && (UP_W.test(less[1]) || DOWN_W.test(less[1]))) {
    if (UP_W.test(less[1])) down = true; else up = true;
    rest = t.replace(less[0], ' ');
  }
  up = up || UP_W.test(rest);
  down = down || DOWN_W.test(rest);
  if (up === down) return null; // las dos, o ninguna
  return { dir: up ? 'up' : 'down', steps: A_LOT.test(rest) ? 2 : 1 };
}

/** La escala nueva: un nivel tal cual, o los pasos desde el tamaño más cercano a current (sin salirse de la lista). */
export function nextScale(current, order) {
  if (order?.level != null) return order.level;
  const i = SIZES.indexOf(nearest(current));
  const steps = order?.steps || 1;
  const j = i + (order?.dir === 'up' ? steps : order?.dir === 'down' ? -steps : 0);
  return SIZES[Math.min(SIZES.length - 1, Math.max(0, j))];
}

/**
 * Lo que pasa al pedirlo: { ok:true, scale, dir? } (dir solo si fue un paso: 'up' o 'down') o { ok:true, limit }
 * cuando ya está en el tamaño máximo o mínimo y un paso más no lo cambia.
 */
export function sizeResult(current, order) {
  const from = nearest(current);
  const next = nextScale(current, order);
  if (order?.level == null && sameSize(next, from)) return { ok: true, limit: order?.dir === 'down' ? 'min' : 'max' };
  if (order?.level != null) return { ok: true, scale: next };
  return { ok: true, scale: next, dir: next > from ? 'up' : 'down' };
}

// ---------- lo que dice ----------
const L = {
  es: { up: 'Listo, ahora estoy más grande.', down: 'Listo, ahora estoy más chica.', normal: 'Listo, tamaño normal.', changed: 'Listo, ya cambié mi tamaño.', max: 'Ya no puedo crecer más.', min: 'Ya no puedo hacerme más chica.', cant: 'No pude cambiar mi tamaño.' },
  en: { up: 'Done, I’m bigger now.', down: 'Done, I’m smaller now.', normal: 'Done, normal size.', changed: 'Done, I changed my size.', max: 'I can’t get any bigger.', min: 'I can’t get any smaller.', cant: 'I couldn’t change my size.' },
  fr: { up: 'C’est fait, je suis plus grande.', down: 'C’est fait, je suis plus petite.', normal: 'C’est fait, taille normale.', changed: 'C’est fait, j’ai changé de taille.', max: 'Je ne peux pas grandir davantage.', min: 'Je ne peux pas rapetisser davantage.', cant: 'Je n’ai pas pu changer de taille.' },
  pt: { up: 'Pronto, agora estou maior.', down: 'Pronto, agora estou menor.', normal: 'Pronto, tamanho normal.', changed: 'Pronto, mudei meu tamanho.', max: 'Não consigo crescer mais.', min: 'Não consigo ficar menor.', cant: 'Não consegui mudar meu tamanho.' },
  de: { up: 'Erledigt, jetzt bin ich größer.', down: 'Erledigt, jetzt bin ich kleiner.', normal: 'Erledigt, normale Größe.', changed: 'Erledigt, ich habe meine Größe geändert.', max: 'Größer geht bei mir nicht.', min: 'Kleiner geht bei mir nicht.', cant: 'Ich konnte meine Größe nicht ändern.' },
  it: { up: 'Fatto, ora sono più grande.', down: 'Fatto, ora sono più piccola.', normal: 'Fatto, dimensione normale.', changed: 'Fatto, ho cambiato dimensione.', max: 'Più grande di così non posso diventare.', min: 'Più piccola di così non posso diventare.', cant: 'Non sono riuscita a cambiare dimensione.' },
  ru: { up: 'Готово, теперь я больше.', down: 'Готово, теперь я меньше.', normal: 'Готово, обычный размер.', changed: 'Готово, я сменила размер.', max: 'Больше я не могу стать.', min: 'Меньше я не могу стать.', cant: 'Не получилось сменить размер.' },
  vi: { up: 'Xong rồi, giờ mình to hơn.', down: 'Xong rồi, giờ mình nhỏ hơn.', normal: 'Xong rồi, kích thước bình thường.', changed: 'Xong rồi, mình đã đổi kích thước.', max: 'Mình không thể to hơn nữa.', min: 'Mình không thể nhỏ hơn nữa.', cant: 'Mình không đổi được kích thước.' },
  ja: { up: '大きくなったよ。', down: '小さくなったよ。', normal: '普通の大きさにしたよ。', changed: '大きさを変えたよ。', max: 'これ以上大きくなれないの。', min: 'これ以上小さくなれないの。', cant: '大きさを変えられなかった。' },
};

/** Su frase para lo que pasó con su tamaño: { line, face } (smug: hecho; aside: no se pudo o ya no puede más). */
export function sizeLine(lang, result) {
  const t = L[lang] || L.en;
  if (!result || result.ok === false) return { line: t.cant, face: 'aside' };
  if (result.limit) return { line: result.limit === 'max' ? t.max : t.min, face: 'aside' };
  if (result.dir === 'up') return { line: t.up, face: 'smug' };
  if (result.dir === 'down') return { line: t.down, face: 'smug' };
  if (sameSize(result.scale, 0.6)) return { line: t.normal, face: 'smug' };
  return { line: t.changed, face: 'smug' };
}
