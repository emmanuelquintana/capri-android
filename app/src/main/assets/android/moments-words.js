// Momentos y recuerdos (1.18): her words for your special dates and your album, in the 9 languages, understood HERE with
// patterns (never the AI). Pure, no window, so it runs in Node too (tools/tests/moments-words.test.mjs). The birthday itself
// is birthday.js's («mi cumpleaños es el 3 de mayo» is NOT a special date here); the day and month are read by its parseBirthday.
//   parse(text, book, lang):  null | { kind:'date.add', name, m, d, y? }
//                                  | { kind:'memory.add', title }            (title '' when nothing was said)
//                                  | { kind:'anniv.ask' } | { kind:'album.open' }
//                                  | { kind:'date.remove', id (null when none matches), name }
//   words(lang):              her words in that language (es when the language is not one of the 9)
//   line*(lang, …):           her lines (bubbles and chat answers; never spoken: they are not in her recordings)

import { parseBirthday } from './birthday.js';
import { MAX_DATES, MAX_NAME } from './moments-core.js';

const LANG_LIST = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const MONTHS = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  vi: ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12'],
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};

// her lines per language: {name}, {n}, {d}, {month}, {title} are filled in; «{date}» is a day written her way
export const T = {
  es: {
    date: 'el {d} de {month}', saved: 'Listo, guardé «{name}» {date}. Lo celebro cada año, choom.', noName: 'No la guardé: dime cómo se llama y qué día es.', bad: 'Ese día no existe en el calendario.', dup: 'Ya tienes «{name}» en tus fechas.', full: 'Ya tienes {n} fechas guardadas, el máximo. Quita una para añadir otra.',
    removed: 'Listo, quité «{name}» de tus fechas.', notFound: 'No encuentro esa fecha en tu lista.',
    memSaved: 'Guardado en tu álbum: «{title}».', memNone: 'No guardé nada: dime qué momento quieres guardar.', memFull: 'Tu álbum está lleno. Quita un recuerdo para guardar otro.',
    days: 'Llevamos {n} días juntas.', annivDate: 'Nuestro aniversario es {date}.', albumOpen: 'Aquí tienes tu álbum.',
    celebDate: '¡Hoy es {name}, choom!', celebYears: '¡Hoy es {name}, {n} años!', celebAnniv: '¡{n} años juntas, choom!', celebMilestone: '¡{n} días juntas! Eso ya es mucho.',
    soonDate: 'Mañana es {name}. Ya lo tengo anotado.', soonAnniv: 'Mañana cumplimos {n} años juntas.',
    titleAnniv: 'Aniversario con Capri · {n} años', titleMilestone: '{n} días juntas', titleBirthday: 'Tu cumpleaños', titleDate: '{name}',
  },
  en: {
    date: '{month} {d}', saved: 'Done, I saved “{name}” on {date}. I’ll celebrate it every year, choom.', noName: 'I didn’t save it: tell me the name and the day.', bad: 'That day doesn’t exist on the calendar.', dup: 'You already have “{name}” in your dates.', full: 'You already have {n} dates saved, the maximum. Remove one to add another.',
    removed: 'Done, I removed “{name}” from your dates.', notFound: 'I can’t find that date on your list.',
    memSaved: 'Saved in your album: “{title}”.', memNone: 'I didn’t save anything: tell me which moment to keep.', memFull: 'Your album is full. Remove a memory to save another.',
    days: 'We have been together {n} days.', annivDate: 'Our anniversary is on {date}.', albumOpen: 'Here is your album.',
    celebDate: 'Today is {name}, choom!', celebYears: 'Today is {name}, {n} years!', celebAnniv: '{n} years together, choom!', celebMilestone: '{n} days together! That’s a lot.',
    soonDate: '{name} is tomorrow. I have it noted.', soonAnniv: 'Tomorrow we turn {n} years together.',
    titleAnniv: 'Anniversary with Capri · {n} years', titleMilestone: '{n} days together', titleBirthday: 'Your birthday', titleDate: '{name}',
  },
  fr: {
    date: 'le {d} {month}', saved: 'C’est fait, j’ai noté « {name} » {date}. Je le fêterai chaque année, choom.', noName: 'Je ne l’ai pas gardée : dis-moi le nom et le jour.', bad: 'Ce jour n’existe pas dans le calendrier.', dup: 'Tu as déjà « {name} » dans tes dates.', full: 'Tu as déjà {n} dates, le maximum. Supprimes-en une pour en ajouter une autre.',
    removed: 'C’est fait, j’ai retiré « {name} » de tes dates.', notFound: 'Je ne trouve pas cette date dans ta liste.',
    memSaved: 'Gardé dans ton album : « {title} ».', memNone: 'Je n’ai rien gardé : dis-moi quel moment garder.', memFull: 'Ton album est plein. Supprime un souvenir pour en garder un autre.',
    days: 'Ça fait {n} jours qu’on est ensemble.', annivDate: 'Notre anniversaire, c’est {date}.', albumOpen: 'Voilà ton album.',
    celebDate: 'Aujourd’hui c’est {name}, choom !', celebYears: 'Aujourd’hui c’est {name}, {n} ans !', celebAnniv: '{n} ans ensemble, choom !', celebMilestone: '{n} jours ensemble ! C’est beaucoup.',
    soonDate: 'Demain c’est {name}. Je l’ai noté.', soonAnniv: 'Demain, ça fait {n} ans qu’on est ensemble.',
    titleAnniv: 'Anniversaire avec Capri · {n} ans', titleMilestone: '{n} jours ensemble', titleBirthday: 'Ton anniversaire', titleDate: '{name}',
  },
  pt: {
    date: 'dia {d} de {month}', saved: 'Pronto, guardei «{name}» no {date}. Eu comemoro todo ano, choom.', noName: 'Não guardei: me diga o nome e o dia.', bad: 'Esse dia não existe no calendário.', dup: 'Você já tem «{name}» nas suas datas.', full: 'Você já tem {n} datas guardadas, o máximo. Tire uma para adicionar outra.',
    removed: 'Pronto, tirei «{name}» das suas datas.', notFound: 'Não encontro essa data na sua lista.',
    memSaved: 'Guardado no seu álbum: «{title}».', memNone: 'Não guardei nada: diga qual momento quer guardar.', memFull: 'Seu álbum está cheio. Tire uma lembrança para guardar outra.',
    days: 'Estamos juntas há {n} dias.', annivDate: 'Nosso aniversário é no {date}.', albumOpen: 'Aqui está o seu álbum.',
    celebDate: 'Hoje é {name}, choom!', celebYears: 'Hoje é {name}, {n} anos!', celebAnniv: '{n} anos juntas, choom!', celebMilestone: '{n} dias juntas! Isso já é muito.',
    soonDate: 'Amanhã é {name}. Já anotei.', soonAnniv: 'Amanhã fazemos {n} anos juntas.',
    titleAnniv: 'Aniversário com a Capri · {n} anos', titleMilestone: '{n} dias juntas', titleBirthday: 'Seu aniversário', titleDate: '{name}',
  },
  ru: {
    date: '{d} {month}', saved: 'Готово, записала «{name}» на {date}. Буду отмечать каждый год, чум.', noName: 'Не записала: скажи название и день.', bad: 'Такого дня в календаре нет.', dup: '«{name}» уже есть в твоих датах.', full: 'Уже сохранено {n} дат, это максимум. Удали одну, чтобы добавить другую.',
    removed: 'Готово, убрала «{name}» из твоих дат.', notFound: 'Не нахожу эту дату в списке.',
    memSaved: 'Сохранила в альбом: «{title}».', memNone: 'Ничего не сохранила: скажи, какой момент сохранить.', memFull: 'Альбом полон. Удали одно воспоминание, чтобы сохранить другое.',
    days: 'Мы вместе {n} дн.', annivDate: 'Наша годовщина — {date}.', albumOpen: 'Вот твой альбом.',
    celebDate: 'Сегодня {name}, чум!', celebYears: 'Сегодня {name}, {n} лет!', celebAnniv: '{n} лет вместе, чум!', celebMilestone: '{n} дней вместе! Это уже много.',
    soonDate: 'Завтра {name}. Я записала.', soonAnniv: 'Завтра нам {n} лет вместе.',
    titleAnniv: 'Годовщина с Capri · {n} лет', titleMilestone: '{n} дней вместе', titleBirthday: 'Твой день рождения', titleDate: '{name}',
  },
  vi: {
    date: 'ngày {d} {month}', saved: 'Xong, mình đã lưu «{name}» vào {date}. Năm nào mình cũng kỷ niệm, choom nhé.', noName: 'Mình chưa lưu: cho mình biết tên và ngày.', bad: 'Ngày đó không có trong lịch.', dup: 'Bạn đã có «{name}» trong các ngày đặc biệt.', full: 'Bạn đã lưu {n} ngày, tối đa rồi. Xoá một ngày để thêm ngày khác.',
    removed: 'Xong, mình đã bỏ «{name}» khỏi các ngày của bạn.', notFound: 'Mình không thấy ngày đó trong danh sách.',
    memSaved: 'Đã lưu vào album: «{title}».', memNone: 'Mình chưa lưu gì: cho mình biết khoảnh khắc nào.', memFull: 'Album đã đầy. Xoá một kỷ niệm để lưu cái khác.',
    days: 'Chúng mình đã bên nhau {n} ngày.', annivDate: 'Kỷ niệm của chúng mình là {date}.', albumOpen: 'Đây là album của bạn.',
    celebDate: 'Hôm nay là {name}, choom!', celebYears: 'Hôm nay là {name}, {n} năm!', celebAnniv: '{n} năm bên nhau, choom!', celebMilestone: '{n} ngày bên nhau! Nhiều đấy.',
    soonDate: 'Ngày mai là {name}. Mình ghi lại rồi.', soonAnniv: 'Ngày mai là {n} năm chúng mình bên nhau.',
    titleAnniv: 'Kỷ niệm với Capri · {n} năm', titleMilestone: '{n} ngày bên nhau', titleBirthday: 'Sinh nhật của bạn', titleDate: '{name}',
  },
  ja: {
    date: '{month}{d}日', saved: 'メモしたよ。「{name}」は{date}ね。毎年お祝いするね、チューム。', noName: '保存できなかったよ。名前と日にちを教えてね。', bad: 'その日はカレンダーにないよ。', dup: '「{name}」はもう特別な日にあるよ。', full: '特別な日が上限の{n}個になってるよ。ひとつ消せば追加できるよ。',
    removed: '「{name}」を特別な日から外したよ。', notFound: 'その日はリストに見つからないよ。',
    memSaved: 'アルバムに保存したよ：「{title}」。', memNone: '何も保存しなかったよ。どの瞬間を残すか教えてね。', memFull: 'アルバムがいっぱいだよ。思い出をひとつ消せば保存できるよ。',
    days: '一緒にいるのは{n}日目だね。', annivDate: '記念日は{date}だよ。', albumOpen: 'アルバムを開いたよ。',
    celebDate: '今日は{name}だよ、チューム！', celebYears: '今日は{name}、{n}年目だね！', celebAnniv: '一緒にいて{n}年だね、チューム！', celebMilestone: '一緒にいて{n}日！すごいね。',
    soonDate: '明日は{name}だよ。メモしておいたね。', soonAnniv: '明日で一緒にいて{n}年だよ。',
    titleAnniv: 'Capriとの記念日 · {n}年', titleMilestone: '一緒に{n}日', titleBirthday: 'あなたの誕生日', titleDate: '{name}',
  },
  de: {
    date: 'am {d}. {month}', saved: 'Fertig, ich habe „{name}“ {date} gespeichert. Ich feiere es jedes Jahr, Choom.', noName: 'Nicht gespeichert: sag mir den Namen und den Tag.', bad: 'Diesen Tag gibt es im Kalender nicht.', dup: 'Du hast „{name}“ schon in deinen Daten.', full: 'Du hast schon {n} Daten gespeichert, das Maximum. Entfern eins, um ein neues hinzuzufügen.',
    removed: 'Fertig, ich habe „{name}“ aus deinen Daten entfernt.', notFound: 'Dieses Datum finde ich nicht in deiner Liste.',
    memSaved: 'In deinem Album gespeichert: „{title}“.', memNone: 'Ich habe nichts gespeichert: sag mir, welchen Moment.', memFull: 'Dein Album ist voll. Entfern eine Erinnerung, um eine andere zu speichern.',
    days: 'Wir sind seit {n} Tagen zusammen.', annivDate: 'Unser Jahrestag ist {date}.', albumOpen: 'Hier ist dein Album.',
    celebDate: 'Heute ist {name}, Choom!', celebYears: 'Heute ist {name}, {n} Jahre!', celebAnniv: '{n} Jahre zusammen, Choom!', celebMilestone: '{n} Tage zusammen! Das ist viel.',
    soonDate: 'Morgen ist {name}. Ich habe es mir notiert.', soonAnniv: 'Morgen sind wir {n} Jahre zusammen.',
    titleAnniv: 'Jahrestag mit Capri · {n} Jahre', titleMilestone: '{n} Tage zusammen', titleBirthday: 'Dein Geburtstag', titleDate: '{name}',
  },
  it: {
    date: 'il {d} {month}', saved: 'Fatto, ho segnato «{name}» {date}. Lo festeggerò ogni anno, choom.', noName: 'Non l’ho salvata: dimmi il nome e il giorno.', bad: 'Quel giorno non esiste nel calendario.', dup: 'Hai già «{name}» tra le tue date.', full: 'Hai già {n} date salvate, il massimo. Togline una per aggiungerne un’altra.',
    removed: 'Fatto, ho tolto «{name}» dalle tue date.', notFound: 'Non trovo quella data nella tua lista.',
    memSaved: 'Salvato nel tuo album: «{title}».', memNone: 'Non ho salvato nulla: dimmi quale momento.', memFull: 'Il tuo album è pieno. Togli un ricordo per salvarne un altro.',
    days: 'Siamo insieme da {n} giorni.', annivDate: 'Il nostro anniversario è {date}.', albumOpen: 'Ecco il tuo album.',
    celebDate: 'Oggi è {name}, choom!', celebYears: 'Oggi è {name}, {n} anni!', celebAnniv: '{n} anni insieme, choom!', celebMilestone: '{n} giorni insieme! È tanto.',
    soonDate: 'Domani è {name}. L’ho segnato.', soonAnniv: 'Domani sono {n} anni che stiamo insieme.',
    titleAnniv: 'Anniversario con Capri · {n} anni', titleMilestone: '{n} giorni insieme', titleBirthday: 'Il tuo compleanno', titleDate: '{name}',
  },
};
/** Her words in a language (es when the language is not one of the 9). */
export function words(lang) {
  const l = String(lang ?? 'es').slice(0, 2).toLowerCase();
  return T[LANG_LIST.includes(l) ? l : 'es'];
}
const langOf = (lang) => (LANG_LIST.includes(String(lang ?? '').slice(0, 2).toLowerCase()) ? String(lang).slice(0, 2).toLowerCase() : 'es');
const ONE_DAY = { 'días': 'día', 'dias': 'dia', 'days': 'day', 'jours': 'jour', 'Tagen': 'Tag', 'giorni': 'giorno' };
const oneDay = (s) => s.replace(/\b1 (días|dias|days|jours|Tagen|giorni)\b/g, (_, w) => `1 ${ONE_DAY[w]}`);
const fill = (tpl, vars) => oneDay(tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + ''));
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------- the words of a sentence (folded: no accents, lower case) ----------
const fold = (s) => String(s ?? '').normalize('NFD').replace(/(?<=[a-zA-Z\u00C0-\u024F\u1E00-\u1EFF])\p{M}+/gu, '').normalize('NFC').replace(/đ/g, 'd').toLowerCase().replace(/[’`´]/g, "'");

const SAVE = new RegExp(String.raw`^(?:capri[ ,]+)?(?:apunt\p{L}*|guard\p{L}*|anot\p{L}*|a[ñn]ad\p{L}*|agreg\p{L}*|registr\p{L}*|pon|save|add|note|remember|write down|put|enregistr\p{L}*|ajout\p{L}*|garde|salv\p{L}*|adicion\p{L}*|запиш\p{L}*|добав\p{L}*|сохрани\p{L}*|запомни\p{L}*|luu|ghi|them|保存|登録|追加|メモ|覚えて|記録|speicher\p{L}*|trag\p{L}*|f[uü]g\p{L}*|merk\p{L}*|notier\p{L}*|aggiungi|annota|segna|salva|ricorda|registra)(?!\p{L})`, 'u');
const DATE_KW = /(?:(?<!\p{L})(?:fecha especial|fechas especiales|special date|date speciale|date sp[ée]ciale|data especial|besonderes datum|ng[àa]y [đd][ăa]c bi[ệe]t|fecha|date|data|datum|aniversari\p{L}*|anniversa\p{L}*|jahrestag|cumplea\p{L}*|cumple|birthday|geburtstag|compleanno|день рождения|годовщина|дата|sinh nh[ậa]t|ky niem|anniversaire)|誕生日|記念日|特別な日|日付)/iu;
const BIRTHDAY_OWN = /(?<!\p{L})(?:mi|my|mon|mein|meu|minha|mio|мой|моё|私の)\s+(?:cumplea\p{L}*|birthday|anniversaire|geburtstag|compleanno|день рождения|誕生日|sinh nh[ậa]t)/iu;
const GENERIC = /^(?:una |un |la |una nueva |nueva |une |un |a |an |the |eine |einen |ein |una |sua |uma |una |una |một |ngày |新しい)?(?:fecha especial|fecha|special date|date speciale|date sp[ée]ciale|data especial|data|datum|besonderes datum|ngày đặc biệt|特別な日|日付)\s*[:,–—-]?\s*/iu;

const ANNIV = /cuando es (?:nuestr[oa] )?aniversario|cuantos dias llevamos|cuanto tiempo llevamos|when is our anniversary|how many days (?:have we been|are we|have we) together|how long (?:have we|are we)(?: been)? together|quand est notre anniversaire|combien de jours (?:on est|nous sommes|ca fait) ensemble|depuis combien de temps (?:on est|nous sommes) ensemble|quando e (?:o )?nosso aniversario|quantos dias (?:estamos|faz que estamos|fazem que estamos) juntas?|quanto tempo (?:estamos|faz que estamos) juntas?|когда (?:у нас )?годовщина|сколько (?:дней|времени) (?:мы )?вместе|khi nao (?:la )?ngay ky niem|bao lau roi chung ta ben nhau|bao nhieu ngay roi|記念日はいつ|何日一緒|wann ist unser jahrestag|wie viele tage sind wir zusammen|wie lange sind wir (?:schon )?zusammen|quando e il nostro anniversario|quanti giorni siamo insieme|da quanto tempo siamo insieme/u;
const ALBUM = /(?<!\p{L})(?:abre|abrir|abra|open|ouvre|ouvrir|apri|offne|открой|mo)\s+(?:(?:el|the|la|der|il|le|das) )?(?:(?:mi|my|mon|mein|meu|minha|mio|mia|мой|моё|мою) )?(?:album|альбом)(?!\p{L})|mis recuerdos|mis fechas especiales|proximas fechas|my memories|my special dates|upcoming dates|mes souvenirs|mes dates speciales|prochaines dates|meus momentos|minhas datas especiais|proximas datas|meine erinnerungen|besondere daten|i miei ricordi|date speciali|мои воспоминания|мои даты|ky niem cua toi|ngay dac biet cua toi|思い出を[見開]|アルバム/u;
const MEM_WORDS = String.raw`momentos?|recuerdos?|moments?|souvenirs?|memoria|memorias|lembrancas?|момент\p{L}*|воспоминани\p{L}*|khoanh khac|ky niem|思い出|ricord[oi]|erinnerung\p{L}*|augenblick\p{L}*`;
const MEM_VERBS = String.raw`guard\p{L}*|recuerd\p{L}*|anot\p{L}*|apunt\p{L}*|save|remember|keep|enregistr\p{L}*|garde|souvien\p{L}*|note|salv\p{L}*|lembr\p{L}*|salva|ricord\p{L}*|conserv\p{L}*|segn\p{L}*|запомни\p{L}*|сохрани\p{L}*|запиши\p{L}*|luu|ghi|nho|保存|覚えて|残して|speicher\p{L}*|merk\p{L}*|bewahr\p{L}*`;
const MEM_RE = new RegExp(String.raw`^(?:capri[ ,]+)?(?:${MEM_VERBS})\s+(?:(?:este|esta|ese|esa|un|una|el|la|this|that|the|a|ce|cet|cette|dieser|diesen|dieses|questo|questa|mot|mon|ma|ein|eine|einen|một|nay|do|này|đó|этот|эта|это)\s+|この|その)?(?:${MEM_WORDS})(?!\p{L})`, 'u');
const MEM_WORD_T = new RegExp(`^(?:${MEM_WORDS})$`, 'u');
const DEL_VERB = /^(?:capri[ ,]+)?(?:quita\p{L}*|borra\p{L}*|elimina\p{L}*|delete|remove|erase|supprim\p{L}*|enl[eè]v\p{L}*|efface\p{L}*|apag\p{L}*|tira|rimuovi|togli|cancella\p{L}*|l[öo]sch\p{L}*|entfern\p{L}*|удал\p{L}*|убер\p{L}*|xo[áa]|b[ỏo]|削除|消して|消す)(?!\p{L})/iu;
const DEL_KW = /(?:(?<!\p{L})(?:fecha|fechas|date|dates|data|datum|дату|дата|ngày|Datum)(?!\p{L})|日付)\s*/iu;
const LEAD_DEL = /^(?:del|de la|de los|de las|de|el|la|los|las|the|of|le|les|der|die|das|il|lo|do|da|dos|das|của|の)\s+/iu;
const LEAD_ART = /^(?:el|la|los|las|the|a|an|le|les|der|die|das|il|lo|gli|un|una|un|une|ein|eine|einen|o|a|os|as|mi|mis|my|mon|ma|mein|meine|meu|minha|nossa|nuestro|nuestra|sua|của)\s+/iu;
const TAIL_WORDS = new Set(['es', 'sera', 'será', 'is', 'ist', 'est', 'é', 'e', 'è', 'là', 'on', 'am', 'el', 'la', 'the', 'le', 'der', 'die', 'das', 'il', 'lo', 'o', 'a', 'em', 'vao', 'at', 'de']);

/** The day and month of a text: parseBirthday, a day written with a dot ("3. Mai"), 5月3日 and "ngày 3 tháng 5". */
function dateIn(text, lang) {
  const t = String(text);
  const p = parseBirthday(t, lang) || parseBirthday(t.replace(/(\d{1,2})\.(?=\s*\p{L})/gu, '$1'), lang);
  if (p) return p;
  const ja = /(\d{1,2})\s*月\s*(\d{1,2})\s*日/u.exec(t);
  if (ja) return { m: Number(ja[1]), d: Number(ja[2]) };
  const vi = /ng[àa]y\s*(\d{1,2})\s*th[áa]ng\s*(\d{1,2})/iu.exec(t);
  if (vi) return { m: Number(vi[2]), d: Number(vi[1]) };
  // month names of the 9 languages (Italian «3 maggio», German «3. März»): the same words her lines use
  const f = fold(t);
  for (const names of Object.values(MONTHS)) {
    for (let i = 0; i < 12; i++) {
      const n = fold(names[i]);
      if (/^tháng|^thang/.test(n) || /[^\p{L}]/u.test(n) && !/^[\p{L}]+$/u.test(n)) continue;
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const a = new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th|er)?\\.?\\s*(?:de |of |di |du |d')?${esc}(?!\\p{L})`, 'u').exec(f);
      if (a && Number(a[1]) >= 1 && Number(a[1]) <= 31) return { m: i + 1, d: Number(a[1]) };
      const b = new RegExp(`(?<!\\p{L})${esc}\\s+(\\d{1,2})(?!\\d)`, 'u').exec(f);
      if (b && Number(b[1]) >= 1 && Number(b[1]) <= 31) return { m: i + 1, d: Number(b[1]) };
    }
  }
  return null;
}

