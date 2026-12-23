// "Capri, gasté 120 en comida" (1.17.0): her little expense book, all in words. What you say is understood HERE, with patterns,
// never sent to an AI; the numbers stay on the device (expenses.js keeps them in localStorage, which no backup or account copy
// includes). No window, no bridge, so it runs in Node too (tools/tests/expenses-core.test.mjs).
//   parse(text, lang):   what was meant: { kind: 'add'|'ask'|'limit'|'nolimit'|'undo'|'reset'|'currency', ... } or null
//   emptyBook / addItem / totals / lines: the numbers and her words

const WORD = '(?<![\\p{L}])';
const END = '(?![\\p{L}])';

// ---- currencies
const REGION_CUR = {
  MX: 'MXN', US: 'USD', ES: 'EUR', AR: 'ARS', CO: 'COP', CL: 'CLP', PE: 'PEN', BR: 'BRL', PT: 'EUR', FR: 'EUR', DE: 'EUR', IT: 'EUR',
  GB: 'GBP', JP: 'JPY', RU: 'RUB', VN: 'VND', CA: 'CAD', UY: 'UYU', BO: 'BOB', EC: 'USD', PY: 'PYG', VE: 'VES', GT: 'GTQ', CR: 'CRC',
  PA: 'USD', DO: 'DOP', HN: 'HNL', NI: 'NIO', SV: 'USD', CU: 'CUP', AU: 'AUD', NZ: 'NZD', CH: 'CHF', AT: 'EUR', BE: 'EUR', NL: 'EUR',
  IE: 'EUR', PR: 'USD', KR: 'KRW', CN: 'CNY', IN: 'INR', UA: 'UAH', KZ: 'KZT', BY: 'BYN',
};
const LANG_CUR = { es: 'MXN', en: 'USD', fr: 'EUR', pt: 'BRL', ru: 'RUB', vi: 'VND', ja: 'JPY', de: 'EUR', it: 'EUR' };
const PESOS = new Set(['MXN', 'ARS', 'COP', 'CLP', 'UYU', 'DOP', 'CUP']);
const DOLLARS = new Set(['USD', 'CAD', 'AUD', 'NZD']);

/** The user's currency: the phone's region first ("es-MX" → MXN), else the app language's usual one. */
export function defaultCurrency(locale = '', lang = 'en') {
  const region = /[-_]([A-Za-z]{2})\b/.exec(String(locale || ''))?.[1]?.toUpperCase();
  return (region && REGION_CUR[region]) || LANG_CUR[lang] || 'USD';
}

// each entry: [regex over what she hears, code or a function of the book's own currency]
const CUR_WORDS = [
  [/€|(?<![\p{L}])euros?(?![\p{L}])|欧元|ユーロ|евро/iu, 'EUR'],
  [/£|(?<![\p{L}])(?:libras?|pounds?|livres? sterling|sterline)(?![\p{L}])|фунт/iu, 'GBP'],
  [/R\$|(?<![\p{L}])(?:reais|reales brasile[nñ]os|brl)(?![\p{L}])|реал/iu, 'BRL'],
  [/円|¥|(?<![\p{L}])(?:yenes?|yens?|jpy)(?![\p{L}])|иен/iu, 'JPY'],
  [/₽|(?<![\p{L}])(?:rublos?|rubles?|roubles?|rubli|rubel|rub)(?![\p{L}])|рубл|руб(?![\p{L}])/iu, 'RUB'],
  [/₫|(?<![\p{L}])(?:vnd|đồng|dong)(?![\p{L}])/iu, 'VND'],
  [/(?<![\p{L}])(?:d[oó]lar(?:es)?|dollars?|dólares|dolares|dólares?|dollaro|dollari|dólar)(?![\p{L}])|ドル|доллар|đô la|usd/iu, 'USD'],
  [/(?<![\p{L}])(?:pesos?|песо)(?![\p{L}])/iu, (own) => (PESOS.has(own) ? own : 'MXN')],
];
/** The currency named in the sentence ("120 euros"), else null (then it is the book's own). */
export function currencyIn(text, own = 'USD') {
  for (const [re, cur] of CUR_WORDS) if (re.test(text)) return typeof cur === 'function' ? cur(own) : cur;
  if (/\$/.test(text)) return DOLLARS.has(own) || PESOS.has(own) ? own : null; // a bare "$" is whatever is yours
  return null;
}

const ISO = /(?<![A-Za-z])(MXN|USD|EUR|GBP|BRL|JPY|RUB|VND|CAD|AUD|NZD|CHF|ARS|COP|CLP|PEN|UYU|BOB|PYG|VES|GTQ|CRC|DOP|HNL|NIO|CUP|KRW|CNY|INR|UAH|KZT|BYN)(?![A-Za-z])/g;
/** Every currency the text names (symbols, words and ISO codes), for a receipt that may show two ("USD 10 / MXN 180"). A bare "$" is yours. */
export function currenciesIn(text, own = 'USD') {
  const s = String(text || '');
  const out = new Set();
  for (const m of s.matchAll(ISO)) out.add(m[1]);
  for (const [re, cur] of CUR_WORDS) if (re.test(s)) out.add(typeof cur === 'function' ? cur(own) : cur);
  if (/\$/.test(s) && (DOLLARS.has(own) || PESOS.has(own))) out.add(own);
  return out;
}

// ---- the amount
const TIME_AFTER = /^\s*(?:horas?|hrs?|min(?:utos?)?|d[ií]as?|veces|a[ñn]os|semanas?|meses|segundos?|hours?|hrs?|minutes?|mins?|days?|times|years?|weeks?|months?|seconds?|heures?|jours?|ans|fois|semaines?|mois|dias?|vezes|anos|semanas|часа?|час[ов]*|мин(?:ут\p{L}*)?|д[её]н\p{L}*|раз\p{L}*|лет|года?|giờ|phút|ngày|lần|năm|時間|分|日間|年|回|Stunden?|Minuten|Tage[ns]?|Mal|Jahre?n?|ore|minuti|giorni|volte|anni|%|por ciento|percent|pour cent|por cento|процент)/iu;
const SPELLED = [
  [/(?<![\p{L}])(?:cien|ciento|a hundred|one hundred|cent)(?![\p{L}])/iu, 100], [/(?<![\p{L}])(?:doscientos|two hundred)(?![\p{L}])/iu, 200],
  [/(?<![\p{L}])(?:trescientos|three hundred)(?![\p{L}])/iu, 300], [/(?<![\p{L}])(?:quinientos|five hundred)(?![\p{L}])/iu, 500],
  [/(?<![\p{L}])(?:mil|a thousand|one thousand)(?![\p{L}])/iu, 1000],
];

/** "1,200.50" / "1.200,50" / "1 200" / "120,5" → a number, or null. */
export function toNumber(raw) {
  let s = String(raw || '').replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    const dec = Math.max(dot, comma) === dot ? '.' : ',';
    s = dec === '.' ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && parts[0] !== '0')) s = parts.join(''); // thousands
    else s = parts.join('.');
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
}

/** The first amount in the sentence that isn't a time or a percentage ("2 horas"), else null. */
export function amountIn(text) {
  const s = String(text || '').replace(/(\d)[\s\u00a0]+(?=\d{3}(?!\d))/g, '$1'); // "1 200"
  const re = /\d[\d.,]*\d|\d/g;
  let m;
  while ((m = re.exec(s))) {
    const after = s.slice(m.index + m[0].length);
    if (TIME_AFTER.test(after)) continue;
    const n = toNumber(m[0].replace(/[.,]+$/, ''));
    if (n) return n;
  }
  for (const [rx, n] of SPELLED) if (rx.test(s)) return n;
  return null;
}

