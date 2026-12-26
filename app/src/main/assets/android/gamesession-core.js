// «Resumen de partida» (1.18): the rules, with no screen and no phone in them (gamesession.js has those).
// While gamer mode is on (or, on a PC, while a game is in front) her page samples the machine's OWN numbers about once a minute:
// temperature, battery or processor load, thermal state. Only totals are kept (never one line per sample), so a session is a
// handful of numbers. Nothing is read from inside the game: no overlay, no hook, no memory, nothing an anti-cheat looks at.
// FPS are never invented: neither Android nor Windows gives them to another app without hooking the game, so she says so.
//   begin(now, game) → session   sample(session, vitals, now)   finish(session, now) → record | null
//   report(record, lang, opts) → text   weekReport(records, now, lang) → text   fpsLine(lang)   asked(text) → { kind } | null

export const MIN_MS = 3 * 60000; // a quick look at gamer mode is not a match
export const KEEP = 60;          // the last 60 sessions
const DAY = 24 * 3600 * 1000;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

export function begin(now, game = '') {
  return { start: now, game: String(game || '').slice(0, 60), n: 0, tMax: null, tSum: 0, tN: 0, thMax: null, cpuMax: null, cpuSum: 0, cpuN: 0, gpuTMax: null, gpuUSum: 0, gpuUN: 0, bat0: null, bat1: null, charging: false };
}

/** One look at the machine. Anything out of range is ignored (a sensor that says 0 °C or 900 °C is a sensor that isn't there). */
export function sample(s, v, now) {
  if (!s || !v || typeof v !== 'object') return s;
  s.n++;
  s.last = now;
  if (!s.game && typeof v.game === 'string' && v.game) s.game = v.game.slice(0, 60);
  const t = num(v.temp, 1, 120);
  if (t !== null) { s.tMax = s.tMax === null ? t : Math.max(s.tMax, t); s.tSum += t; s.tN++; }
  const th = num(v.thermal, 0, 6);
  if (th !== null) s.thMax = s.thMax === null ? th : Math.max(s.thMax, th);
  const c = num(v.cpu, 0, 100);
  if (c !== null) { s.cpuMax = s.cpuMax === null ? c : Math.max(s.cpuMax, c); s.cpuSum += c; s.cpuN++; }
  const g = num(v.gpuTemp, 1, 130);
  if (g !== null) s.gpuTMax = s.gpuTMax === null ? g : Math.max(s.gpuTMax, g);
  const gu = num(v.gpuUtil, 0, 100);
  if (gu !== null) { s.gpuUSum += gu; s.gpuUN++; }
  const b = num(v.percent, 0, 100);
  if (b !== null) { if (s.bat0 === null) s.bat0 = b; s.bat1 = b; }
  if (v.charging === true) s.charging = true;
  return s;
}

/** The finished session as a small record, or null when it was too short to count. */
export function finish(s, now) {
  if (!s) return null;
  const ms = Math.max(0, now - s.start);
  if (ms < MIN_MS) return null;
  const r = { t: s.start, ms, game: s.game || '' };
  if (s.tN) { r.tMax = Math.round(s.tMax * 10) / 10; r.tAvg = Math.round((s.tSum / s.tN) * 10) / 10; }
  if (s.thMax !== null) r.thMax = s.thMax;
  if (s.cpuN) { r.cpuMax = Math.round(s.cpuMax); r.cpuAvg = Math.round(s.cpuSum / s.cpuN); }
  if (s.gpuTMax !== null) r.gpuTMax = Math.round(s.gpuTMax);
  if (s.gpuUN) r.gpuUAvg = Math.round(s.gpuUSum / s.gpuUN);
  if (s.bat0 !== null) { r.bat0 = Math.round(s.bat0); r.bat1 = Math.round(s.bat1); }
  if (s.charging) r.charging = true;
  return r;
}

/** The list with one more record, newest last, capped. Sorting never trusts what was stored. */
export function keep(list, rec) {
  const ok = (Array.isArray(list) ? list : []).filter((r) => r && typeof r.t === 'number' && typeof r.ms === 'number');
  if (rec) ok.push(rec);
  return ok.sort((a, b) => a.t - b.t).slice(-KEEP);
}

