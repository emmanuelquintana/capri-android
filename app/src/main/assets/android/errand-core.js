// «Encargos completos» (1.18): «Capri, prepárame para mañana». Ella JUNTA lo del día (agenda, clima, pagos fijos, hábitos,
// recordatorios), PROPONE un plan corto con pasos de un catálogo cerrado (los mismos comandos que ya entiende), espera «sí» y
// los hace uno por uno, con «Deshacer». Sin «sí» no se escribe nada. Lo que envía, borra, compra o paga se confirma aparte.
// Puro (sin pantalla ni puente): lo prueban los tests de Node (tools/tests/errand-core.test.mjs). errand.js hace lo demás.
//   ERRAND_ASK                       las frases que lo piden (9 idiomas)
//   wantDay(text, now)               el día que quiso decir: inicio del día (ms)
//   STEP_KINDS, cmdFor(step, lang)   un paso como el comando de texto que ya entienden sus analizadores
//   buildErrand({...})               { day, facts, steps, empty } (determinista)
//   proposalLines / proposalSpeech / doneLine / cancelLine / emptyLine / partialLine / stopLine / busyLine
//   parseEdit(text, steps, lang)     «sí», «no», «quita el 2», «solo la alarma»
//   aiPrompt(request, lang) / parseAi(raw, now)   los encargos abiertos («para mi viaje a Guadalajara»), validados

import { startOfDay, addDays, whenIn } from './calendar-core.js';
import { yesNo, fold } from './routines-core.js';

const DAY_MS = 24 * 3600 * 1000;
const MIN = 60 * 1000;
const STEP_MAX = 5;   // pasos que propone, como mucho
const AI_MAX = 6;     // pasos que acepta de la IA, como mucho

// ---------- las frases que lo piden (anclado al principio: «crea la rutina… prepara…» no cuenta) ----------
const LEAD = '^(?:(?:capri|kapri|カプリ|капри)[,.!\\s、]+)?(?:(?:oye|ya)[,\\s]+)?';
const ASK_ALT = [
  // es
  'prep[aá]r[aá]me\\s+para\\s+\\S', 'prep[aá]ra\\s+mi\\s+(?:ma[ñn]ana|d[ií]a)(?![\\p{L}])', 'prep[aá]rame\\s+(?:mi\\s+)?(?:ma[ñn]ana|d[ií]a)(?![\\p{L}])',
  'enc[aá]rg[aá]te\\s+de\\s+\\S', 'd[eé]jame\\s+(?:todo\\s+)?listo\\s+para\\s+\\S',
  // en
  '(?:get|set)\\s+me\\s+(?:ready|up)\\s+for\\s+\\S', 'prepare\\s+my\\s+(?:day|morning)(?![\\p{L}])', 'prepare\\s+me\\s+for\\s+\\S',
  // fr
  'pr[ée]pare[- ]moi\\s+pour\\s+\\S', 'pr[ée]pare\\s+(?:ma|mon)\\s+(?:journ[ée]e|demain)(?![\\p{L}])',
  // pt
  'prepara[- ]me\\s+para\\s+\\S', 'prepara\\s+(?:meu|minha)\\s+(?:dia|amanh[ãa])(?![\\p{L}])', 'encarrega[- ]te\\s+de\\s+\\S', 'deixa[- ]me\\s+pronto\\s+para\\s+\\S',
  // ru
  'подготов\\p{L}*\\s+меня\\s+(?:к|на|ко)\\s+\\S', 'подготов\\p{L}*\\s+(?:мой|мою|мое|моё)\\s+(?:день|утро|завтра)(?![\\p{L}])',
  // vi
  'chuẩn bị (?:cho|giúp)\\s+\\S', 'chuan bi (?:cho|giup)\\s+\\S',
  // ja
  '(?:明日|明後日|今日|あした|きょう)(?:の準備|に備え|の用意|の支度)',
  // de
  'bereite\\s+mich\\s+(?:auf|f[uü]r)\\s+\\S', 'mach\\s+mich\\s+(?:f[uü]r|bereit\\s+f[uü]r)\\s+\\S', 'bereite\\s+meinen\\s+tag\\s+vor',
  // it
  'preparami\\s+per\\s+\\S', 'prepara\\s+(?:la\\s+)?(?:mia\\s+)?(?:giornata|domani)(?![\\p{L}])', 'preparami\\s+(?:la\\s+)?giornata(?![\\p{L}])',
];
/** Las frases que piden un encargo completo (prepárame para mañana…). Solo el principio cuenta; el resto lo mira ask(). */
export const ERRAND_ASK = new RegExp(`${LEAD}(?:${ASK_ALT.join('|')})`, 'iu');
// «mi día», «mi viaje», «my trip»…: un encargo de día, o uno abierto (con «para» y un tema)
const BARE = /(?:\b(?:mi|my|mon|mein|meu|mio|mia|ma)\s*(?:d[ií]a|day|jour|journ[ée]e|dia|giornata|tag|jornada)(?![\p{L}])|мой\s+день|моё\s+день|ngày của tôi|私の一日|今日の準備|明日の準備)/iu;