// ---- categories (every language's words in one place: "en tacos" or "for lunch")
const words = (stems, exact = []) => new RegExp(`${WORD}(?:${stems.join('|')})${exact.length ? `|${WORD}(?:${exact.join('|')})${END}` : ''}`, 'iu');
export const CATS = ['food', 'transport', 'bills', 'fun', 'health', 'shopping', 'other'];
const CAT_RX = {
  food: words(['comida', 'comer', 'com[ií]', 'desayun', 'almuerz', 'cena', 'cenar', 'restaurante', 'tacos?', 'pizza', 'caf[eé]', 's[uú]per(?:mercado)?', 'despensa', 'antojo', 'food', 'lunch', 'dinner', 'breakfast', 'grocer', 'coffee', 'restaurant', 'snack', 'meal', 'nourriture', 'repas', 'd[eé]jeuner', 'd[iî]ner', 'courses', 'almo[cç]o', 'jantar', 'mercado', 'comid', 'еда', 'еду', 'обед', 'ужин', 'завтрак', 'продукт', 'кафе', 'đồ ăn', 'bữa', 'cà phê', 'ăn ', '食', 'ランチ', 'ごはん', 'ご飯', '夕食', '朝食', 'カフェ', 'Essen', 'Mittag', 'Abendessen', 'Frühst', 'Lebensmittel', 'Kaffee', 'cibo', 'pranzo', 'colazione', 'cenare'], ['ăn']),
  transport: words(['transporte', 'uber', 'didi', 'taxi', 'gasolina', 'combustible', 'cami[oó]n', 'autob[uú]s', 'metro', 'pasaje', 'boleto', 'estacionamiento', 'parking', 'transport', 'fuel', 'train', 'ticket', 'fare', 'essence', 'carburant', '[oô]nibus', 'passagem', 'combust[ií]vel', 'транспорт', 'бензин', 'такси', 'метро', 'xăng', 'xe ', '交通', '電車', 'バス', 'ガソリン', 'タクシー', 'Benzin', 'Fahrt', 'Bahn', 'Tankstelle', 'trasporto', 'benzina', 'treno', 'biglietto'], ['bus', 'gas', 'gasoline', 'xe']),
  bills: words(['recibo', 'factura', 'luz(?![\\p{L}])', 'agua', 'internet', 'tel[eé]fono', 'renta', 'alquiler', 'servicio', 'seguro', 'hipoteca', 'pagos? fijos?', 'suscripci', 'netflix', 'spotify', 'bill', 'rent(?![\\p{L}])', 'electric', 'water', 'subscription', 'facture', 'loyer', 'abonnement', 'conta', 'aluguel', 'assinatura', 'счёт', 'счет', 'аренд', 'подписк', 'hóa đơn', 'tiền nhà', 'điện', 'nước', '家賃', '光熱費', '請求', 'サブスク', 'Rechnung', 'Miete', 'Abo', 'bolletta', 'affitto', 'abbonamento'], []),
  fun: words(['cine', 'pel[ií]cula', 'videojuego', 'fiesta', 'antro', 'concierto', 'salida', 'movie', 'cinema', 'party', 'concert', 'beer', 'drinks', 'cerveza', 'chelas', 'soir[eé]e', 'sortie', 'festa', 'diversi[oó]n', 'entretenim', 'ocio', 'loisir', 'lazer', 'svago', 'giải trí', '娯楽', 'Freizeit', 'развлеч', 'кино', 'игр', 'вечеринк', 'концерт', 'phim', 'đi chơi', '映画', 'ゲーム', '飲み会', 'ライブ', 'Kino', 'Spiel', 'Party', 'Konzert', 'gioco', 'birra', 'fun'], ['bar', 'game', 'games', 'juego', 'jeu', 'jogo', 'club', 'бар', 'quán']),
  health: words(['medicin', 'doctor', 'm[eé]dico', 'farmacia', 'dentista', 'consulta', 'gimnasio', 'pharmacy', 'dentist', 'health', 'salud', 'pharmacie', 'm[eé]decin', 'farm[aá]cia', 'лекарств', 'аптек', 'врач', 'thuốc', 'bác sĩ', '薬', '病院', '歯医者', 'ジム', 'Arzt', 'Apotheke', 'Medikament', 'medico', 'gym'], ['gym']),
  shopping: words(['ropa', 'zapatos', 'tenis', 'compras', 'tienda', 'amazon', 'mercado libre', 'regalo', 'clothes', 'shoes', 'shopping', 'gift', 'v[eê]tements', 'chaussures', 'cadeau', 'roupa', 'sapato', 'presente', 'одежд', 'обув', 'подар', 'магазин', 'quần áo', 'giày', 'quà', '服', '靴', '買い物', 'プレゼント', 'Kleidung', 'Schuhe', 'Geschenk', 'vestiti', 'scarpe', 'store'], []),
};
/** One of CATS for what was said ("en tacos" → food), 'other' when nothing fits. */
export function categoryOf(text) {
  const s = String(text || '');
  for (const c of CATS) if (c !== 'other' && CAT_RX[c].test(s)) return c;
  return 'other';
}
/** Every one of CATS the words fit (for a receipt: a shop and its items may fit several; the caller asks when they disagree). */
export function categoriesIn(text) {
  const s = String(text || '');
  return CATS.filter((c) => c !== 'other' && CAT_RX[c].test(s));
}
const CAT_NAME = {
  es: { food: 'comida', transport: 'transporte', bills: 'recibos', fun: 'diversión', health: 'salud', shopping: 'compras', other: 'otros' },
  en: { food: 'food', transport: 'transport', bills: 'bills', fun: 'fun', health: 'health', shopping: 'shopping', other: 'other' },
  fr: { food: 'nourriture', transport: 'transport', bills: 'factures', fun: 'loisirs', health: 'santé', shopping: 'shopping', other: 'divers' },
  pt: { food: 'comida', transport: 'transporte', bills: 'contas', fun: 'lazer', health: 'saúde', shopping: 'compras', other: 'outros' },
  ru: { food: 'еда', transport: 'транспорт', bills: 'счета', fun: 'развлечения', health: 'здоровье', shopping: 'покупки', other: 'прочее' },
  vi: { food: 'ăn uống', transport: 'đi lại', bills: 'hóa đơn', fun: 'giải trí', health: 'sức khỏe', shopping: 'mua sắm', other: 'khác' },
  ja: { food: '食費', transport: '交通費', bills: '支払い', fun: '娯楽', health: '健康', shopping: '買い物', other: 'その他' },
  de: { food: 'Essen', transport: 'Transport', bills: 'Rechnungen', fun: 'Freizeit', health: 'Gesundheit', shopping: 'Einkäufe', other: 'Sonstiges' },
  it: { food: 'cibo', transport: 'trasporti', bills: 'bollette', fun: 'svago', health: 'salute', shopping: 'acquisti', other: 'altro' },
};
export const catName = (lang, c) => (CAT_NAME[lang] || CAT_NAME.en)[c] || c;

// ---- what you say
const ADD_VERB = new RegExp([
  // es
  `${WORD}(?:gast[eé]|pagu[eé]|compr[eé]|me cost[oó]|me sali[oó]|me cobraron|invert[ií])${END}`,
  `${WORD}(?:apunta|anota|registra|agrega|a[ñn]ade|guarda|a[ñn]ade)(?:me)? (?:un |el |otro )?(?:gasto|pago)`,
  // en
  `${WORD}i (?:just |also )?(?:spent|paid|bought)${END}`, `${WORD}(?:log|add|note|record|write down|track|save) (?:an? |another )?(?:expense|spending|payment)`,
  // fr
  `${WORD}j'ai (?:d[eé]pens[eé]|pay[eé]|achet[eé])`, `${WORD}(?:note|ajoute|enregistre|inscris) (?:une |la )?d[eé]pense`,
  // pt
  `${WORD}(?:gastei|paguei|comprei)${END}`, `${WORD}(?:anota|registra|adiciona|guarda) (?:um |o )?(?:gasto|pagamento)`,
  // ru
  `${WORD}(?:потратил|заплатил|купил)`, `${WORD}(?:запиши|добавь|отметь) (?:расход|трату)`,
  // vi
  `${WORD}(?:đã |vừa )?(?:tiêu|chi|trả)${END}`, `${WORD}(?:ghi|thêm) (?:một )?khoản chi`,
  // ja
  '使った', '使いました', '払った', '払いました', '支払った', '出費を(?:記録|メモ)', '支出を(?:記録|メモ)',
  // de
  `${WORD}ich habe .{0,40}?(?:ausgegeben|bezahlt|gekauft)`, `${WORD}(?:trag|notier)e? (?:eine )?ausgabe`, `${WORD}habe .{0,30}?(?:ausgegeben|bezahlt)`,
  // it
  `${WORD}(?:ho (?:speso|pagato|comprato))`, `${WORD}(?:segna|registra|aggiungi|annota) (?:una )?spesa`,
].join('|'), 'iu');