// -------------------------------------------------------------------------------------------------------------- words

const L = {
  es: {
    h: 'h', m: 'min', head: 'Jugaste {dur}{game}.', game: ' a {game}', temp: 'Tu {dev} llegó a {max} °C (promedio {avg} °C).', bat: 'La batería bajó de {a} % a {b} %.', batUp: 'Estuvo cargando ({a} % → {b} %).',
    gpu: 'La tarjeta de video llegó a {t} °C{u}.', gpuU: ' y trabajó al {u} % en promedio', cpu: 'El procesador trabajó al {avg} % en promedio y llegó a {max} %.', hot: 'Se calentó bastante: un descanso le haría bien.', warm: 'Se calentó un poco, pero normal.', cool: 'Se mantuvo fresquito.',
    dev: { phone: 'batería', pc: 'compu' }, none: 'Todavía no tengo una partida tuya guardada. Cuando juegues más de 3 minutos con el modo gamer, te la cuento al terminar.', nodata: 'Esta vez mi {dev} no me dio más datos que el tiempo.',
    fps: 'Los FPS no te los puedo dar: ni {sys} deja que otra app los lea sin meterse al juego, y eso no lo hago (los antitrampas lo verían raro). Sí te cuento tiempo, temperatura y batería.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Esta semana jugaste {n} {partidas} y {dur} en total.{top}', today: 'Hoy jugaste {dur} en {n} {partidas}.', top: ' Lo que más jugaste: {game}.', p1: 'partida', pn: 'partidas', noweek: 'Esta semana no has jugado nada con el modo gamer.', off: 'Listo, ya no te doy el resumen al terminar. Si quieres uno, pídemelo.', on: 'Listo, te cuento cómo te fue al terminar cada partida.',
  },
  en: {
    h: 'h', m: 'min', head: 'You played for {dur}{game}.', game: ' of {game}', temp: 'Your {dev} reached {max} °C (average {avg} °C).', bat: 'The battery went from {a} % to {b} %.', batUp: 'It was charging ({a} % → {b} %).',
    gpu: 'The graphics card reached {t} °C{u}.', gpuU: ' and worked at {u} % on average', cpu: 'The processor worked at {avg} % on average and peaked at {max} %.', hot: 'It got pretty hot: a break would do it good.', warm: 'It warmed up a bit, but that is normal.', cool: 'It stayed cool.',
    dev: { phone: 'battery', pc: 'computer' }, none: 'I have no match of yours saved yet. When you play for more than 3 minutes in gamer mode, I will tell you how it went when it ends.', nodata: 'This time my {dev} gave me nothing but the time.',
    fps: 'I cannot give you FPS: neither {sys} lets another app read them without hooking into the game, and I will not do that (anti-cheats would not like it). I can tell you time, temperature and battery.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'This week you played {n} {partidas} and {dur} in total.{top}', today: 'Today you played {dur} in {n} {partidas}.', top: ' You played most: {game}.', p1: 'match', pn: 'matches', noweek: 'You have not played anything in gamer mode this week.', off: 'Done, I will not give you the recap when you finish. Ask me if you want one.', on: 'Done, I will tell you how it went after each match.',
  },
  fr: {
    h: 'h', m: 'min', head: 'Tu as joué {dur}{game}.', game: ' à {game}', temp: 'Ton {dev} a atteint {max} °C (moyenne {avg} °C).', bat: 'La batterie est passée de {a} % à {b} %.', batUp: 'Elle chargeait ({a} % → {b} %).',
    gpu: 'La carte graphique a atteint {t} °C{u}.', gpuU: ' et a travaillé à {u} % en moyenne', cpu: 'Le processeur a travaillé à {avg} % en moyenne, avec un pic à {max} %.', hot: 'Ça a bien chauffé : une pause lui ferait du bien.', warm: 'Ça a un peu chauffé, mais c’est normal.', cool: 'Ça est resté frais.',
    dev: { phone: 'batterie', pc: 'ordinateur' }, none: 'Je n’ai encore aucune partie de toi. Quand tu joueras plus de 3 minutes en mode gamer, je te raconterai à la fin.', nodata: 'Cette fois mon {dev} ne m’a donné que le temps.',
    fps: 'Je ne peux pas te donner les FPS : {sys} ne laisse pas une autre appli les lire sans s’accrocher au jeu, et je ne le fais pas (les anti-triche n’aimeraient pas). Je peux te dire durée, température et batterie.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Cette semaine tu as joué {n} {partidas} et {dur} au total.{top}', today: 'Aujourd’hui tu as joué {dur} en {n} {partidas}.', top: ' Ce que tu as le plus joué : {game}.', p1: 'partie', pn: 'parties', noweek: 'Tu n’as rien joué en mode gamer cette semaine.', off: 'C’est noté, plus de résumé à la fin. Demande-le-moi quand tu veux.', on: 'C’est noté, je te raconte comment ça s’est passé après chaque partie.',
  },
  pt: {
    h: 'h', m: 'min', head: 'Você jogou {dur}{game}.', game: ' de {game}', temp: 'Seu {dev} chegou a {max} °C (média {avg} °C).', bat: 'A bateria foi de {a} % para {b} %.', batUp: 'Estava carregando ({a} % → {b} %).',
    gpu: 'A placa de vídeo chegou a {t} °C{u}.', gpuU: ' e trabalhou a {u} % em média', cpu: 'O processador trabalhou a {avg} % em média e chegou a {max} %.', hot: 'Esquentou bastante: uma pausa faria bem.', warm: 'Esquentou um pouco, mas é normal.', cool: 'Ficou fresquinho.',
    dev: { phone: 'bateria', pc: 'computador' }, none: 'Ainda não tenho nenhuma partida sua guardada. Quando você jogar mais de 3 minutos no modo gamer, eu conto como foi ao terminar.', nodata: 'Desta vez meu {dev} só me deu o tempo.',
    fps: 'Não consigo te dar FPS: nem o {sys} deixa outro app ler isso sem se meter no jogo, e eu não faço isso (os anti-cheats não gostariam). Posso falar de tempo, temperatura e bateria.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Esta semana você jogou {n} {partidas} e {dur} no total.{top}', today: 'Hoje você jogou {dur} em {n} {partidas}.', top: ' O que mais jogou: {game}.', p1: 'partida', pn: 'partidas', noweek: 'Você não jogou nada no modo gamer esta semana.', off: 'Pronto, não dou mais o resumo ao terminar. Peça se quiser um.', on: 'Pronto, conto como foi ao fim de cada partida.',
  },
  ru: {
    h: 'ч', m: 'мин', head: 'Ты играл {dur}{game}.', game: ' в {game}', temp: 'Твой {dev} дошёл до {max} °C (в среднем {avg} °C).', bat: 'Батарея упала с {a} % до {b} %.', batUp: 'Шла зарядка ({a} % → {b} %).',
    gpu: 'Видеокарта дошла до {t} °C{u}.', gpuU: ' и в среднем работала на {u} %', cpu: 'Процессор в среднем работал на {avg} %, пик {max} %.', hot: 'Сильно нагрелось: перерыв пойдёт на пользу.', warm: 'Немного нагрелось, это нормально.', cool: 'Оставалось прохладным.',
    dev: { phone: 'аккумулятор', pc: 'компьютер' }, none: 'У меня пока нет ни одной твоей партии. Когда ты поиграешь больше 3 минут в игровом режиме, я расскажу, как прошло.', nodata: 'В этот раз мой {dev} дал только время.',
    fps: 'FPS я дать не могу: {sys} не даёт другим приложениям читать их без вмешательства в игру, а я так не делаю (античиты бы не обрадовались). Могу сказать время, температуру и заряд.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'На этой неделе ты сыграл: {n} {partidas}, всего {dur}.{top}', today: 'Сегодня ты играл {dur}, партий: {n}.', top: ' Больше всего: {game}.', p1: 'партия', pn: 'партий', noweek: 'На этой неделе в игровом режиме ты не играл.', off: 'Готово, итоги в конце больше не буду давать. Попроси, если надо.', on: 'Готово, буду рассказывать после каждой партии.',
  },
  vi: {
    h: 'giờ', m: 'phút', head: 'Bạn đã chơi {dur}{game}.', game: ' {game}', temp: '{dev} của bạn lên tới {max} °C (trung bình {avg} °C).', bat: 'Pin tụt từ {a} % xuống {b} %.', batUp: 'Máy đang sạc ({a} % → {b} %).',
    gpu: 'Card đồ họa lên tới {t} °C{u}.', gpuU: ' và chạy trung bình {u} %', cpu: 'CPU chạy trung bình {avg} %, cao nhất {max} %.', hot: 'Máy khá nóng: nên nghỉ một chút.', warm: 'Hơi ấm lên nhưng bình thường.', cool: 'Vẫn mát.',
    dev: { phone: 'pin', pc: 'máy tính' }, none: 'Mình chưa lưu ván nào của bạn. Khi bạn chơi hơn 3 phút ở chế độ game, mình sẽ kể lại khi kết thúc.', nodata: 'Lần này {dev} chỉ cho mình biết thời gian.',
    fps: 'Mình không đưa FPS được: {sys} không cho app khác đọc nếu không can thiệp vào game, và mình không làm vậy (anti-cheat sẽ không thích). Mình nói được thời gian, nhiệt độ và pin.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Tuần này bạn chơi {n} {partidas}, tổng {dur}.{top}', today: 'Hôm nay bạn chơi {dur} trong {n} {partidas}.', top: ' Chơi nhiều nhất: {game}.', p1: 'ván', pn: 'ván', noweek: 'Tuần này bạn chưa chơi gì ở chế độ game.', off: 'Xong, mình sẽ không tóm tắt khi kết thúc nữa. Cần thì cứ hỏi.', on: 'Xong, mình sẽ kể sau mỗi ván.',
  },
  ja: {
    h: '時間', m: '分', head: '{dur}遊んだね{game}。', game: '（{game}）', temp: '{dev}は最高{max}°C（平均{avg}°C）まで上がったよ。', bat: 'バッテリーは{a}%から{b}%に減ったよ。', batUp: '充電中だったよ（{a}%→{b}%）。',
    gpu: 'グラフィックボードは最高{t}°C{u}。', gpuU: '、平均{u}%で動いたよ', cpu: 'CPUは平均{avg}%、最大{max}%で動いたよ。', hot: 'かなり熱くなった。少し休ませてあげて。', warm: '少し温まったけど普通だよ。', cool: 'ずっと涼しかったよ。',
    dev: { phone: 'バッテリー', pc: 'パソコン' }, none: 'まだ保存したプレイはないよ。ゲーマーモードで3分以上遊んだら、終わったときに話すね。', nodata: '今回は{dev}から時間しか分からなかったよ。',
    fps: 'FPSは出せないんだ。{sys}はゲームに入り込まないと他のアプリに読ませないし、私はそれをしない（チート対策に怪しまれるよ）。時間、温度、バッテリーなら話せるよ。', sysPhone: 'Android', sysPc: 'Windows',
    week: '今週は{n}{partidas}、合計{dur}遊んだよ。{top}', today: '今日は{n}{partidas}で{dur}遊んだよ。', top: '一番遊んだのは{game}。', p1: '回', pn: '回', noweek: '今週はゲーマーモードで遊んでないよ。', off: 'わかった、終わったときのまとめはやめるね。欲しいときは言って。', on: 'わかった、毎回終わったら話すね。',
  },
  de: {
    h: 'Std.', m: 'Min.', head: 'Du hast {dur}{game} gespielt.', game: ' ({game})', temp: 'Dein {dev} erreichte {max} °C (Durchschnitt {avg} °C).', bat: 'Der Akku ging von {a} % auf {b} %.', batUp: 'Er hat geladen ({a} % → {b} %).',
    gpu: 'Die Grafikkarte erreichte {t} °C{u}.', gpuU: ' und lief im Schnitt mit {u} %', cpu: 'Der Prozessor lief im Schnitt mit {avg} % und erreichte {max} %.', hot: 'Es wurde ziemlich heiß: eine Pause täte gut.', warm: 'Es wurde etwas warm, aber das ist normal.', cool: 'Es blieb kühl.',
    dev: { phone: 'Akku', pc: 'Computer' }, none: 'Ich habe noch keine Partie von dir gespeichert. Wenn du über 3 Minuten im Gamer-Modus spielst, erzähle ich dir am Ende, wie es lief.', nodata: 'Diesmal hat mir mein {dev} nur die Zeit gegeben.',
    fps: 'FPS kann ich dir nicht geben: {sys} lässt andere Apps sie nicht lesen, ohne sich ins Spiel zu hängen, und das mache ich nicht (Anti-Cheats mögen das nicht). Zeit, Temperatur und Akku kann ich dir sagen.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Diese Woche hast du {n} {partidas} gespielt, zusammen {dur}.{top}', today: 'Heute hast du {dur} in {n} {partidas} gespielt.', top: ' Am meisten gespielt: {game}.', p1: 'Partie', pn: 'Partien', noweek: 'Diese Woche hast du im Gamer-Modus nichts gespielt.', off: 'Okay, ich gebe dir am Ende keine Zusammenfassung mehr. Frag, wenn du eine willst.', on: 'Okay, ich erzähle dir nach jeder Partie, wie es lief.',
  },
  it: {
    h: 'h', m: 'min', head: 'Hai giocato {dur}{game}.', game: ' a {game}', temp: 'Il tuo {dev} ha raggiunto {max} °C (media {avg} °C).', bat: 'La batteria è scesa dal {a} % al {b} %.', batUp: 'Era in carica ({a} % → {b} %).',
    gpu: 'La scheda video ha raggiunto {t} °C{u}.', gpuU: ' e ha lavorato in media al {u} %', cpu: 'Il processore ha lavorato in media al {avg} % con un picco del {max} %.', hot: 'Si è scaldato parecchio: una pausa gli farebbe bene.', warm: 'Si è scaldato un po’, ma è normale.', cool: 'È rimasto fresco.',
    dev: { phone: 'batteria', pc: 'computer' }, none: 'Non ho ancora nessuna tua partita salvata. Quando giochi più di 3 minuti in modalità gamer, ti racconto com’è andata alla fine.', nodata: 'Questa volta il mio {dev} mi ha dato solo il tempo.',
    fps: 'Gli FPS non posso darteli: {sys} non lascia che un’altra app li legga senza agganciarsi al gioco, e io non lo faccio (gli anti-cheat non apprezzerebbero). Posso dirti tempo, temperatura e batteria.', sysPhone: 'Android', sysPc: 'Windows',
    week: 'Questa settimana hai giocato {n} {partidas} e {dur} in tutto.{top}', today: 'Oggi hai giocato {dur} in {n} {partidas}.', top: ' Quello che hai giocato di più: {game}.', p1: 'partita', pn: 'partite', noweek: 'Questa settimana non hai giocato in modalità gamer.', off: 'Fatto, non ti do più il riepilogo alla fine. Chiedimelo quando vuoi.', on: 'Fatto, ti racconto com’è andata dopo ogni partita.',
  },
};
export const words = (lang) => L[lang] || L.en;
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? '' : v[k]));
const n1 = (x) => String(Math.round(x * 10) / 10).replace(/\.0$/, '');

