// (1.18) «Reportar con un toque»: the words of the one-tap report, and the fixed body it sends. Words only: no window,
// no imports, so it runs in Node too (tools/tests/bugreport-core.test.mjs). The body never takes free text: the kind is
// one of KINDS (anything else is 'other') and the code must match a short lowercase word, or it is left out.
// The same rule is in QuickReport.kt (quickText): change both together.
//   LANGS:                     the 9 app languages
//   KINDS:                     where the report comes from: a failed answer (key, busy, freebusy, other), the ears,
//                              an unexpected close (crash), or Ajustes (manual)
//   reportLabel(lang):         the button's words («Reportar este fallo»)
//   quickText(kind, code):     the fixed body: «[Reporte de un toque] tipo: <kind>» (+ «· código: <code>»)

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
export const KINDS = ['key', 'busy', 'freebusy', 'other', 'ears', 'crash', 'manual'];

const T = {
  es: { report: 'Reportar este fallo' },
  en: { report: 'Report this problem' },
  fr: { report: 'Signaler ce problème' },
  pt: { report: 'Reportar esta falha' },
  ru: { report: 'Сообщить об ошибке' },
  vi: { report: 'Báo lỗi này' },
  ja: { report: 'このエラーを報告' },
  de: { report: 'Diesen Fehler melden' },
  it: { report: 'Segnala questo errore' },
};

const CODE = /^[a-z_0-9]{1,20}$/;

const pick = (lang) => (T[lang] ? lang : 'en');

/** The report button's words in her language. */
export function reportLabel(lang) {
  return T[pick(lang)].report;
}

/** The fixed report body. Unknown kinds become 'other'; a code that is not a short word is dropped. */
export function quickText(kind, code) {
  const k = KINDS.includes(kind) ? kind : 'other';
  const c = typeof code === 'string' && CODE.test(code) ? code : '';
  return `[Reporte de un toque] tipo: ${k}` + (c ? ` · código: ${c}` : '');
}