/** Lo que dice el usuario pide un día (hoy, mañana, el lunes, el 15…) o un tema abierto. */
export function isOpenTopic(text, now = Date.now()) {
  const said = String(text ?? '');
  if (whenIn(said, now)) return false;
  return !BARE.test(said) && /\s(?:para|for|pour|pra|für|per|для|cho)\s+\S/iu.test(said);
}

// ---------- el día ----------
/** El día que pidió: { mañana | hoy | el lunes | el 15… } como inicio del día (ms). Sin día: mañana si ya son las 17 h o más, si no hoy. */
export function wantDay(text, now = Date.now()) {
  const d = whenIn(String(text ?? ''), now);
  if (d) return d.day;
  return new Date(now).getHours() >= 17 ? addDays(startOfDay(now), 1) : startOfDay(now);
}

/** Cuántos días después de `now` es `day`: 0 hoy, 1 mañana, 2 pasado mañana (más de 2 cuenta como 2). */
const offsetOf = (day, now) => Math.max(0, Math.min(2, Math.round((startOfDay(day) - startOfDay(now)) / DAY_MS)));

// ---------- el catálogo cerrado ----------
export const STEP_KINDS = {
  alarm: { risk: 'safe', fields: ['time'] },
  reminder: { risk: 'safe', fields: ['text', 'time', 'day'] },
  agenda_add: { risk: 'safe', fields: ['title', 'time', 'day'] },
  list_add: { risk: 'safe', fields: ['list', 'item'] },
  message: { risk: 'confirm', fields: ['to', 'text'] },
};

// el riesgo lo pone el catálogo, nunca el paso: un paso no puede decir que es seguro
const step = (kind, fields) => ({ ...fields, kind, risk: STEP_KINDS[kind].risk });
const pad = (n) => String(n).padStart(2, '0');
/** Minutos desde medianoche → «HH:MM». */
export const hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const minuteOf = (ms) => new Date(ms).getHours() * 60 + new Date(ms).getMinutes();
const atMin = (day, min) => { const d = new Date(startOfDay(day)); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min).getTime(); };

