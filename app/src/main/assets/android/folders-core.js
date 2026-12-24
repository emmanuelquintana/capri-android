// "Abre mis descargas / mis fotos / mis archivos" (1.17.0): opens the place where they are, on the phone (Actions.kt folder) and on the
// PC (pc.rs folder). Pure: no window, no bridge, so it runs in Node too (tools/tests/folders-core.test.mjs).
//   askedFolder(text): 'downloads' | 'pictures' | 'documents' or null.   folderLine(lang, ok): her line.

const VERB = '(?:abre|abr[eií]|open|ouvre|ouvrir|abra|abrir|[oö]ffne|apri|открой|mở|開いて)';
const POSS = '(?:mis |mi |my |mes |mon |ma |meus |minhas |meu |minha |meine |meinen |meinem |i miei |le mie |il mio |мои |мою |мой |các )?';
const ART = '(?:la |el |los |las |the |les |le |a |o |as |os |die |den |das |il |i |le )?';
const KIND = '(?:carpeta de |folder |dossier |pasta de |ordner |cartella )?';
const WORDS = {
  downloads: 'descargas|downloads?|t[ée]l[ée]chargements|baixados|downloads|scaricati|загрузки|tải xuống|ダウンロード',
  pictures: 'fotos|im[aá]genes|galer[ií]a|pictures|photos|gallery|galeria|bilder|galleria|immagini|foto|галере[юя]|фото|ảnh|写真|ギャラリー',
  documents: 'documentos|archivos|files|documents|fichiers|arquivos|dokumente|dateien|documenti|файлы|документы|tệp|tài liệu|ファイル|書類',
};
// accents are folded away on Latin letters only (Cyrillic й and Japanese marks stay), in the words and in what was said
const fold = (s) => String(s || '').normalize('NFD').replace(/([\u0000-ɏḀ-ỿ])\p{M}+/gu, '$1').normalize('NFC');
const RX = Object.entries(WORDS).map(([k, w]) => [k, new RegExp(fold(`^(?:capri[, ]+)?${VERB}\\s+${POSS}${ART}${KIND}(?:${w})(?:\\s+(?:por favor|please|s'il te plait))?$`), 'iu')]);
const plain = (s) => fold(s).toLowerCase().replace(/[¿?¡!.,]+/g, ' ').replace(/\s+/g, ' ').trim();

export function askedFolder(text) {
  const t = plain(text);
  if (!t || t.split(' ').length > 6) return null;
  const hit = RX.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}

const LINE = {
  es: ['Ahí lo tienes.', 'No pude abrirlo.'], en: ['There you go.', "I couldn't open it."], fr: ['Voilà.', "Je n'ai pas pu l'ouvrir."], pt: ['Aqui está.', 'Não consegui abrir.'],
  ru: ['Вот, открыла.', 'Не получилось открыть.'], vi: ['Mở rồi nhé.', 'Mình không mở được.'], ja: ['開いたよ。', '開けなかったよ。'], de: ['Bitteschön.', 'Das ging nicht auf.'], it: ['Ecco.', 'Non sono riuscita ad aprirlo.'],
};
export const folderLine = (lang, ok) => (LINE[lang] || LINE.en)[ok ? 0 : 1];