/** Where the date starts in a text: the shortest end that still reads the same day and month, or null. */
function dateStart(body, lang) {
  const full = dateIn(body, lang);
  if (!full) return null;
  const starts = new Set([...body.matchAll(/\S+/gu)].map((x) => x.index));
  for (const x of body.matchAll(/\d/gu)) starts.add(x.index);
  for (const i of [...starts].sort((a, b) => b - a)) {
    const got = dateIn(body.slice(i), lang);
    if (got && got.m === full.m && got.d === full.d) return { at: i, ...full };
  }
  return null;
}

/** The special date she is asked to keep: «guarda el aniversario con Ana el 12 de junio de 2019» → { name, m, d, y }. */
function addIntent(raw, f, lang) {
  if (!SAVE.test(f) || !DATE_KW.test(f) || BIRTHDAY_OWN.test(f)) return null;
  // after the colon when there is one («guarda este: …»); else the verb word is dropped (Japanese has no spaces: its verb is matched)
  const colon = raw.search(/[:：]/u);
  let body;
  if (colon >= 0) body = raw.slice(colon + 1).trim();
  else {
    const ja = /^(?:capri[ ,]+)?(?:保存|登録|追加|メモ|覚えて|記録)\s*/u.exec(raw);
    body = (ja ? raw.slice(ja[0].length) : raw.replace(/^(?:capri[ ,]+)?\S+\s*/iu, '')).trim().replace(GENERIC, '');
  }
  const at = dateStart(body, lang);
  if (!at) return null;
  let name = body.slice(0, at.at).trim();
  const y = /(?<!\d)(19\d{2}|20\d{2})(?!\d)/u.exec(body.slice(at.at));
  const tokens = name.split(/\s+/u).filter(Boolean);
  while (tokens.length && TAIL_WORDS.has(fold(tokens[tokens.length - 1]))) tokens.pop();
  name = tokens.join(' ').replace(/(?:は|の|に|です)$/u, '').replace(LEAD_ART, '').trim();
  name = capital(clean(name, MAX_NAME));
  if (!name) return null;
  return { kind: 'date.add', name, m: at.m, d: at.d, ...(y ? { y: Number(y[1]) } : {}) };
}

