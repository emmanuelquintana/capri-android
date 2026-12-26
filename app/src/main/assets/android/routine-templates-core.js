// «Ponme rutinas de ejemplo» (1.17.0): three ready routines (study, work, rest) so «modo estudio» works at once, in her 9 languages.
// Each one is only her instant orders (the phone's volume, a timer), never her AI. Pure: no window, no bridge, so it runs in Node too
// (tools/tests/routine-templates-core.test.mjs). routines.js saves them with the same rules as any routine you make yourself.
//   TEMPLATES_ASK: «rutinas de ejemplo», «plantillas de rutinas», «sugiere rutinas»   templatesFor(lang): [{ name, steps[] }]

export const TEMPLATES_ASK = /(?:rutinas? (?:de ejemplo|prediseñadas?|listas?|b[aá]sicas?)|(?:ponme|crea|dame|agrega|instala)(?:me)? (?:unas |algunas |las )?rutinas|plantillas? de rutinas?|sugi[eé]reme rutinas?|example routines?|ready[- ]made routines?|routine templates?|suggest (?:me )?(?:some )?routines|(?:set up|give me|create) (?:some )?routines|routines? d['’]exemple|mod[eè]les? de routines?|rotinas? de exemplo|modelos? de rotinas?|beispiel[- ]?routinen|routine[- ]vorlagen|routine di esempio|modelli di routine|примеры рутин|шаблоны рутин|quy trình mẫu|mẫu quy trình|サンプルのルーティン|ルーティンのテンプレート)/iu;

// [name, volume step, timer step] per kind and language
const T = {
  es: { study: ['Estudio', 'baja el volumen al 20', 'temporizador de 25 minutos'], work: ['Trabajo', 'volumen al 30', 'temporizador de 50 minutos'], rest: ['Descanso', 'volumen al 50', 'temporizador de 10 minutos'] },
  en: { study: ['Study', 'set the volume to 20', 'timer for 25 minutes'], work: ['Work', 'set the volume to 30', 'timer for 50 minutes'], rest: ['Break', 'set the volume to 50', 'timer for 10 minutes'] },
  fr: { study: ['Étude', 'mets le volume à 20', 'minuteur 25 minutes'], work: ['Travail', 'mets le volume à 30', 'minuteur 50 minutes'], rest: ['Pause', 'mets le volume à 50', 'minuteur 10 minutes'] },
  pt: { study: ['Estudo', 'volume em 20', 'temporizador de 25 minutos'], work: ['Trabalho', 'volume em 30', 'temporizador de 50 minutos'], rest: ['Pausa', 'volume em 50', 'temporizador de 10 minutos'] },
  ru: { study: ['Учёба', 'громкость на 20', 'таймер на 25 минут'], work: ['Работа', 'громкость на 30', 'таймер на 50 минут'], rest: ['Перерыв', 'громкость на 50', 'таймер на 10 минут'] },
  vi: { study: ['Học bài', 'âm lượng 20', 'hẹn giờ 25 phút'], work: ['Làm việc', 'âm lượng 30', 'hẹn giờ 50 phút'], rest: ['Nghỉ ngơi', 'âm lượng 50', 'hẹn giờ 10 phút'] },
  ja: { study: ['勉強', '音量を20にして', '25分のタイマー'], work: ['仕事', '音量を30にして', '50分のタイマー'], rest: ['休憩', '音量を50にして', '10分のタイマー'] },
  de: { study: ['Lernen', 'Lautstärke auf 20', 'Timer 25 Minuten'], work: ['Arbeit', 'Lautstärke auf 30', 'Timer 50 Minuten'], rest: ['Pause', 'Lautstärke auf 50', 'Timer 10 Minuten'] },
  it: { study: ['Studio', 'volume al 20', 'timer di 25 minuti'], work: ['Lavoro', 'volume al 30', 'timer di 50 minuti'], rest: ['Pausa', 'volume al 50', 'timer di 10 minuti'] },
};
export const KINDS = ['study', 'work', 'rest'];

/** The three routines in this language: [{ name, steps }] */
export function templatesFor(lang) {
  const set = T[lang] || T.en;
  return KINDS.map((k) => ({ name: set[k][0], steps: [set[k][1], set[k][2]] }));
}

const SAY = {
  es: { done: 'Listo, te dejé {n} rutinas de ejemplo: {names}. Di «modo estudio» y pruébalas; las puedes cambiar cuando quieras.', none: 'Ya tienes esas rutinas de ejemplo.' },
  en: { done: 'Done, I added {n} example routines: {names}. Say "study mode" to try them; change them any time.', none: 'You already have those example routines.' },
  fr: { done: 'C’est fait, j’ai ajouté {n} routines d’exemple : {names}. Dis « mode étude » pour les essayer ; tu peux les changer quand tu veux.', none: 'Tu as déjà ces routines d’exemple.' },
  pt: { done: 'Pronto, deixei {n} rotinas de exemplo: {names}. Diga «modo estudo» para testar; você pode mudar quando quiser.', none: 'Você já tem essas rotinas de exemplo.' },
  ru: { done: 'Готово, добавила {n} примера рутин: {names}. Скажи «режим учёба», чтобы попробовать; их можно менять.', none: 'Эти примеры у тебя уже есть.' },
  vi: { done: 'Xong, mình đã thêm {n} quy trình mẫu: {names}. Nói «chế độ học bài» để thử; bạn có thể sửa bất cứ lúc nào.', none: 'Bạn đã có các quy trình mẫu này rồi.' },
  ja: { done: '見本のルーティンを{n}個入れたよ: {names}。「勉強モード」と言って試してね。いつでも変えられるよ。', none: 'その見本はもう入ってるよ。' },
  de: { done: 'Fertig, ich habe {n} Beispiel-Routinen angelegt: {names}. Sag „Lernen-Modus“, um sie zu testen; du kannst sie jederzeit ändern.', none: 'Diese Beispiel-Routinen hast du schon.' },
  it: { done: 'Fatto, ho aggiunto {n} routine di esempio: {names}. Dì «modo studio» per provarle; puoi cambiarle quando vuoi.', none: 'Hai già queste routine di esempio.' },
};
export const say = (lang) => SAY[lang] || SAY.en;