export function duration(ms, lang) {
  const t = words(lang);
  const mins = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const sep = lang === 'ja' ? '' : ' ';
  if (!h) return `${m}${sep}${t.m}`;
  return m ? `${h}${sep}${t.h}${sep}${m}${sep}${t.m}` : `${h}${sep}${t.h}`;
}

/** The sentence about the heat, from the hottest reading (phone: battery °C, Android thermal state; PC: video card °C). */
function heat(r) {
  const hot = Math.max(r.tMax ?? 0, r.gpuTMax ?? 0);
  if (!hot && r.thMax === undefined) return '';
  if (hot >= 45 && r.gpuTMax === undefined) return 'hot'; // a phone's battery over 45 °C is hot
  if (r.gpuTMax !== undefined && r.gpuTMax >= 85) return 'hot';
  if (r.thMax !== undefined && r.thMax >= 3) return 'hot'; // Android: "severe" or worse
  if (hot >= 38 && r.gpuTMax === undefined) return 'warm';
  if (r.gpuTMax !== undefined && r.gpuTMax >= 75) return 'warm';
  if (r.thMax !== undefined && r.thMax >= 1) return 'warm';
  return hot ? 'cool' : '';
}

/** The words for one finished session. opts: { device: 'phone' | 'pc', first: add the FPS note (once) }. */
export function report(r, lang, opts = {}) {
  const t = words(lang);
  const device = opts.device === 'pc' ? 'pc' : 'phone';
  const dev = t.dev[device];
  const out = [fill(t.head, { dur: duration(r.ms, lang), game: r.game ? fill(t.game, { game: r.game }) : '' })];
  let any = false;
  if (r.tMax !== undefined) { out.push(fill(t.temp, { dev, max: n1(r.tMax), avg: n1(r.tAvg) })); any = true; }
  if (r.gpuTMax !== undefined) { out.push(fill(t.gpu, { t: r.gpuTMax, u: r.gpuUAvg !== undefined ? fill(t.gpuU, { u: r.gpuUAvg }) : '' })); any = true; }
  if (r.cpuAvg !== undefined) { out.push(fill(t.cpu, { avg: r.cpuAvg, max: r.cpuMax })); any = true; }
  if (r.bat0 !== undefined && r.bat1 !== undefined) {
    if (r.bat1 > r.bat0 || r.charging) out.push(fill(t.batUp, { a: r.bat0, b: r.bat1 }));
    else if (r.bat1 < r.bat0) out.push(fill(t.bat, { a: r.bat0, b: r.bat1 }));
    any = true;
  }
  const h = heat(r);
  if (h) out.push(t[h]);
  if (!any) out.push(fill(t.nodata, { dev }));
  if (opts.first) out.push(fpsLine(lang, device));
  return out.join(' ');
}

