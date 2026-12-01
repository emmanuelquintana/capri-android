// What the recognizer wrote, made easier to understand before any command looks at it (1.14.0, Emma: "mejora todos los
// comandos de voz"): the politeness people put around a request ("oye, ¿puedes abrir Spotify por favor?"), requests said
// with the verb in its infinitive ("puedes abrir" → "abre"), and the app names the recognizer spells out loud
// ("spoti fai", "guasap", "you tube"). Pure text in, text out (no window), so it runs in Node too
// (tools/tests/speech-clean.test.mjs). It never changes what a command means: if nothing here applies, the text is
// returned exactly as it came.

// "can you…", "puedes…": what comes before the verb. Followed by the real request.
const POLITE_LEAD = new RegExp(
  '^(?:(?:ey|eh|hey|ok|okay|vale|bueno|pues|a ver|um|uh|oye(?!\\s+(?:este|ese|el)\\s+v[ií]deo)|' +
  'por favor|porfa|por fis|please|pls|s’il te plaît|s\'il te plaît|s’il vous plaît|por gentileza|bitte|per favore|пожалуйста|làm ơn|お願い|' +
  'me (?:puedes|podr[ií]as|haces el favor de|ayudas a)|(?:puedes|podr[ií]as|puede|podr[ií]a)|hazme el favor de|ten la bondad de|' +
  'quiero que(?: me)?|necesito que(?: me)?|quisiera que(?: me)?|me gustar[ií]a que(?: me)?|' +
  'can you|could you|would you|will you|can u|could u|i want you to|i need you to|i(?:’|\')d like you to|i would like you to|go ahead and|' +
  'peux-tu|peux tu|pourrais-tu|pourrais tu|pouvez-vous|pouvez vous|je veux que tu|' +
  'voc[eê] pode|pode|poderia|pra mim|' +
  'kannst du|k[oö]nntest du|' +
  'puoi|potresti|' +
  'можешь|ты можешь|ты не мог бы|' +
  'bạn có thể|bạn làm ơn)[\\s,]+)+', 'iu');

const POLITE_TAIL = /(?:[\s,]+(?:por favor|porfa|por fis|please|pls|s[’']il te pla[iî]t|s[’']il vous pla[iî]t|bitte|per favore|пожалуйста|làm ơn))+[\s.!?]*$/iu;

// "puedes abrir" → "abre": the infinitive after the polite lead, as the imperative the commands look for
const INF = {
  es: { abrir: 'abre', cerrar: 'cierra', poner: 'pon', ponerme: 'ponme', apagar: 'apaga', encender: 'enciende', prender: 'prende', reproducir: 'reproduce', tocar: 'toca',
    llamar: 'llama', buscar: 'busca', subir: 'sube', bajar: 'baja', activar: 'activa', desactivar: 'desactiva', programar: 'programa', quitar: 'quita', mostrar: 'muestra',
    decir: 'di', cambiar: 'cambia', mandar: 'manda', enviar: 'envía', pausar: 'pausa', parar: 'para', detener: 'detén', continuar: 'continúa', saltar: 'salta', cantar: 'canta',
    avisar: 'avisa', recordar: 'recuerda', cancelar: 'cancela', silenciar: 'silencia', lanzar: 'lanza', iniciar: 'inicia', pongas: 'pon', abras: 'abre', apagues: 'apaga', enciendas: 'enciende', prendas: 'prende', llames: 'llama', busques: 'busca', subas: 'sube', bajes: 'baja', reproduzcas: 'reproduce', cambies: 'cambia', muestres: 'muestra', digas: 'di', mandes: 'manda', pauses: 'pausa', cierres: 'cierra', quites: 'quita', actives: 'activa', desactives: 'desactiva', abrirme: 'ábreme', decirme: 'dime', mostrarme: 'muéstrame' },
  fr: { ouvrir: 'ouvre', fermer: 'ferme', mettre: 'mets', éteindre: 'éteins', allumer: 'allume', lancer: 'lance', jouer: 'joue', appeler: 'appelle', chercher: 'cherche',
    augmenter: 'augmente', baisser: 'baisse', activer: 'active', désactiver: 'désactive', montrer: 'montre', dire: 'dis', changer: 'change', envoyer: 'envoie', arrêter: 'arrête', passer: 'passe' },
  pt: { abrir: 'abre', fechar: 'fecha', colocar: 'coloca', ligar: 'liga', desligar: 'desliga', tocar: 'toca', chamar: 'chama', procurar: 'procura', aumentar: 'aumenta',
    abaixar: 'abaixa', ativar: 'ativa', desativar: 'desativa', mostrar: 'mostra', mudar: 'muda', enviar: 'envia', parar: 'para', pausar: 'pausa', acender: 'acende', apagar: 'apaga' },
};
const INF_ES = new RegExp(`^(${Object.keys(INF.es).join('|')})(?=\\s|$)`, 'iu');
const INF_FR = new RegExp(`^(${Object.keys(INF.fr).join('|')})(?=\\s|$)`, 'iu');
const INF_PT = new RegExp(`^(${Object.keys(INF.pt).join('|')})(?=\\s|$)`, 'iu');