// ---------- los textos (9 idiomas; una línea por clave, todos los idiomas en la misma línea) ----------
const W = {
  head: { es: 'Para {day} veo:', en: 'For {day} I see:', fr: 'Pour {day}, je vois :', pt: 'Para {day} eu vejo:', ru: 'На {day} я вижу:', vi: 'Cho {day}, mình thấy:', ja: '{day}の予定をみたよ：', de: 'Für {day} sehe ich:', it: 'Per {day} vedo:' },
  dayToday: { es: 'hoy', en: 'today', fr: 'aujourd’hui', pt: 'hoje', ru: 'сегодня', vi: 'hôm nay', ja: '今日', de: 'heute', it: 'oggi' },
  dayTomorrow: { es: 'mañana', en: 'tomorrow', fr: 'demain', pt: 'amanhã', ru: 'завтра', vi: 'ngày mai', ja: '明日', de: 'morgen', it: 'domani' },
  dayAfter: { es: 'pasado mañana', en: 'the day after tomorrow', fr: 'après-demain', pt: 'depois de amanhã', ru: 'послезавтра', vi: 'ngày kia', ja: '明後日', de: 'übermorgen', it: 'dopodomani' },
  evNone: { es: 'No tienes nada anotado para {day}.', en: 'You have nothing noted for {day}.', fr: 'Tu n’as rien noté pour {day}.', pt: 'Você não tem nada anotado para {day}.', ru: 'На {day} ничего не записано.', vi: '{day} bạn chưa ghi việc nào.', ja: '{day}は何も予定がないよ。', de: 'Für {day} ist nichts eingetragen.', it: 'Per {day} non hai niente in agenda.' },
  evSome: { es: 'Tienes {n} cosas en la agenda.', en: 'You have {n} things on your calendar.', fr: 'Tu as {n} choses dans ton agenda.', pt: 'Você tem {n} coisas na agenda.', ru: 'В календаре {n}.', vi: 'Trong lịch có {n} việc.', ja: '予定は{n}件あるよ。', de: 'Du hast {n} Termine im Kalender.', it: 'Hai {n} cose in agenda.' },
  first: { es: 'La primera es {title} a las {time}.', en: 'The first is {title} at {time}.', fr: 'La première est {title} à {time}.', pt: 'A primeira é {title} às {time}.', ru: 'Первое — {title} в {time}.', vi: 'Việc đầu tiên là {title} lúc {time}.', ja: '最初は{time}の{title}だよ。', de: 'Der erste ist {title} um {time}.', it: 'La prima è {title} alle {time}.' },
  rain: { es: 'Lluvia: {p} % (máx {max}°, mín {min}°).', en: 'Rain: {p}% (high {max}°, low {min}°).', fr: 'Pluie : {p} % (max {max}°, min {min}°).', pt: 'Chuva: {p}% (máx {max}°, mín {min}°).', ru: 'Дождь: {p}% (макс. {max}°, мин. {min}°).', vi: 'Khả năng mưa {p}% (cao nhất {max}°, thấp nhất {min}°).', ja: '降水確率{p}％（最高{max}度、最低{min}度）。', de: 'Regen: {p} % (Höchstwert {max}°, Tiefstwert {min}°).', it: 'Pioggia: {p}% (massima {max}°, minima {min}°).' },
  bills: { es: 'Pagos fijos que vencen: {names}.', en: 'Fixed payments due: {names}.', fr: 'Paiements fixes qui arrivent : {names}.', pt: 'Pagamentos fixos que vencem: {names}.', ru: 'Платежи на подходе: {names}.', vi: 'Khoản thanh toán đến hạn: {names}.', ja: '支払い予定：{names}', de: 'Fällige Fixkosten: {names}.', it: 'Pagamenti fissi in scadenza: {names}.' },
  habits: { es: 'Hábitos por cumplir: {n}.', en: 'Habits still open: {n}.', fr: 'Habitudes à faire : {n}.', pt: 'Hábitos por fazer: {n}.', ru: 'Привычек не выполнено: {n}.', vi: 'Thói quen chưa làm: {n}.', ja: 'まだの習慣：{n}件', de: 'Offene Gewohnheiten: {n}.', it: 'Abitudini da fare: {n}.' },
  propose: { es: 'Te propongo:', en: 'I suggest:', fr: 'Je te propose :', pt: 'Eu sugiro:', ru: 'Предлагаю:', vi: 'Mình đề xuất:', ja: 'こんな感じはどう：', de: 'Ich schlage vor:', it: 'Ti propongo:' },
  noSteps: { es: 'No tengo pasos que proponer.', en: 'I have no steps to suggest.', fr: 'Je n’ai pas d’étapes à proposer.', pt: 'Não tenho passos para sugerir.', ru: 'Нечего предложить.', vi: 'Mình không có bước nào để đề xuất.', ja: '提案できることはないよ。', de: 'Mir fällt kein Schritt ein.', it: 'Non ho passi da proporre.' },
  kAlarm: { es: 'Alarma a las {time}', en: 'Alarm at {time}', fr: 'Réveil à {time}', pt: 'Alarme às {time}', ru: 'Будильник на {time}', vi: 'Báo thức lúc {time}', ja: '{time}にアラーム', de: 'Wecker um {time}', it: 'Sveglia alle {time}' },
  kRem: { es: 'Recordatorio: {text}, {when}', en: 'Reminder: {text}, {when}', fr: 'Rappel : {text}, {when}', pt: 'Lembrete: {text}, {when}', ru: 'Напоминание: {text}, {when}', vi: 'Nhắc: {text}, {when}', ja: 'リマインド：{text}、{when}', de: 'Erinnerung: {text}, {when}', it: 'Promemoria: {text}, {when}' },
  kAgenda: { es: 'Agendar {title}, {when}', en: 'Add {title}, {when}', fr: 'Ajouter {title}, {when}', pt: 'Anotar {title}, {when}', ru: 'Записать {title}, {when}', vi: 'Ghi {title}, {when}', ja: '予定に追加：{title}、{when}', de: 'Termin {title}, {when}', it: 'Segnare {title}, {when}' },
  kList: { es: 'Agregar {item} a {list}', en: 'Add {item} to {list}', fr: 'Ajouter {item} à {list}', pt: 'Adicionar {item} a {list}', ru: 'Добавить {item} в {list}', vi: 'Thêm {item} vào {list}', ja: '{list}に{item}を追加', de: '{item} zu {list} hinzufügen', it: 'Aggiungere {item} a {list}' },
  kMsg: { es: 'Mensaje a {to}: «{text}» (te lo pregunto aparte)', en: 'Message to {to}: “{text}” (I’ll ask you separately)', fr: 'Message à {to} : « {text} » (je te le demande à part)', pt: 'Mensagem para {to}: “{text}” (pergunto à parte)', ru: 'Сообщение {to}: «{text}» (спрошу отдельно)', vi: 'Tin nhắn cho {to}: «{text}» (mình sẽ hỏi riêng)', ja: '{to}へのメッセージ：「{text}」（別で確認するね）', de: 'Nachricht an {to}: „{text}“ (ich frage separat nach)', it: 'Messaggio a {to}: «{text}» (te lo chiedo a parte)' },
  when: { es: '{day} a las {time}', en: '{day} at {time}', fr: '{day} à {time}', pt: '{day} às {time}', ru: '{day} в {time}', vi: '{day} lúc {time}', ja: '{day} {time}', de: '{day} um {time}', it: '{day} alle {time}' },
  ask: { es: '¿Lo hago? (sí / no / quita el 2)', en: 'Shall I do it? (yes / no / drop 2)', fr: 'Je le fais ? (oui / non / enlève le 2)', pt: 'Eu faço? (sim / não / tira o 2)', ru: 'Делаю? (да / нет / убери 2)', vi: 'Mình làm nhé? (có / không / bỏ số 2)', ja: 'やっていい？（はい／いいえ／2を外して）', de: 'Soll ich? (ja / nein / 2 weglassen)', it: 'Lo faccio? (sì / no / togli il 2)' },
  speech: { es: 'Tengo {n} cosas para {day}. ¿Lo hago?', en: 'I have {n} things for {day}. Shall I do them?', fr: 'J’ai {n} choses pour {day}. Je les fais ?', pt: 'Tenho {n} coisas para {day}. Eu faço?', ru: 'Для {day} есть дела: {n}. Делаю?', vi: 'Có {n} việc cho {day}. Mình làm nhé?', ja: '{day}の準備が{n}件あるよ。やっていい？', de: 'Ich habe {n} Dinge für {day}. Soll ich?', it: 'Ho {n} cose per {day}. Le faccio?' },
  cancel: { es: 'Vale, no hago nada.', en: 'Okay, I won’t do anything.', fr: 'D’accord, je ne fais rien.', pt: 'Tudo bem, não faço nada.', ru: 'Хорошо, ничего не делаю.', vi: 'Được, mình không làm gì cả.', ja: 'わかった、何もしないね。', de: 'Okay, ich mache nichts.', it: 'Va bene, non faccio niente.' },
  empty: { es: 'Para {day} no veo nada que preparar.', en: 'For {day} I see nothing to prepare.', fr: 'Pour {day}, je ne vois rien à préparer.', pt: 'Para {day} não vejo nada para preparar.', ru: 'На {day} нечего готовить.', vi: 'Cho {day} mình không thấy gì cần chuẩn bị.', ja: '{day}は準備するものがないよ。', de: 'Für {day} sehe ich nichts vorzubereiten.', it: 'Per {day} non vedo niente da preparare.' },
  running: { es: 'Voy con tu {day}.', en: 'On it: getting your {day} ready.', fr: 'C’est parti pour {day}.', pt: 'Bora preparar {day}.', ru: 'Готовлю {day}.', vi: 'Mình chuẩn bị {day} nhé.', ja: '{day}の準備を始めるね。', de: 'Ich bereite {day} vor.', it: 'Preparo {day}.' },
  busy: { es: 'Ya estoy con otro encargo. Dime «para» si quieres que pare.', en: 'I’m already on another errand. Say “stop” if you want me to stop.', fr: 'Je suis déjà sur un autre encargo. Dis « arrête » si tu veux que j’arrête.', pt: 'Já estou com outro encargo. Diga “para” se quiser que eu pare.', ru: 'Я уже занята другим делом. Скажи «стоп», если надо остановиться.', vi: 'Mình đang làm việc khác. Nói «dừng» nếu muốn mình dừng.', ja: '今ほかの用事中だよ。止めてほしいなら「止めて」と言ってね。', de: 'Ich bin schon bei einem anderen Auftrag. Sag „stopp“, wenn ich aufhören soll.', it: 'Sto già facendo un’altra cosa. Dì «basta» se vuoi che mi fermi.' },
  stop: { es: 'Paré. Lo que ya hice se queda.', en: 'Stopped. What I already did stays.', fr: 'J’ai arrêté. Ce qui est déjà fait reste.', pt: 'Parei. O que já fiz fica.', ru: 'Остановилась. Сделанное остаётся.', vi: 'Mình dừng rồi. Những gì đã làm vẫn giữ nguyên.', ja: '止めたよ。もうやったぶんはそのままだよ。', de: 'Gestoppt. Was schon erledigt ist, bleibt.', it: 'Fermato. Quello che ho già fatto resta.' },
  done: { es: 'Listo: hice {n} cosas para {day}.', en: 'Done: I did {n} things for {day}.', fr: 'C’est fait : {n} choses pour {day}.', pt: 'Pronto: fiz {n} coisas para {day}.', ru: 'Готово: {n} дел на {day}.', vi: 'Xong: {n} việc cho {day}.', ja: '{day}の準備を{n}件やったよ。', de: 'Fertig: {n} Dinge für {day}.', it: 'Fatto: {n} cose per {day}.' },
  partial: { es: 'Hice {ok} de {n}. No pude con: {fails}.', en: 'I did {ok} of {n}. I couldn’t do: {fails}.', fr: 'J’ai fait {ok} sur {n}. Je n’ai pas pu : {fails}.', pt: 'Fiz {ok} de {n}. Não consegui: {fails}.', ru: 'Сделано {ok} из {n}. Не вышло: {fails}.', vi: 'Mình làm được {ok}/{n}. Không làm được: {fails}.', ja: '{n}件中{ok}件やったよ。できなかったのは：{fails}', de: '{ok} von {n} erledigt. Nicht geklappt: {fails}.', it: 'Ne ho fatti {ok} su {n}. Non ci sono riuscita: {fails}.' },
  alarmKeep: { es: 'La alarma no la puedo quitar desde aquí: si la quieres borrar, hazlo en tu app de reloj.', en: 'I can’t remove the alarm from here: to delete it, use your clock app.', fr: 'Je ne peux pas retirer le réveil d’ici : pour le supprimer, utilise ton application horloge.', pt: 'Não consigo tirar o alarme daqui: para apagar, use o app de relógio.', ru: 'Будильник отсюда не отменить: удали его в приложении «Часы».', vi: 'Mình không gỡ được báo thức từ đây: hãy xóa trong ứng dụng đồng hồ.', ja: 'アラームはここからは取り消せないよ。消すなら時計アプリでね。', de: 'Den Wecker kann ich von hier nicht entfernen: in deiner Uhr-App löschen.', it: 'La sveglia non posso toglierla da qui: eliminala dall’app orologio.' },
  confirmAsk: { es: '¿Preparo el mensaje a {to}?', en: 'Shall I prepare the message to {to}?', fr: 'Je prépare le message pour {to} ?', pt: 'Preparo a mensagem para {to}?', ru: 'Подготовить сообщение: {to}?', vi: 'Mình soạn tin nhắn cho {to} nhé?', ja: '{to}へのメッセージを用意する？', de: 'Soll ich die Nachricht an {to} vorbereiten?', it: 'Preparo il messaggio per {to}?' },
  confirmLeft: { es: 'Te quedan {n} mensajes: pídemelos aparte.', en: '{n} messages are left: ask me for them one by one.', fr: 'Il reste {n} messages : demande-les-moi un par un.', pt: 'Ficam {n} mensagens: me peça uma por uma.', ru: 'Осталось сообщений: {n}. Попроси их по одному.', vi: 'Còn {n} tin nhắn: nhờ mình từng cái một.', ja: 'あと{n}件のメッセージは、ひとつずつ頼んでね。', de: 'Es bleiben {n} Nachrichten: bitte mich einzeln darum.', it: 'Ne restano {n}: chiedimeli uno alla volta.' },
  stepFail: { es: 'No pude: {step}.', en: 'I couldn’t: {step}.', fr: 'Je n’ai pas pu : {step}.', pt: 'Não consegui: {step}.', ru: 'Не вышло: {step}.', vi: 'Mình không làm được: {step}.', ja: 'できなかった：{step}', de: 'Nicht geklappt: {step}.', it: 'Non ci sono riuscita: {step}.' },
  umbrella: { es: 'llevar paraguas', en: 'take an umbrella', fr: 'prendre un parapluie', pt: 'levar guarda-chuva', ru: 'взять зонт', vi: 'mang dù theo', ja: '傘を持っていく', de: 'Regenschirm mitnehmen', it: 'prendere l’ombrello' },
  gatherFail: { es: 'No pude juntar tu día ahora. Inténtalo otra vez.', en: 'I couldn’t gather your day right now. Try again.', fr: 'Je n’ai pas pu rassembler ta journée maintenant. Réessaie.', pt: 'Não consegui juntar o seu dia agora. Tente de novo.', ru: 'Сейчас не получилось собрать твой день. Попробуй ещё раз.', vi: 'Lúc này mình chưa gom được ngày của bạn. Thử lại nhé.', ja: '今は一日の予定をまとめられなかったよ。もう一度試してね。', de: 'Ich konnte deinen Tag gerade nicht zusammenstellen. Versuch es nochmal.', it: 'Non sono riuscita a raccogliere la tua giornata. Riprova.' },
  pay: { es: 'pagar {name}', en: 'pay {name}', fr: 'payer {name}', pt: 'pagar {name}', ru: 'оплатить {name}', vi: 'thanh toán {name}', ja: '{name}を支払う', de: '{name} bezahlen', it: 'pagare {name}' },
};