const BUY_ONLY = /(?:compr[eé]|bought|achet[eé]|comprei|купил|comprato|gekauft)/iu;
const SPEND = /(?:gast[eé]|pagu[eé]|spent|paid|d[eé]pens|gastei|paguei|потратил|заплатил|tiêu|chi|trả|使った|払|ausgegeben|bezahlt|speso|pagato|apunta|anota|registra|log|record|note)/iu;
// the question: "¿cuánto llevo este mes?" (checked before the add, as "cuánto gasté" holds a spending verb too)
const ASK = new RegExp([
  `${WORD}cu[aá]nto (?:llevo|he gastado|gast[eé]|gasto|va|llevamos|he llevado|me queda|me falta)`, `${WORD}mis gastos`, `${WORD}en qu[eé] (?:he |ya )?(?:gast[eé]|gastado)`,
  `${WORD}(?:resumen|total|lista) de (?:mis )?gastos`, `${WORD}c[oó]mo (?:voy|ando|estoy) (?:de|con|en) (?:mis )?(?:gastos|dinero|presupuesto|l[ií]mite)`,
  `${WORD}how much (?:have i|did i|do i|am i|i've|i have|money)(?: (?:been )?)?(?: (?:spent|spend|spending|left))`, `${WORD}how much (?:is )?(?:left|do i have left)`, `${WORD}what (?:did|have) i spen[dt]`,
  `${WORD}my (?:expenses|spending|budget)`, `${WORD}how (?:am i|are my) (?:doing )?(?:with|on) (?:my )?(?:budget|spending|expenses)`, `${WORD}am i (?:over|within|under) (?:my )?(?:budget|limit)`,
  `${WORD}combien (?:ai-je|j'ai|me reste)`, `${WORD}(?:mes|mon bilan de) d[eé]penses`, `${WORD}quanto (?:eu )?(?:j[aá] )?(?:gastei|me resta|estou gastando|sobrou)`, `${WORD}meus gastos`,
  `${WORD}сколько (?:я )?(?:потратил|трачу|осталось|мне осталось)`, `${WORD}(?:мои|мои) (?:расходы|траты)`, `${WORD}мои траты`,
  `(?:tôi|mình|em|anh) (?:đã )?(?:tiêu|chi) (?:bao nhiêu)`, `chi tiêu của (?:tôi|mình)`, `${WORD}(?:còn lại|đã tiêu) bao nhiêu`,
  'いくら使った', '(?:今月|今週|今日)の(?:支出|出費)', '出費(?:は|を)?(?:教えて|見せて)', '支出(?:は|を)?(?:教えて|見せて)',
  `${WORD}wie viel (?:habe ich|hab ich|geld habe ich)(?: .{0,12})?(?:ausgegeben|übrig)`, `${WORD}meine ausgaben`,
  `${WORD}quanto (?:ho speso|mi resta|ho ancora)`, `${WORD}le mie spese`,
].join('|'), 'iu');