// how the recognizer spells the names of things said aloud → what they're called
const SPELLED = [
  [/(?<![\p{L}\p{N}])(?:spoti fai|spoty fai|espoti fai|espotifai|spotifay|spotifi|spoti)(?![\p{L}\p{N}])/giu, 'spotify'],
  [/(?<![\p{L}\p{N}])(?:you ?tube|yutub|yutube|iutub|ютуб|ю туб)(?![\p{L}\p{N}])/giu, 'youtube'],
  [/(?<![\p{L}\p{N}])(?:guasap|wasap|guatsap|whats app|what's app|watsap|whatsap|ватсап|вацап)(?![\p{L}\p{N}])/giu, 'whatsapp'],
  [/(?<![\p{L}\p{N}])(?:face ?book|feisbuk|фейсбук)(?![\p{L}\p{N}])/giu, 'facebook'],
  [/(?<![\p{L}\p{N}])(?:insta gram|instagran|инстаграм)(?![\p{L}\p{N}])/giu, 'instagram'],
  [/(?<![\p{L}\p{N}])(?:tik ?tok|tic ?toc|tiktoc|тикток)(?![\p{L}\p{N}])/giu, 'tiktok'],
  [/(?<![\p{L}\p{N}])(?:dis ?cord|discor|дискорд)(?![\p{L}\p{N}])/giu, 'discord'],
  [/(?<![\p{L}\p{N}])(?:tele ?gram|telegran|телеграм)(?![\p{L}\p{N}])/giu, 'telegram'],
  [/(?<![\p{L}\p{N}])(?:net ?flix|netflis|нетфликс)(?![\p{L}\p{N}])/giu, 'netflix'],
  [/(?<![\p{L}\p{N}])(?:crom|cromo)(?![\p{L}\p{N}])/giu, 'chrome'],
  [/(?<![\p{L}\p{N}])(?:j?imeil|gee ?mail|g mail|джимейл)(?![\p{L}\p{N}])/giu, 'gmail'],
  [/(?<![\p{L}\p{N}])(?:google maps|gugul maps)(?![\p{L}\p{N}])/giu, 'maps'],
  [/(?<![\p{L}\p{N}])(?:twich|tuich|twitch tv)(?![\p{L}\p{N}])/giu, 'twitch'],
  [/(?<![\p{L}\p{N}])(?:play ?store|plei stor)(?![\p{L}\p{N}])/giu, 'play store'],
];

/** The same request, said plainly. */
export function tidy(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return t;
  const before = t;
  t = t.replace(POLITE_LEAD, '').replace(POLITE_TAIL, '').trim();
  if (!t) return before; // it was only politeness ("por favor"): leave it, her name alone has its own meaning
  if (t !== before) {
    // "puedes abrir spotify" → "abre spotify"
    const m = INF_ES.exec(t) || INF_FR.exec(t) || INF_PT.exec(t);
    if (m) {
      const w = m[1].toLowerCase();
      const to = INF.es[w] || INF.fr[w] || INF.pt[w];
      if (to) t = to + t.slice(m[1].length);
    }
  }
  for (const [re, to] of SPELLED) t = t.replace(re, to);
  // "pon pon música": the recognizer said a word twice in a row
  t = t.replace(/(?<![\p{L}])(\p{L}{2,})\s+\1(?![\p{L}])/giu, '$1');
  return t;
}