// los comandos que entienden sus analizadores (los que va a decir por dentro; el usuario no los ve)
const CMD = {
  es: { alarm: 'pon una alarma a las {time}', rem: 'recuérdame {text} {day} a las {time}', agenda: 'ponme {title} {day} a las {time}', list: 'agrega {item} al {list}', msg: 'dile a {to} que {text}', list_name: 'súper' },
  en: { alarm: 'set an alarm for {time}', rem: 'remind me to {text} {day} at {time}', agenda: 'add {title} {day} at {time}', list: 'add {item} to {list}', msg: 'tell {to} that {text}', list_name: 'shopping' },
  fr: { alarm: 'mets un réveil à {time}', rem: 'rappelle-moi de {text} {day} à {time}', agenda: 'ajoute {title} {day} à {time}', list: 'ajoute {item} à la liste {list}', msg: 'dis à {to} que {text}', list_name: 'courses' },
  pt: { alarm: 'põe um alarme às {time}', rem: 'me lembra de {text} {day} {time}', agenda: 'anota {title} {day} {time}', list: 'adiciona {item} à lista {list}', msg: 'escreve para {to} que {text}', list_name: 'mercado' },
  ru: { alarm: 'поставь будильник на {time}', rem: 'напомни {text} {day} в {time}', agenda: 'запиши {title} {day} в {time}', list: 'добавь {item} в список {list}', msg: 'скажи {to} что {text}', list_name: 'продукты' },
  vi: { alarm: 'đặt báo thức lúc {time}', rem: 'nhắc tôi {text} {day} lúc {time}', agenda: 'ghi {title} {day} lúc {time}', list: 'thêm {item} vào danh sách {list}', msg: 'text {to}: {text}', list_name: 'đi chợ' },
  ja: { alarm: 'アラーム {time}', rem: 'リマインド {text} {day} {time}', agenda: '追加 {title} {day} {time}', list: '{item}を{list}リストに追加', msg: 'text {to}: {text}', list_name: '買い物' },
  de: { alarm: 'stell einen Wecker auf {time}', rem: 'erinnere mich {text} {day} um {time}', agenda: 'add {title} {day} um {time}', list: 'füge {item} zur Liste {list} hinzu', msg: 'text {to}: {text}', list_name: 'Einkauf' },
  it: { alarm: 'metti una sveglia alle {time}', rem: 'ricordami {text} {day} {time}', agenda: 'aggiungi {title} {day} {time}', list: 'aggiungi {item} alla lista {list}', msg: 'manda a {to}: {text}', list_name: 'spesa' },
};
// los días que dice cada idioma en un comando (hoy, mañana, pasado mañana)
const dayWord = (lang, offset) => W[offset === 0 ? 'dayToday' : offset === 1 ? 'dayTomorrow' : 'dayAfter'][lang];