const LIMIT_WORD = new RegExp(`${WORD}(?:l[ií]mite|presupuesto|limit|budget|limite|or[cç]amento|лимит|бюджет)|hạn mức|ngân sách|予算|上限`, 'iu');
const LIMIT_SET = new RegExp([
  `${WORD}(?:pon|ponme|fija|establece|cambia|define|configura|guarda)(?:me)? (?:mi |el |un )?(?:l[ií]mite|presupuesto)`, `${WORD}mi (?:l[ií]mite|presupuesto) (?:de gastos |mensual |de gasto )?(?:es|ser[aá]|son)`,
  `${WORD}(?:set|make|change|put|save) (?:my |a |the )?(?:monthly |spending )*(?:limit|budget)`, `${WORD}my (?:monthly |spending )*(?:limit|budget) (?:is|will be)`,
  `${WORD}(?:fixe|mets|d[eé]finis|change)(?:-moi)? (?:mon|ma|le|la) (?:budget|limite)`, `${WORD}(?:mon budget|ma limite) (?:est|mensuel)`,
  `${WORD}(?:defina|coloque|ponha|muda)(?: o| meu)? (?:meu )?(?:limite|or[cç]amento)`, `${WORD}meu (?:limite|or[cç]amento) (?:é|e)`,
  `${WORD}(?:поставь|установи|задай) (?:мой )?(?:лимит|бюджет)`, `${WORD}мой (?:месячный )?(?:лимит|бюджет)`,
  `(?:đặt|cài|thiết lập) (?:hạn mức|ngân sách)`, `(?:hạn mức|ngân sách) (?:của (?:tôi|mình) )?(?:là|bằng)`,
  '(?:予算|上限)を', '(?:予算|上限)は',
  `${WORD}(?:setze|stelle) (?:mein |ein )?(?:limit|budget)`, `${WORD}mein (?:monatliches )?(?:limit|budget) (?:ist|beträgt)`,
  `${WORD}(?:imposta|metti|fissa)(?: il)? (?:mio )?(?:limite|budget)`, `${WORD}il mio (?:limite|budget) (?:è|e)`,
].join('|'), 'iu');
const LIMIT_OFF = /(?:^|[^\p{L}])(?:quita|quitar|elimina|eliminar|borra|borrar|sin|desactiva|apaga|remove|delete|clear|turn off|no more|supprime|retire|enl[eè]ve|remova|tira|apague|убери|удали|отключи|bỏ|xóa|tắt|解除|消して|削除|やめて|entferne|lösche|deaktiviere|rimuovi|elimina|togli|disattiva)(?![\p{L}])/iu;
const UNDO_VERB = /(?:^|[^\p{L}])(?:borra|borrar|elimina|eliminar|quita|quitar|cancela|cancelar|deshaz|undo|delete|remove|cancel|supprime|annule|retire|apaga|apague|remova|cancele|desfaz|удали|убери|отмени|xóa|bỏ|hủy|消して|削除|取り消し|löschen?|entferne|lösche|storniere|elimina|cancella|annulla|togli)(?![\p{L}])|消|削除|取り消/iu;
const LAST = /(?:[uú]ltim[oa]|previous|last|derni[eè]re?|[uú]ltimo|последн|предыдущ|cuối|gần nhất|vừa rồi|最後|直前|さっき|letzte[nrs]?|ultim[oa]|appena)/iu;
const FIX_VERB = /(?:^|[^\p{L}])(?:corrige|corregir|cambia|cambiar|modifica|modificar|arregla|ajusta|change|fix|correct|edit|update|corrige|modifie|corrigez|modifiez|changez|corrija|altere|ändere|aendere|korrigiere|korrigier|cambia|correggi|modifica|исправь|измени|поменяй|sửa|đổi|chỉnh|直して|変えて|修正)(?![\p{L}])/iu;
const FIX_WERE = /(?:^|[^\p{L}])(?:fueron|fue|was|were|c['’]?[ée]tait|[ée]tait|foram|foi|war|waren|era|erano|было|были|là)(?![\p{L}])/iu;
const SPEND_NOUN = /(?:gasto|pago|expense|spend|payment|d[eé]pense|gasto|pagamento|расход|трат|khoản chi|chi tiêu|支出|出費|ausgabe|spesa|pagamento)/iu;
const RESET = new RegExp([
  `${WORD}(?:borra|elimina|reinicia|vac[ií]a|empieza de cero|limpia)(?:me)? (?:todos |todo )?(?:mis |el |los |la |mi )?(?:gastos|historial de gastos|libreta de gastos|cuenta de gastos)`,
  `${WORD}(?:delete|erase|clear|reset|wipe) (?:all )?(?:of )?(?:my )?(?:expenses|spending|expense (?:book|log|history))`, `${WORD}(?:efface|supprime|r[eé]initialise) (?:toutes )?(?:mes )?d[eé]penses`,
  `${WORD}(?:apaga|apague|limpa|zera|apagar) (?:todos )?(?:os )?(?:meus )?gastos`, `${WORD}(?:удали|сотри|очисти) (?:все )?(?:мои )?(?:расходы|траты)`,
  `(?:xóa|reset) (?:hết|tất cả) (?:khoản chi|chi tiêu)`, '(?:すべての|全部の)?(?:支出|出費)を(?:全部)?(?:消して|削除|リセット)', `${WORD}(?:lösche|l[oö]sche|setze) (?:alle )?(?:meine )?ausgaben`,
  `${WORD}(?:elimina|cancella|azzera) (?:tutte )?(?:le mie )?spese`,
].join('|'), 'iu');
const CUR_SET = new RegExp([
  `${WORD}(?:mi moneda (?:es|son)|uso|uso la moneda|cambia mi moneda a|mis gastos son en)`, `${WORD}(?:my currency is|use|change my currency to|set my currency to)`,
  `${WORD}(?:ma monnaie est|mes d[eé]penses sont en)`, `${WORD}(?:minha moeda [eé]|meus gastos s[aã]o em)`, `${WORD}(?:моя валюта|валюта —)`, `(?:tiền tệ của (?:tôi|mình) là)`, '通貨は',
  `${WORD}(?:meine w[aä]hrung ist|meine ausgaben sind in)`, `${WORD}(?:la mia valuta [eè]|le mie spese sono in)`,
].join('|'), 'iu');
const CUR_ONLY = /(?:^|[^\p{L}])(?:moneda|currency|monnaie|moeda|валюта|tiền tệ|通貨|währung|valuta)(?![\p{L}])/iu;

const PERIODS = [
  ['today', /(?<![\p{L}])(?:hoy|today|aujourd'hui|hoje|сегодня|hôm nay|heute|oggi)(?![\p{L}])|今日|本日/iu],
  ['week', /(?<![\p{L}])(?:semana|week|semaine|неделю|неделе|недел\p{L}*|tuần|woche|settimana)(?![\p{L}])|今週|(?<![\p{L}])tuần/iu],
  ['month', /(?<![\p{L}])(?:mes|month|mois|m[eê]s|месяц|tháng|monat|mese)(?![\p{L}])|今月/iu],
];
const periodOf = (s) => PERIODS.find(([, re]) => re.test(s))?.[0] || 'month';

// a recurrence marker («cada mes», «monthly», «chaque mois», «毎月»…): a payment that repeats is a fixed payment (bills-core.js), not an expense
export const RECUR_MARK = new RegExp([
  `${WORD}(?:cada (?:mes|a[ñn]o|semana)|todos los meses|mensual(?:mente)?|anual(?:mente)?|semanal(?:mente)?|quincenal)${END}`,
  `${WORD}(?:every (?:month|year|week)|monthly|yearly|annually|weekly|each (?:month|year|week))${END}`,
  `${WORD}(?:chaque (?:mois|ann[ée]e|semaine)|tous les (?:mois|ans)|mensuel(?:le)?|annuel(?:le)?|hebdomadaire)${END}`,
  `${WORD}(?:todo (?:m[eê]s|ano|semana)|todos os meses|cada (?:m[eê]s|ano|semana)|mensal(?:mente)?|anual(?:mente)?|semanal(?:mente)?)${END}`,
  `${WORD}(?:ежемесячно|ежегодно|еженедельно|каждый (?:месяц|год)|каждую неделю|раз в месяц)`,
  '(?:hàng tháng|mỗi tháng|hằng tháng|hàng năm|mỗi năm|hằng năm|hàng tuần|mỗi tuần)',
  '毎月|毎年|毎週',
  `${WORD}(?:jeden (?:Monat|Jahr|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)|jede Woche|jedes Jahr|monatlich|j[äa]hrlich|w[öo]chentlich)${END}`,
  `${WORD}(?:ogni (?:mese|anno|settimana)|mensile|mensilmente|annuale|annualmente|settimanale)${END}`,
].join('|'), 'iu');

// «pago fijo», «fixed payment»: a fixed payment is bills' too, even said as «apunta un pago fijo» (bills-core.js)
const FIXED_MARK = /(?<![\p{L}])(?:pagos? fijos?|pagos? recurrentes?|fixed (?:payments?|bills?)|paiements? fixes?|pagamentos? fixos?|pagamenti fissi|feste Zahlung|Fixkosten|фиксированн\p{L}* платеж\p{L}*|cố định|固定支払い|固定の支払い)(?![\p{L}])/iu;

// a past spending verb («gasté 500 en pagos fijos») is an expense even with the words of a fixed payment
const PAST_SPEND = /(?:gast[eé]|pagu[eé]|spent|paid|gastei|paguei|потратил|заплатил|tiêu|đã trả|使った|払った|ausgegeben|bezahlt|speso|pagato|dépens[eé]|j'ai payé)/iu;

// «mis presupuestos», «my budgets»: the list of category budgets (a sentence with an amount is a budget to set)
const BUDGETS_ASK = new RegExp([
  `${WORD}(?:mis|los) presupuestos${END}`, `${WORD}presupuestos${END}`, `${WORD}(?:my|the) budgets${END}`, `${WORD}budgets${END}`,
  `${WORD}(?:mes|les) (?:budgets|plafonds|enveloppes)${END}`, `${WORD}meus (?:or[cç]amentos|presupuestos)${END}`, `${WORD}or[cç]amentos${END}`,
  `${WORD}бюджет(?:ы|ов)${END}`, `${WORD}мои бюджет\\p{L}*`, '(?:các|những) ngân sách|ngân sách (?:của (?:tôi|mình)|theo)', '予算(?:一覧|の一覧)|カテゴリ別の予算|各カテゴリの予算',
  `${WORD}(?:meine|die) Budgets${END}`, `${WORD}Budgets${END}`, `${WORD}i miei budget${END}`, `${WORD}budget (?:per categoria|mensili)${END}`,
].join('|'), 'iu');

/**
 * What a sentence means for the expense book, or null (then it is anything else).
 *   { kind: 'add', amount, currency, cat }
 *   { kind: 'ask', period, cat }  { kind: 'limit', amount }  { kind: 'nolimit' }
 *   { kind: 'undo' }  { kind: 'reset' }  { kind: 'currency', currency }
 *   { kind: 'budget', cat, amount }  { kind: 'nobudget', cat }  { kind: 'budgets' }
 */

// (1.17 audit) «no pagué la luz» / «no gasté 200» say the opposite: nothing is marked paid or spent (9 languages)
const NEGATED_DONE = /(?:^|[\s,;])(?:no|nunca|todav[ií]a no|aun no|aún no|not|never|haven'?t|hasn'?t|didn'?t|did not|don'?t|do not|pas|jamais|n[aã]o|nunca|nicht|nie|kein|non|mai|не|ещё не|еще не|ch[uư]a|kh[oô]ng|なかった|ません|してない|ていない)\s+(?:he |has |ha |hemos |have |had |ho |abbiamo |haben |habe |hab |j'ai |je n'ai |ai |tenho |tem |te[nm]os |я |)?(?:pag|gast|compr|pay|paid|spen|buy|bought|pagu|pai|acab|d[eé]pens|achet|bezahl|ausgeg|gekauft|spes|pagat|comprat|speso|оплат|потрат|купил|thanh to[aá]n|tr[aả]|ti[eê]u|mua|支払|払|使|買)/iu;
const NEG_FR = /\bn['’]ai pas (?:pay|d[eé]pens|achet)/iu;
export function parse(text, own = 'USD') {
  const _s = String(text || '');
  if ((NEGATED_DONE.test(_s) || NEG_FR.test(_s) || /(?:払|支払|使|買)(?:って|わ|い)?(?:な[いか]|ません)/u.test(_s)) && !/[?¿？]|^\s*(?:qu[eé]|cu[aá]l|cu[aá]nto|what|which|how|quel|quoi|combien|que|qual|quanto|was|welche|wie|cosa|quale|quanti|что|какие|сколько|g[iì]|bao|何|どれ)/iu.test(_s)) return null;
  return parseInner(text, own);
}
function parseInner(text, own = 'USD') {
  const s = String(text || '').trim();
  if (!s || s.length > 160 || s.split(/\s+/).length > 20) return null;
  if (RESET.test(s)) return { kind: 'reset' };
  if (UNDO_VERB.test(s) && LAST.test(s) && SPEND_NOUN.test(s)) return { kind: 'undo' };
  // (1.17 audit) «corrige el último gasto a 300» / «el último gasto fueron 300»: the amount of the last one changes
  if (LAST.test(s) && SPEND_NOUN.test(s) && (FIX_VERB.test(s) || FIX_WERE.test(s)) && !UNDO_VERB.test(s)) {
    const amount = amountIn(s);
    if (amount) return { kind: 'fix', amount };
  }
  if (BUDGETS_ASK.test(s) && !amountIn(s)) return { kind: 'budgets' };
  if (LIMIT_WORD.test(s)) {
    const amount = amountIn(s);
    // a category named with the word ("presupuesto de comida 3000") is that category's budget; without one it is the global limit
    const cat = categoryOf(s);
    if (LIMIT_OFF.test(s) && !amount) return cat !== 'other' ? { kind: 'nobudget', cat } : { kind: 'nolimit' };
    if (amount && cat !== 'other' && !ASK.test(s)) return { kind: 'budget', cat, amount };
    if (amount && (LIMIT_SET.test(s) || /(?:^|[^\p{L}])(?:es|is|は|là|é|ist|è|est)(?![\p{L}])/iu.test(s))) {
      return { kind: 'limit', amount, currency: currencyIn(s, own) };
    }
    if (!amount && ASK.test(s)) return { kind: 'ask', period: periodOf(s), cat: null };
    if (!amount) return null;
  }
  if (CUR_SET.test(s) || (CUR_ONLY.test(s) && /(?:es|is|est|é|—|là|は|ist|è)/iu.test(s))) {
    const c = currencyIn(s, own);
    if (c) return { kind: 'currency', currency: c };
  }
  if (ASK.test(s)) {
    const c = categoryOf(s);
    return { kind: 'ask', period: periodOf(s), cat: c === 'other' ? null : c };
  }
  if (RECUR_MARK.test(s) || (FIXED_MARK.test(s) && !PAST_SPEND.test(s))) return null; // a repeating or fixed payment is bills' (bills-core.js)
  if (ADD_VERB.test(s)) {
    const amount = amountIn(s);
    if (!amount) return null;
    const named = currencyIn(s, own);
    // "compré 2 boletos" is a count, not money: a purchase only counts with a currency in it
    if (BUY_ONLY.test(s) && !SPEND.test(s) && !named) return null;
    return { kind: 'add', amount, currency: named || own, cat: categoryOf(s) };
  }
  return null;
}

// ---- the book: { v, currency, limit, items: [{ id, t, a, c, k }] }, the numbers
export const emptyBook = () => ({ v: 1, currency: null, limit: null, items: [], budgets: {} });
const MAX_ITEMS = 4000;

/** { cat: amount } in the book's own currency: positive numbers under a category (old books have none: {}). */
function cleanBudgets(raw) {
  const out = {};
  if (raw && typeof raw === 'object') for (const c of CATS) if (Number.isFinite(raw[c]) && raw[c] > 0) out[c] = raw[c];
  return out;
}

export function readBook(raw) {
  try {
    const b = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!b || b.v !== 1 || !Array.isArray(b.items)) return emptyBook();
    return {
      v: 1,
      currency: typeof b.currency === 'string' ? b.currency : null,
      limit: Number.isFinite(b.limit) && b.limit > 0 ? b.limit : null,
      items: b.items.filter((i) => i && Number.isFinite(i.a) && Number.isFinite(i.t) && typeof i.c === 'string').slice(-MAX_ITEMS),
      budgets: cleanBudgets(b.budgets),
    };
  } catch { return emptyBook(); }
}

export function addItem(book, { amount, currency, cat, shop }, now = Date.now()) {
  const n = typeof shop === 'string' ? shop.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  const items = [...book.items, { id: `${now.toString(36)}${book.items.length}`, t: now, a: amount, c: currency, k: CATS.includes(cat) ? cat : 'other', ...(n ? { n } : {}) }];
  return { ...book, items: items.slice(-MAX_ITEMS) };
}

/** Start of the period in the user's own calendar (weeks start on Monday). */
export function since(period, now = Date.now()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else if (period === 'month') d.setDate(1);
  return d.getTime();
}

/** { total, byCat: [[cat, amount]…big first], others: {EUR: 12} } in the book's currency; other currencies are kept apart, never converted. */
export function totals(book, own, period = 'month', cat = null, now = Date.now()) {
  const from = since(period, now);
  const byCat = new Map();
  const others = {};
  let total = 0;
  for (const i of book.items) {
    if (i.t < from || i.t > now + 3600_000 || (cat && i.k !== cat)) continue;
    if (i.c === own) { total += i.a; byCat.set(i.k, (byCat.get(i.k) || 0) + i.a); } else others[i.c] = (others[i.c] || 0) + i.a;
  }
  return { total: Math.round(total * 100) / 100, byCat: [...byCat].sort((a, b) => b[1] - a[1]), others };
}

export function money(amount, currency, locale = 'en') {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
  } catch { return `${amount} ${currency}`; }
}

// ---- her words
const S = {
  es: {
    added: 'Anotado: {money} en {cat}.', month: 'Este mes llevas {money}.', week: 'Esta semana llevas {money}.', today: 'Hoy llevas {money}.',
    inCat: ' en {cat}', top: 'Lo que más: {list}.', none: 'Todavía no tengo gastos {when}. Dime «gasté 120 en comida» y lo apunto.', whenToday: 'de hoy', whenWeek: 'de esta semana', whenMonth: 'de este mes',
    left: 'Te quedan {money} de tu límite de {limit}.', over: 'Te pasaste {money} de tu límite de {limit}.', nearWarn: 'Ojo: ya vas en el {pct}% de tu límite de {limit}.', overWarn: 'Ojo: ya te pasaste de tu límite de {limit}.',
    limitSet: 'Listo, tu límite de gastos al mes es {money}. Te aviso cuando te acerques.', limitOff: 'Quité tu límite de gastos.', limitNone: 'No tenías un límite puesto.',
    fixed: 'Listo, corregí el último gasto: ahora son {money} en {cat}.', undo: 'Listo, borré el último gasto: {money} en {cat}.', undoNone: 'No tengo gastos que borrar.',
    resetAsk: '¿Borro todos tus gastos? Di «sí» para confirmar.', resetDone: 'Listo, borré todos tus gastos.', resetNo: 'Va, no borro nada.',
    currency: 'Listo, apunto tus gastos en {cur}.', others: 'Aparte: {list}.',
    budgetSet: 'Listo, tu presupuesto de {cat} es {money} al mes.', budgetOff: 'Quité el presupuesto de {cat}.', budgetNone: 'No tenías presupuesto de {cat}.',
    budgetNear: 'Ojo: ya vas en el {pct}% de tu presupuesto de {cat}.', budgetOver: 'Ojo: ya te pasaste de tu presupuesto de {cat} ({limit}).', budgetHead: 'Así vas con tus presupuestos: {list}.',
    budgetEmpty: 'Todavía no tienes presupuestos. Di «pon presupuesto de comida 3000» y lo llevo.', budgetItem: '{cat} {used} de {budget} ({pct}%){flag}', flagNear: ', ojo', flagOver: ', te pasaste',
  },
  en: {
    added: 'Logged: {money} on {cat}.', month: 'This month you’re at {money}.', week: 'This week you’re at {money}.', today: 'Today you’re at {money}.',
    inCat: ' on {cat}', top: 'Mostly: {list}.', none: 'I have no expenses {when} yet. Tell me “I spent 120 on food” and I’ll note it.', whenToday: 'for today', whenWeek: 'for this week', whenMonth: 'for this month',
    left: 'You have {money} left of your {limit} limit.', over: 'You’re {money} over your {limit} limit.', nearWarn: 'Heads up: you’re at {pct}% of your {limit} limit.', overWarn: 'Heads up: you’re over your {limit} limit.',
    limitSet: 'Done, your monthly spending limit is {money}. I’ll warn you when you get close.', limitOff: 'I removed your spending limit.', limitNone: 'You didn’t have a limit set.',
    fixed: 'Done, I fixed the last expense: now {money} on {cat}.', undo: 'Done, I deleted the last expense: {money} on {cat}.', undoNone: 'I have no expenses to delete.',
    resetAsk: 'Delete all your expenses? Say “yes” to confirm.', resetDone: 'Done, I deleted all your expenses.', resetNo: 'Okay, I’m not deleting anything.',
    currency: 'Done, I’ll log your expenses in {cur}.', others: 'Besides: {list}.',
    budgetSet: 'Done, your {cat} budget is {money} a month.', budgetOff: 'I removed your {cat} budget.', budgetNone: 'You didn’t have a {cat} budget.',
    budgetNear: 'Heads up: you’re at {pct}% of your {cat} budget.', budgetOver: 'Heads up: you’re over your {cat} budget ({limit}).', budgetHead: 'Here’s how your budgets are going: {list}.',
    budgetEmpty: 'You don’t have any budgets yet. Say “set a food budget of 3000” and I’ll keep track.', budgetItem: '{cat} {used} of {budget} ({pct}%){flag}', flagNear: ', heads up', flagOver: ', over',
  },
  fr: {
    added: 'Noté : {money} pour {cat}.', month: 'Ce mois-ci tu en es à {money}.', week: 'Cette semaine tu en es à {money}.', today: 'Aujourd’hui tu en es à {money}.',
    inCat: ' pour {cat}', top: 'Surtout : {list}.', none: 'Je n’ai pas encore de dépenses {when}. Dis-moi « j’ai dépensé 120 en nourriture » et je note.', whenToday: 'pour aujourd’hui', whenWeek: 'pour cette semaine', whenMonth: 'pour ce mois',
    left: 'Il te reste {money} sur ta limite de {limit}.', over: 'Tu dépasses ta limite de {limit} de {money}.', nearWarn: 'Attention : tu es à {pct} % de ta limite de {limit}.', overWarn: 'Attention : tu as dépassé ta limite de {limit}.',
    limitSet: 'C’est fait, ta limite mensuelle est de {money}. Je te préviens quand tu t’en approches.', limitOff: 'J’ai retiré ta limite de dépenses.', limitNone: 'Tu n’avais pas de limite.',
    fixed: 'C’est fait, j’ai corrigé la dernière dépense : {money} pour {cat}.', undo: 'C’est fait, j’ai supprimé la dernière dépense : {money} pour {cat}.', undoNone: 'Je n’ai aucune dépense à supprimer.',
    resetAsk: 'J’efface toutes tes dépenses ? Dis « oui » pour confirmer.', resetDone: 'C’est fait, j’ai tout effacé.', resetNo: 'D’accord, je n’efface rien.',
    currency: 'C’est fait, je note tes dépenses en {cur}.', others: 'En plus : {list}.',
    budgetSet: 'C’est fait, ton budget {cat} est de {money} par mois.', budgetOff: 'J’ai retiré ton budget {cat}.', budgetNone: 'Tu n’avais pas de budget {cat}.',
    budgetNear: 'Attention : tu es à {pct} % de ton budget {cat}.', budgetOver: 'Attention : tu as dépassé ton budget {cat} ({limit}).', budgetHead: 'Voici où en sont tes budgets : {list}.',
    budgetEmpty: 'Tu n’as pas encore de budget. Dis « budget nourriture 3000 » et je m’en occupe.', budgetItem: '{cat} {used} sur {budget} ({pct} %){flag}', flagNear: ', attention', flagOver: ', dépassé',
  },
  pt: {
    added: 'Anotado: {money} em {cat}.', month: 'Este mês você está em {money}.', week: 'Esta semana você está em {money}.', today: 'Hoje você está em {money}.',
    inCat: ' em {cat}', top: 'Mais: {list}.', none: 'Ainda não tenho gastos {when}. Diga «gastei 120 em comida» e eu anoto.', whenToday: 'de hoje', whenWeek: 'desta semana', whenMonth: 'deste mês',
    left: 'Faltam {money} do seu limite de {limit}.', over: 'Você passou {money} do seu limite de {limit}.', nearWarn: 'Atenção: você já está em {pct}% do seu limite de {limit}.', overWarn: 'Atenção: você passou do seu limite de {limit}.',
    limitSet: 'Pronto, seu limite mensal de gastos é {money}. Aviso quando chegar perto.', limitOff: 'Tirei seu limite de gastos.', limitNone: 'Você não tinha limite.',
    fixed: 'Pronto, corrigi o último gasto: agora {money} em {cat}.', undo: 'Pronto, apaguei o último gasto: {money} em {cat}.', undoNone: 'Não tenho gastos para apagar.',
    resetAsk: 'Apago todos os seus gastos? Diga «sim» para confirmar.', resetDone: 'Pronto, apaguei todos os seus gastos.', resetNo: 'Certo, não apago nada.',
    currency: 'Pronto, anoto seus gastos em {cur}.', others: 'À parte: {list}.',
    budgetSet: 'Pronto, seu orçamento de {cat} é {money} por mês.', budgetOff: 'Tirei seu orçamento de {cat}.', budgetNone: 'Você não tinha orçamento de {cat}.',
    budgetNear: 'Atenção: você já está em {pct}% do seu orçamento de {cat}.', budgetOver: 'Atenção: você passou do seu orçamento de {cat} ({limit}).', budgetHead: 'Assim estão seus orçamentos: {list}.',
    budgetEmpty: 'Você ainda não tem orçamentos. Diga «orçamento de comida 3000» e eu acompanho.', budgetItem: '{cat} {used} de {budget} ({pct}%){flag}', flagNear: ', atenção', flagOver: ', passou',
  },
  ru: {
    added: 'Записала: {money} — {cat}.', month: 'В этом месяце ты потратил(а) {money}.', week: 'На этой неделе ты потратил(а) {money}.', today: 'Сегодня ты потратил(а) {money}.',
    inCat: ' — {cat}', top: 'Больше всего: {list}.', none: 'Расходов {when} пока нет. Скажи «потратила 120 на еду», и я запишу.', whenToday: 'за сегодня', whenWeek: 'за эту неделю', whenMonth: 'за этот месяц',
    left: 'До лимита {limit} осталось {money}.', over: 'Ты превысил(а) лимит {limit} на {money}.', nearWarn: 'Внимание: ты уже на {pct}% от лимита {limit}.', overWarn: 'Внимание: ты превысил(а) лимит {limit}.',
    limitSet: 'Готово, месячный лимит расходов — {money}. Предупрежу, когда приблизишься.', limitOff: 'Убрала твой лимит расходов.', limitNone: 'Лимита и не было.',
    fixed: 'Готово, исправила последний расход: {money} — {cat}.', undo: 'Готово, удалила последний расход: {money} — {cat}.', undoNone: 'Удалять нечего.',
    resetAsk: 'Удалить все расходы? Скажи «да», чтобы подтвердить.', resetDone: 'Готово, все расходы удалены.', resetNo: 'Хорошо, ничего не удаляю.',
    currency: 'Готово, веду расходы в {cur}.', others: 'Кроме того: {list}.',
    budgetSet: 'Готово, бюджет на «{cat}» — {money} в месяц.', budgetOff: 'Убрала бюджет на «{cat}».', budgetNone: 'Бюджета на «{cat}» и не было.',
    budgetNear: 'Внимание: ты уже на {pct}% бюджета «{cat}».', budgetOver: 'Внимание: ты превысил(а) бюджет «{cat}» ({limit}).', budgetHead: 'Так идут твои бюджеты: {list}.',
    budgetEmpty: 'Бюджетов пока нет. Скажи «бюджет на еду 3000», и я буду следить.', budgetItem: '{cat} {used} из {budget} ({pct}%){flag}', flagNear: ', внимание', flagOver: ', превышен',
  },
  vi: {
    added: 'Mình ghi rồi: {money} cho {cat}.', month: 'Tháng này bạn đã chi {money}.', week: 'Tuần này bạn đã chi {money}.', today: 'Hôm nay bạn đã chi {money}.',
    inCat: ' cho {cat}', top: 'Nhiều nhất: {list}.', none: 'Mình chưa có khoản chi nào {when}. Hãy nói «tôi tiêu 120 cho đồ ăn» là mình ghi.', whenToday: 'hôm nay', whenWeek: 'tuần này', whenMonth: 'tháng này',
    left: 'Bạn còn {money} trong hạn mức {limit}.', over: 'Bạn đã vượt hạn mức {limit} là {money}.', nearWarn: 'Chú ý: bạn đã dùng {pct}% hạn mức {limit}.', overWarn: 'Chú ý: bạn đã vượt hạn mức {limit}.',
    limitSet: 'Xong, hạn mức chi tiêu hằng tháng là {money}. Mình sẽ báo khi bạn gần chạm.', limitOff: 'Mình đã bỏ hạn mức chi tiêu.', limitNone: 'Bạn chưa đặt hạn mức.',
    fixed: 'Xong, mình đã sửa khoản chi cuối: {money} cho {cat}.', undo: 'Xong, mình đã xóa khoản chi cuối: {money} cho {cat}.', undoNone: 'Không có khoản chi nào để xóa.',
    resetAsk: 'Xóa hết các khoản chi nhé? Nói «có» để xác nhận.', resetDone: 'Xong, mình đã xóa hết.', resetNo: 'Ok, mình không xóa gì.',
    currency: 'Xong, mình ghi chi tiêu bằng {cur}.', others: 'Ngoài ra: {list}.',
    budgetSet: 'Xong, ngân sách {cat} là {money} mỗi tháng.', budgetOff: 'Mình đã bỏ ngân sách {cat}.', budgetNone: 'Bạn chưa đặt ngân sách {cat}.',
    budgetNear: 'Chú ý: bạn đã dùng {pct}% ngân sách {cat}.', budgetOver: 'Chú ý: bạn đã vượt ngân sách {cat} ({limit}).', budgetHead: 'Các ngân sách đang thế này: {list}.',
    budgetEmpty: 'Bạn chưa có ngân sách nào. Hãy nói «ngân sách ăn uống 3000» nhé.', budgetItem: '{cat} {used}/{budget} ({pct}%){flag}', flagNear: ', chú ý', flagOver: ', vượt',
  },
  ja: {
    added: '記録したよ：{cat}に{money}。', month: '今月は{money}使ってるよ。', week: '今週は{money}使ってるよ。', today: '今日は{money}使ってるよ。',
    inCat: '（{cat}）', top: '多いのは：{list}。', none: '{when}の支出はまだないよ。「食費に1200円使った」って言ってくれたら記録するね。', whenToday: '今日', whenWeek: '今週', whenMonth: '今月',
    left: '上限{limit}まであと{money}だよ。', over: '上限{limit}を{money}超えてるよ。', nearWarn: '気をつけて：上限{limit}の{pct}%まで来てるよ。', overWarn: '気をつけて：上限{limit}を超えたよ。',
    limitSet: '了解、月の支出上限は{money}にしたよ。近づいたら知らせるね。', limitOff: '支出の上限を外したよ。', limitNone: '上限は設定されてなかったよ。',
    fixed: '最後の支出を直したよ：{cat}に{money}。', undo: '最後の支出を消したよ：{cat}に{money}。', undoNone: '消せる支出がないよ。',
    resetAsk: '支出を全部消す？「うん」と言って確認してね。', resetDone: '支出を全部消したよ。', resetNo: 'わかった、消さないよ。',
    currency: '了解、{cur}で記録するね。', others: '別に：{list}。',
    budgetSet: '了解、{cat}の予算は月{money}だね。', budgetOff: '{cat}の予算を外したよ。', budgetNone: '{cat}の予算は設定されてなかったよ。',
    budgetNear: '気をつけて：{cat}の予算の{pct}%まで来てるよ。', budgetOver: '気をつけて：{cat}の予算（{limit}）を超えたよ。', budgetHead: '予算の状況：{list}。',
    budgetEmpty: 'まだ予算はないよ。「食費の予算は3000」と言ってくれたら管理するね。', budgetItem: '{cat} {used}／{budget}（{pct}%）{flag}', flagNear: '、気をつけて', flagOver: '、超過',
  },
  de: {
    added: 'Notiert: {money} für {cat}.', month: 'Diesen Monat bist du bei {money}.', week: 'Diese Woche bist du bei {money}.', today: 'Heute bist du bei {money}.',
    inCat: ' für {cat}', top: 'Am meisten: {list}.', none: 'Ich habe noch keine Ausgaben {when}. Sag „ich habe 120 für Essen ausgegeben“ und ich notiere es.', whenToday: 'für heute', whenWeek: 'für diese Woche', whenMonth: 'für diesen Monat',
    left: 'Von deinem Limit {limit} bleiben dir {money}.', over: 'Du liegst {money} über deinem Limit von {limit}.', nearWarn: 'Achtung: Du bist bei {pct} % deines Limits von {limit}.', overWarn: 'Achtung: Du hast dein Limit von {limit} überschritten.',
    limitSet: 'Erledigt, dein monatliches Ausgabenlimit ist {money}. Ich warne dich, wenn du nah dran bist.', limitOff: 'Ich habe dein Ausgabenlimit entfernt.', limitNone: 'Du hattest kein Limit gesetzt.',
    fixed: 'Erledigt, die letzte Ausgabe ist korrigiert: {money} für {cat}.', undo: 'Erledigt, die letzte Ausgabe ist gelöscht: {money} für {cat}.', undoNone: 'Es gibt keine Ausgaben zum Löschen.',
    resetAsk: 'Soll ich alle Ausgaben löschen? Sag „ja“ zur Bestätigung.', resetDone: 'Erledigt, alle Ausgaben sind gelöscht.', resetNo: 'Okay, ich lösche nichts.',
    currency: 'Erledigt, ich notiere deine Ausgaben in {cur}.', others: 'Außerdem: {list}.',
    budgetSet: 'Erledigt, dein Budget für {cat} liegt bei {money} im Monat.', budgetOff: 'Ich habe dein Budget für {cat} entfernt.', budgetNone: 'Du hattest kein Budget für {cat}.',
    budgetNear: 'Achtung: Du bist bei {pct} % deines Budgets für {cat}.', budgetOver: 'Achtung: Du hast dein Budget für {cat} überschritten ({limit}).', budgetHead: 'So stehen deine Budgets: {list}.',
    budgetEmpty: 'Du hast noch keine Budgets. Sag „Budget Essen 3000“ und ich behalte es im Blick.', budgetItem: '{cat} {used} von {budget} ({pct} %){flag}', flagNear: ', Achtung', flagOver: ', überschritten',
  },
  it: {
    added: 'Segnato: {money} per {cat}.', month: 'Questo mese sei a {money}.', week: 'Questa settimana sei a {money}.', today: 'Oggi sei a {money}.',
    inCat: ' per {cat}', top: 'Soprattutto: {list}.', none: 'Non ho ancora spese {when}. Dimmi «ho speso 120 per il cibo» e le segno.', whenToday: 'di oggi', whenWeek: 'di questa settimana', whenMonth: 'di questo mese',
    left: 'Ti restano {money} del tuo limite di {limit}.', over: 'Hai superato il tuo limite di {limit} di {money}.', nearWarn: 'Attenzione: sei al {pct}% del tuo limite di {limit}.', overWarn: 'Attenzione: hai superato il tuo limite di {limit}.',
    limitSet: 'Fatto, il tuo limite di spesa mensile è {money}. Ti avviso quando ti avvicini.', limitOff: 'Ho tolto il tuo limite di spesa.', limitNone: 'Non avevi un limite.',
    fixed: 'Fatto, ho corretto l’ultima spesa: {money} per {cat}.', undo: 'Fatto, ho cancellato l’ultima spesa: {money} per {cat}.', undoNone: 'Non ho spese da cancellare.',
    resetAsk: 'Cancello tutte le tue spese? Di’ «sì» per confermare.', resetDone: 'Fatto, ho cancellato tutte le spese.', resetNo: 'Ok, non cancello niente.',
    currency: 'Fatto, segno le tue spese in {cur}.', others: 'In più: {list}.',
    budgetSet: 'Fatto, il tuo budget per {cat} è di {money} al mese.', budgetOff: 'Ho tolto il budget per {cat}.', budgetNone: 'Non avevi un budget per {cat}.',
    budgetNear: 'Attenzione: sei al {pct}% del tuo budget per {cat}.', budgetOver: 'Attenzione: hai superato il budget per {cat} ({limit}).', budgetHead: 'Ecco come vanno i tuoi budget: {list}.',
    budgetEmpty: 'Non hai ancora budget. Dimmi «budget cibo 3000» e lo tengo d’occhio.', budgetItem: '{cat} {used} di {budget} ({pct}%){flag}', flagNear: ', attenzione', flagOver: ', superato',
  },
};
export const words_ = (lang) => S[lang] || S.en;
const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));

const cents = (n) => Math.round(n * 100);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

/** The budget warning for an item just added (its category's month total is over, or just passed 80%), or null. Only this month's items, own currency. */
function budgetWarn(lang, locale, book, own, item, now) {
  const s = words_(lang);
  const limit = book.budgets?.[item.cat];
  if (!limit || item.currency !== own || (item.t ?? now) < since('month', now)) return null;
  const used = totals(book, own, 'month', item.cat, now).total;
  const U = cents(used), B = cents(limit);
  if (U > B) return fill(s.budgetOver, { cat: catName(lang, item.cat), limit: money(limit, own, locale) });
  if (U * 5 >= B * 4 && (U - cents(item.amount)) * 5 < B * 4) return fill(s.budgetNear, { pct: Math.floor((U * 100) / B), cat: catName(lang, item.cat) });
  return null;
}

/** The warnings for an item just added: the month's limit near (80%) or passed, and its category's budget. [] when none. [before] is the month total before this one. */
export function warningsFor(lang, locale, book, own, item, before) {
  const s = words_(lang);
  const out = [];
  const now = Date.now();
  const inMonth = (item.t ?? now) >= since('month', now);
  if (book.limit && item.currency === own && inMonth) {
    const total = totals(book, own, 'month').total;
    const lim = money(book.limit, own, locale);
    if (total > book.limit) out.push(fill(s.overWarn, { limit: lim }));
    else if (total >= book.limit * 0.8 && before < book.limit * 0.8) out.push(fill(s.nearWarn, { pct: Math.floor((total / book.limit) * 100), limit: lim }));
  }
  const budget = inMonth ? budgetWarn(lang, locale, book, own, item, now) : null;
  if (budget) out.push(budget);
  return out;
}

/** Her answer to an add: the note, then the warnings (at most two: the limit's and the budget's), or the month's total when there is none. [before] is the month total before this one. */
export function addLine(lang, locale, book, own, item, before) {
  const s = words_(lang);
  const m = (n) => money(n, item.currency, locale);
  const out = [fill(s.added, { money: m(item.amount), cat: catName(lang, item.cat) })];
  const warns = warningsFor(lang, locale, book, own, item, before);
  const inMonth = (item.t ?? Date.now()) >= since('month', Date.now());
  if (warns.length) out.push(...warns);
  else if (item.currency === own && inMonth) out.push(fill(s.month, { money: money(totals(book, own, 'month').total, own, locale) }));
  return out.join(' ');
}

/** The state of each budget this month: [{ cat, budget, used, pct, state: 'ok'|'near'|'over' }] in CATS order (near = 80% or more, over = more than 100%). */
export function budgetState(book, own, now = Date.now()) {
  const budgets = book.budgets || {};
  return CATS.filter((c) => budgets[c] > 0).map((cat) => {
    const budget = budgets[cat];
    const used = totals(book, own, 'month', cat, now).total;
    const U = cents(used), B = cents(budget);
    const state = U > B ? 'over' : U * 5 >= B * 4 ? 'near' : 'ok';
    return { cat, budget, used, pct: Math.floor((U * 100) / B), state };
  });
}

/** Her answer to "mis presupuestos": every budget, the biggest use first, the ones near or over flagged. */
export function budgetLine(lang, locale, book, own, now = Date.now()) {
  const s = words_(lang);
  const states = budgetState(book, own, now);
  if (!states.length) return s.budgetEmpty;
  const items = states.sort((a, b) => b.pct - a.pct).map((x) => fill(s.budgetItem, {
    cat: cap(catName(lang, x.cat)), used: money(x.used, own, locale), budget: money(x.budget, own, locale), pct: x.pct,
    flag: x.state === 'over' ? s.flagOver : x.state === 'near' ? s.flagNear : '',
  }));
  return fill(s.budgetHead, { list: items.join('; ') });
}

/** Her answer to "¿cuánto llevo?": the total, the biggest categories, and what is left of the limit (only the month's total has a limit). */
export function askLine(lang, locale, book, own, { period = 'month', cat = null } = {}, now = Date.now()) {
  const s = words_(lang);
  const t = totals(book, own, period, cat, now);
  const extra = Object.entries(t.others);
  const empty = t.total === 0 && extra.length === 0;
  if (empty) return fill(s.none, { when: s[period === 'today' ? 'whenToday' : period === 'week' ? 'whenWeek' : 'whenMonth'] });
  const out = [fill(s[period], { money: money(t.total, own, locale) }) + ''];
  if (cat) out[0] = out[0].replace(/([.。])$/, '') + fill(s.inCat, { cat: catName(lang, cat) }) + (/[.。]$/.exec(out[0])?.[0] || '.');
  if (!cat && t.byCat.length > 1) out.push(fill(s.top, { list: t.byCat.slice(0, 3).map(([c, a]) => `${catName(lang, c)} ${money(a, own, locale)}`).join(', ') }));
  if (extra.length) out.push(fill(s.others, { list: extra.map(([c, a]) => money(a, c, locale)).join(', ') }));
  if (book.limit && period === 'month' && !cat) {
    const lim = money(book.limit, own, locale);
    out.push(t.total > book.limit ? fill(s.over, { money: money(t.total - book.limit, own, locale), limit: lim }) : fill(s.left, { money: money(book.limit - t.total, own, locale), limit: lim }));
  }
  return out.join(' ');
}