function removeIntent(raw, f, dates) {
  if (!DEL_VERB.test(f) && !/削除|消して|消す/u.test(f)) return null; // (Japanese: the verb may come after the date word)
  const k = DEL_KW.exec(raw);
  if (!k) return null;
  let name = raw.slice(k.index + k[0].length).replace(/^[^:：]*[:：]\s*/u, '').trim();
  for (let i = 0; i < 3; i++) name = name.replace(LEAD_DEL, '');
  name = clean(name, MAX_NAME);
  if (!name) return null;
  const nk = fold(name);
  const hit = dates.find((x) => fold(x.name) === nk) || dates.find((x) => fold(x.name).includes(nk) || nk.includes(fold(x.name)));
  return { kind: 'date.remove', id: hit ? hit.id : null, name: hit ? hit.name : name };
}

function memoryIn(raw) {
  const f = fold(raw);
  if (!MEM_RE.test(f)) return null;
  const colon = raw.indexOf(':');
  let title = '';
  if (colon >= 0) title = raw.slice(colon + 1);
  else {
    const toks = raw.split(/\s+/u);
    const i = toks.findIndex((t, k) => k >= 1 && MEM_WORD_T.test(fold(t).replace(/[^\p{L}\s]/gu, '').trim()));
    title = i >= 0 ? toks.slice(i + 1).join(' ') : '';
  }
  return { kind: 'memory.add', title: clean(title.replace(/^[\s\-–—,.]+/u, ''), MAX_NAME) };
}