const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const L = (lang) => { const c = String(lang || '').slice(0, 2).toLowerCase(); return LANGS.includes(c) ? c : 'en'; };
const T = (key, lang, vars = {}) => fill((W[key][L(lang)] ?? W[key].en), vars);
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
export const tr = (key, lang, vars) => T(key, lang, vars);

/** Un paso como texto de comando: lo que routineStep entiende (listen.js) en ese idioma. */
export function cmdFor(st, lang = 'en', now = Date.now()) {
  const C = CMD[L(lang)];
  const offset = st.day == null ? 0 : offsetOf(st.day, now);
  switch (st.kind) {
    case 'alarm': return fill(C.alarm, { time: st.time });
    case 'reminder': // siempre con su día: sin él, algunos idiomas dejan la preposición de la hora en el texto
      return fill(C.rem, { text: st.text, day: st.day == null ? '' : dayWord(L(lang), offset), time: st.time });
    case 'agenda_add': return fill(C.agenda, { title: st.title, day: dayWord(L(lang), offset), time: st.time });
    case 'list_add': return fill(C.list, { item: st.item, list: st.list || C.list_name });
    case 'message': return fill(C.msg, { to: st.to, text: st.text });
    default: return '';
  }
}

/** Como dice ella el día: «hoy», «mañana», «pasado mañana», o la fecha con el día de la semana. */
export function dayName(lang, day, now = Date.now(), locale) {
  const off = Math.round((startOfDay(day) - startOfDay(now)) / DAY_MS);
  if (off >= 0 && off <= 2) return dayWord(L(lang), off);
  try { return new Intl.DateTimeFormat(locale || L(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(day)); }
  catch { return new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(day)); }
}