export function fpsLine(lang, device = 'phone') {
  const t = words(lang);
  return fill(t.fps, { sys: device === 'pc' ? t.sysPc : t.sysPhone });
}

/** Totals for «¿cuánto jugué esta semana / hoy?». scope: 'week' (last 7 days) or 'today' (since local midnight). */
export function totals(list, now, scope = 'week') {
  const d = new Date(now);
  const from = scope === 'today' ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : now - 7 * DAY;
  const mine = (Array.isArray(list) ? list : []).filter((r) => r && r.t >= from && r.t <= now + DAY);
  const per = new Map();
  let ms = 0;
  for (const r of mine) {
    ms += r.ms;
    if (r.game) per.set(r.game, (per.get(r.game) || 0) + r.ms);
  }
  const top = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
  return { n: mine.length, ms, top: top ? top[0] : '' };
}

export function weekReport(list, now, lang, scope = 'week') {
  const t = words(lang);
  const s = totals(list, now, scope);
  if (!s.n) return scope === 'today' ? t.none : t.noweek;
  const vars = { n: s.n, partidas: s.n === 1 ? t.p1 : t.pn, dur: duration(s.ms, lang), top: s.top && scope === 'week' ? fill(t.top, { game: s.top }) : '' };
  return fill(scope === 'today' ? t.today : t.week, vars);
}