function clean(s, max) {
  return Array.from(String(s ?? '').replace(/[\u0000-\u001F\u007F-\u009F]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();
}

/**
 * What she understood about your dates and album, or null when it is not about them.
 * book: the moments book (its dates are read for «quita la fecha …»); lang: the language she answers in (the words are read in all 9).
 */
export function parse(text, book = {}, lang = 'es') {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!raw || raw.split(' ').length > 30) return null;
  const f = fold(raw);
  const l = langOf(lang);
  if (ALBUM.test(f)) return { kind: 'album.open' };
  if (ANNIV.test(f)) return { kind: 'anniv.ask' };
  const mem = memoryIn(raw);
  if (mem) return mem;
  const dates = Array.isArray(book?.dates) ? book.dates : [];
  const rem = removeIntent(raw, f, dates);
  if (rem) return rem;
  return addIntent(raw, f, l);
}

// ---------- her lines ----------
const dateText = (lang, m, d) => fill(words(lang).date, { d, month: MONTHS[langOf(lang)][m - 1] });
/** "Listo, guardé «Mamá» el 3 de mayo." */
export function lineDateSaved(lang, item) {
  return fill(words(lang).saved, { name: item.name, date: dateText(lang, item.m, item.d) });
}
/** The reason a date was not kept: 'name' | 'day' | 'dup' | 'full'. */
export function lineDateError(lang, error, name = '') {
  const t = words(lang);
  const key = { name: 'noName', day: 'bad', dup: 'dup', full: 'full' }[error] || 'noName';
  return fill(t[key], { name, n: MAX_DATES });
}
export function lineDateRemoved(lang, name) {
  return fill(words(lang).removed, { name });
}
export function lineNotFound(lang) {
  return words(lang).notFound;
}
export function lineMemorySaved(lang, title) {
  return fill(words(lang).memSaved, { title });
}
export function lineMemoryNone(lang) {
  return words(lang).memNone;
}
export function lineMemoryFull(lang) {
  return words(lang).memFull;
}
/** The answer to «¿cuándo es nuestro aniversario?»: the days together and the day. */
export function lineAnniv(lang, { days, m, d }) {
  const t = words(lang);
  return `${fill(t.days, { n: days })} ${fill(t.annivDate, { date: dateText(lang, m, d) })}`;
}
export function lineAlbumOpen(lang) {
  return words(lang).albumOpen;
}
/** Celebration bubbles (never spoken). item: a dueToday item (kind date|anniv|milestone). */
export function lineCelebrate(lang, item) {
  const t = words(lang);
  if (item.kind === 'milestone') return fill(t.celebMilestone, { n: item.n });
  if (item.kind === 'anniv') return fill(t.celebAnniv, { n: item.n });
  return item.years ? fill(t.celebYears, { name: item.name, n: item.years }) : fill(t.celebDate, { name: item.name });
}
/** The heads-up for tomorrow (a bubble only). */
export function lineSoon(lang, item) {
  const t = words(lang);
  return item.kind === 'anniv' ? fill(t.soonAnniv, { n: item.n }) : fill(t.soonDate, { name: item.name });
}
/** The album title of an automatic entry: 'date' | 'anniv' | 'milestone' | 'birthday'. */
export function albumTitle(lang, kind, { name = '', n = 0 } = {}) {
  const t = words(lang);
  if (kind === 'anniv') return fill(t.titleAnniv, { n });
  if (kind === 'milestone') return fill(t.titleMilestone, { n });
  if (kind === 'birthday') return t.titleBirthday;
  return fill(t.titleDate, { name });
}