/** El plan de un día, sin hablar: junta lo que ve (agenda, lluvia, pagos, hábitos) y los pasos del catálogo (máx. 5). */
export function buildErrand({ now = Date.now(), day = wantDay('', now), events = [], reminders = [], bills = [], habitsOpen = 0, rain = null, lang = 'en', extra = [] } = {}) {
  const d0 = startOfDay(day);
  const d1 = addDays(d0, 1);
  const today = d0 === startOfDay(now);
  const dayEvs = (Array.isArray(events) ? events : [])
    .filter((e) => e && Number.isFinite(e.at) && e.at < d1 && (Number.isFinite(e.end) ? e.end : e.at + MIN) > d0)
    .sort((a, b) => a.at - b.at);
  const timed = dayEvs.filter((e) => !e.allDay);
  const firstEvent = timed[0] ? { title: String(timed[0].title || ''), at: timed[0].at } : null;
  const rainFact = rain && Number.isFinite(Number(rain.p)) ? { p: Math.round(Number(rain.p)), max: Math.round(Number(rain.max ?? 0)), min: Math.round(Number(rain.min ?? 0)) } : null;
  const billsDue = (Array.isArray(bills) ? bills : [])
    .filter((b) => b && Number.isFinite(b.due) && b.due >= d0 && b.due <= addDays(d0, 2))
    .sort((a, b) => a.due - b.due)
    .map((b) => ({ name: String(b.name || ''), left: Math.round((startOfDay(b.due) - d0) / DAY_MS) }));
  const facts = {
    eventsCount: dayEvs.length, firstEvent, rain: rainFact, billsDue, habitsOpen: Math.max(0, Math.round(Number(habitsOpen) || 0)),
  };

  const steps = [];
  const passed = (min) => today && atMin(d0, min) <= now;
  // la alarma: 90 min antes de la primera cita, al cuarto de hora, entre 04:30 y 10:00
  if (firstEvent) {
    const m = Math.min(600, Math.max(270, Math.round((minuteOf(firstEvent.at) - 90) / 5) * 5));
    if (!passed(m)) steps.push(step('alarm', { time: hhmm(m), day: d0 }));
  }
  // el paraguas: si llueve (50 % o más), a las 07:00 o dos horas antes de la primera cita si es antes
  if (rainFact && rainFact.p >= 50) {
    const m = Math.max(0, Math.min(420, firstEvent ? minuteOf(firstEvent.at) - 120 : 420));
    if (!passed(m)) steps.push(step('reminder', { text: T('umbrella', lang), day: d0, time: hhmm(m) }));
  }
  // un recordatorio por pago que vence en los próximos tres días (máx. 3), a las 09:00 del día; nunca pagar
  const rem = Array.isArray(reminders) ? reminders : [];
  let bills3 = 0;
  for (const b of billsDue) {
    if (bills3 >= 3) break;
    const due = addDays(d0, b.left);
    const text = T('pay', lang, { name: b.name });
    const dupe = rem.some((r) => r && fold(r.text) === fold(text) && startOfDay(Number(r.at) || 0) === due);
    if (!b.name || dupe || (due === startOfDay(now) && atMin(due, 540) <= now)) continue;
    steps.push(step('reminder', { text, day: due, time: '09:00' }));
    bills3++;
  }
  // los que escribe la IA (extra, ya validados por parseAi) van detrás; los que envían, al final de todo
  for (const x of Array.isArray(extra) ? extra : []) if (x && Object.prototype.hasOwnProperty.call(STEP_KINDS, x.kind)) steps.push(step(x.kind, x));
  const ordered = [...steps.filter((s) => s.risk !== 'confirm'), ...steps.filter((s) => s.risk === 'confirm')];
  const out = ordered.slice(0, STEP_MAX);
  const hasFacts = facts.eventsCount > 0 || !!rainFact || billsDue.length > 0 || facts.habitsOpen > 0;
  return { day: d0, facts, steps: out, empty: out.length === 0 && !hasFacts };
}