// ------------------------------------------------------------------------------------------------------------- asking

const WEEK = /(?:semana|week|semaine|недел|tuần|今週|週|woche|settimana)/iu;
const TODAY = /(?:\bhoy\b|\btoday\b|aujourd|\bhoje\b|сегодня|hôm nay|今日|\bheute\b|\boggi\b)/iu;
const RECAP = new RegExp([
  'resumen (?:de |del? )?(?:mi |la |esa |mis )?(?:partida|partidas|juego)', 'c[oó]mo (?:me )?(?:fue|estuvo)(?: en)? (?:mi |la |esa )?partida', 'cu[aá]nto (?:jugu[eé]|he jugado|llevo jugado)',
  '(?:game|match|gaming) (?:recap|summary)', 'how (?:long|much) (?:did|have) i (?:play|played)', 'how was (?:my|the) (?:game|match)', 'summary of (?:my|the) (?:game|match)',
  'r[ée]sum[ée] (?:de )?(?:ma|la|cette) partie', 'combien (?:de temps )?(?:j.ai|ai-je) jou[ée]',
  'resumo (?:da|de minha|da minha) partida', 'quanto (?:tempo )?(?:eu )?joguei', 'como foi (?:a )?(?:minha )?partida',
  'итоги (?:игры|партии|матча)', 'сколько я (?:играл|играла)', 't[oó]m t[aắ]t (?:v[aá]n|tr[aậ]n)', 'm[iì]nh (?:đã )?ch[oơ]i (?:bao l[aâ]u|bao nhi[eê]u)',
  'ゲームのまとめ', 'プレイのまとめ', 'どのくらい遊んだ', 'どれくらい遊んだ', 'spielzusammenfassung', 'zusammenfassung (?:meiner|der) (?:partie|runde|spiels?)', 'wie lange habe ich gespielt', 'wie war (?:meine|die) (?:partie|runde)',
  'riepilogo (?:della|di) (?:mia )?partita', 'quanto ho giocato', 'com.è andata (?:la )?(?:mia )?partita',
].join('|'), 'iu');
const FPS = /(?:\bfps\b|\bframe ?rate\b|cuadros por segundo|fotogramas|images par seconde|кадров|khung hình|フレームレート|bildrate|fotogrammi)/iu;
const HEAT = /(?:se calent[oó]|temperatura (?:del|de mi|de la|de)|qu[eé] (?:tan )?caliente|did (?:it|my \w+) (?:get )?hot|how hot|temperature (?:of|did)|a-t-il chauff|temp[ée]rature|esquent|temperatura d|нагрел|температур|nóng|熱|温度|erhitzt|heiß|temperatur|si [eè] scaldat)/iu;
const OFF = /(?:no|sin|ya no|deja de|apaga|quita)\s+(?:me\s+)?(?:des|dar|d[eé]s|el|los)?\s*(?:el |los )?(?:res[uú]men(?:es)?)\s+(?:de |al terminar|de la )?(?:partida|partidas|juego)?|(?:stop|turn off|no more|disable)\s+(?:the )?(?:game|match)\s+(?:recap|summar)/iu;
const ON = /(?:activa|enciende|vuelve a|d[aá]me|dame|turn on|enable|give me)\s+(?:el |los |the )?(?:res[uú]men(?:es)? (?:de |al terminar )?(?:partida|partidas|juego)|(?:game|match) recaps?)/iu;

/** What a spoken or typed line asks about her game summaries, or null. Short lines only (the callers cap the words). */
export function asked(text) {
  const t = String(text || '').trim().replace(/[¿?¡!.]+$/u, '');
  if (!t || t.split(/\s+/).length > 14) return null;
  if (ON.test(t)) return { kind: 'on' };
  if (OFF.test(t)) return { kind: 'off' };
  if (FPS.test(t)) return { kind: 'fps' };
  if (RECAP.test(t)) {
    if (/cu[aá]nto|how (?:long|much)|combien|quanto|сколько|bao l[aâ]u|bao nhi[eê]u|どの|どれ|wie lange/iu.test(t)) {
      return { kind: 'total', scope: TODAY.test(t) ? 'today' : WEEK.test(t) ? 'week' : 'week' };
    }
    return { kind: 'last' };
  }
  if (HEAT.test(t) && /\b(?:jug|play|partid|game|match|juego|jou|jog|игр|chơi|遊|spiel|gioc|partie)/iu.test(t)) return { kind: 'heat' };
  return null;
}