// ---------- lo que dice ----------
const when = (lang, dayMs, time, now, locale) => T('when', lang, { day: dayName(lang, dayMs, now, locale), time });

/** Lo que propone: lo que vio, los pasos numerados y «¿Lo hago?». Máximo 12 líneas. `e.plan` es el texto de la agenda del día (si hay). */
export function proposalLines(lang, locale, e, now = Date.now()) {
  const f = e.facts || {};
  const dayTxt = dayName(lang, e.day, now, locale);
  const seen = [T('head', lang, { day: dayTxt })];
  if (f.eventsCount > 0) seen.push(T('evSome', lang, { n: f.eventsCount }));
  else seen.push(T('evNone', lang, { day: dayTxt }));
  if (f.firstEvent) seen.push(T('first', lang, { title: f.firstEvent.title, time: hhmm(minuteOf(f.firstEvent.at)) }));
  if (f.rain) seen.push(T('rain', lang, f.rain));
  if (f.billsDue && f.billsDue.length) seen.push(T('bills', lang, { names: f.billsDue.map((b) => b.name).join(', ') }));
  if (f.habitsOpen) seen.push(T('habits', lang, { n: f.habitsOpen }));
  if (Array.isArray(e.plan) && e.plan.length) seen.push(...e.plan.slice(0, 4));
  const steps = Array.isArray(e.steps) ? e.steps : [];
  // hasta 12 líneas en total: lo que vio se recorta antes que los pasos y la pregunta
  const room = 12 - (steps.length ? steps.length + 3 : 2);
  const head = seen.slice(0, Math.max(1, room));
  if (!steps.length) return [...head, T('noSteps', lang)].join('\n');
  const numbered = steps.map((s, i) => `${i + 1}. ${stepLine(s, lang, now, locale)}`);
  return [...head, T('propose', lang), ...numbered, T('ask', lang)].join('\n');
}

/** Un paso en palabras: «Recordatorio: llevar paraguas, mañana a las 07:00». */
export function stepLine(s, lang, now = Date.now(), locale) {
  const time = s.time;
  switch (s.kind) {
    case 'alarm': return T('kAlarm', lang, { time });
    case 'reminder': return T('kRem', lang, { text: s.text, when: when(lang, s.day, time, now, locale) });
    case 'agenda_add': return T('kAgenda', lang, { title: s.title, when: when(lang, s.day, time, now, locale) });
    case 'list_add': return T('kList', lang, { item: s.item, list: s.list });
    case 'message': return T('kMsg', lang, { to: s.to, text: s.text });
    default: return '';
  }
}

/** Lo que dice en voz: cuántas cosas y «¿Lo hago?». */
export function proposalSpeech(lang, locale, e, now = Date.now()) {
  return T('speech', lang, { n: (e.steps || []).length, day: dayName(lang, e.day, now, locale) });
}

export const doneLine = (lang, e, n, now = Date.now(), alarmStays = false) => {
  const s = T('done', lang, { n, day: dayName(lang, e.day, now) });
  return alarmStays ? `${s} ${T('alarmKeep', lang)}` : s;
};
export const cancelLine = (lang) => T('cancel', lang);
export const emptyLine = (lang, e, now = Date.now(), locale) => T('empty', lang, { day: dayName(lang, e.day, now, locale) });
export const partialLine = (lang, ok, n, fails) => T('partial', lang, { ok, n, fails: fails.join(', ') });
export const stopLine = (lang) => T('stop', lang);
export const busyLine = (lang) => T('busy', lang);
export const runningLine = (lang, e, now = Date.now(), locale) => T('running', lang, { day: dayName(lang, e.day, now, locale) });
export const confirmAskLine = (lang, to) => T('confirmAsk', lang, { to });
export const confirmLeftLine = (lang, n) => T('confirmLeft', lang, { n });
export const alarmKeepLine = (lang) => T('alarmKeep', lang);
export const gatherFailLine = (lang) => T('gatherFail', lang);
export const stepFailLine = (lang, step) => T('stepFail', lang, { step });

// ---------- «sí», «no», «quita el 2», «solo la alarma» ----------
const DROP = /(?:quit|saca|omite|sin |enlev|retir|sans|tira|retira|sem |ohne|weg|togli|rimuov|убер|без |bo |bỏ|bỏ qua|削除|外して|抜いて|なし|nicht)/u;
const ONLY = /(?:solo|solamente|only|just|seulement|apenas|somente|tylko|nur|только|chỉ|だけ)/u;
const KIND_WORD = {
  alarm: /alarm|despert|reveil|wecker|sveglia|будильник|bao thuc|アラーム|目覚/u,
  reminder: /recordator|reminder|rappel|lembrete|erinner|promemoria|напомин|nhac|リマインド/u,
  agenda_add: /agenda|cita|calendar|calendrier|rendez|compromis|termin|appunt|встреч|lich|予定|lịch|kalender/u,
  list_add: /lista|list|liste|спис|danh sach|リスト|compra|courses/u,
  message: /mensaj|message|mensagem|nachricht|messaggio|сообщ|tin nhan|メッセージ|texto/u,
};

/** { kind:'yes'|'no'|'drop'|'only'|null, idx[] } (idx: índices de pasos, 0 = el 1). */
export function parseEdit(text, steps = [], lang = 'en') {
  void lang;
  const said = String(text ?? '').trim();
  const yn = yesNo(said);
  if (yn) return { kind: yn, idx: [] };
  const s = fold(said);
  const nums = [...s.matchAll(/\d+/g)].map((m) => Number(m[0]) - 1).filter((i) => i >= 0 && i < steps.length);
  const kinds = steps.map((st, i) => (Object.keys(KIND_WORD).some((k) => st.kind === k && KIND_WORD[k].test(s)) ? i : -1)).filter((i) => i >= 0);
  const idx = [...new Set([...nums, ...kinds])].sort((a, b) => a - b);
  if (!idx.length) return { kind: null, idx: [] };
  if (ONLY.test(s)) return { kind: 'only', idx };
  if (DROP.test(s)) return { kind: 'drop', idx };
  return { kind: null, idx: [] };
}

// ---------- los encargos abiertos: la IA propone, nosotros validamos ----------
/** El mensaje para la IA: solo lo que pidió y el catálogo (nada de agenda, memoria ni contactos). */
export function aiPrompt(request, lang = 'en') {
  const text = String(request ?? '').replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  return [
    `Reply language: ${L(lang)}. Turn the request below into a short plan of at most ${AI_MAX} steps.`,
    'Use ONLY these steps, and reply with a JSON array and nothing else:',
    '{"id":"alarm","time":"HH:MM","day":"today|tomorrow"}',
    '{"id":"reminder","text":"up to 60 characters","time":"HH:MM","day":"today|tomorrow"}',
    '{"id":"agenda_add","title":"up to 60 characters","time":"HH:MM","day":"today|tomorrow"}',
    '{"id":"list_add","list":"name","item":"up to 60 characters"}',
    '{"id":"message","to":"a name","text":"up to 60 characters"}',
    `Request: """${text}"""`,
  ].join('\n');
}

const BAD_TEXT = /https?:|www\.|:\/\/|[\u0000-\u001f\u007f]/u;
const clip = (v, max) => {
  if (typeof v !== 'string' || /[\r\n\u0000-\u001f\u007f]/u.test(v)) return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s && s.length <= max && !BAD_TEXT.test(s) ? s : null;
};
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** La respuesta de la IA como pasos: solo arreglos JSON, ids del catálogo, hora HH:MM, texto corto y sin enlaces. */
export function parseAi(raw, now = Date.now()) {
  let arr;
  try {
    const txt = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    arr = JSON.parse(txt);
  } catch { return []; }
  if (!Array.isArray(arr)) return [];
  const defDay = wantDay('', now);
  const dayOf = (w) => (w === 'today' ? startOfDay(now) : w === 'tomorrow' ? addDays(startOfDay(now), 1) : null);
  const out = [];
  for (const it of arr) {
    if (out.length >= AI_MAX) break;
    if (!it || typeof it !== 'object' || !Object.prototype.hasOwnProperty.call(STEP_KINDS, it.id)) continue;
    const time = typeof it.time === 'string' && HHMM.test(it.time) ? it.time : null;
    const day = it.day === undefined ? defDay : dayOf(it.day);
    if (it.id === 'alarm' && time) out.push(step('alarm', { time, day }));
    else if (it.id === 'reminder') {
      const text = clip(it.text, 60);
      if (text && time && day != null) out.push(step('reminder', { text, time, day }));
    } else if (it.id === 'agenda_add') {
      const title = clip(it.title, 60);
      if (title && time && day != null) out.push(step('agenda_add', { title, time, day }));
    } else if (it.id === 'list_add') {
      const list = clip(it.list, 40), item = clip(it.item, 60);
      if (list && item) out.push(step('list_add', { list, item }));
    } else if (it.id === 'message') {
      const to = clip(it.to, 40), text = clip(it.text, 60);
      if (to && text) out.push(step('message', { to, text })); // risk 'confirm', siempre
    }
  }
  return out;
}
