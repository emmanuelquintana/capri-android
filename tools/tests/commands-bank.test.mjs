// node --test tools/tests/   The bank of real commands, as the recognizer writes them (right and wrong), in her 9 languages:
// each must be understood LOCALLY (never sent to the AI) as the right kind of command. The router here follows the order
// of listen.js / chat.js and takes their own patterns from the source, so a pattern that gets worse fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from './route.mjs';

const BANK = [
  // ---- música (español, y como la escribe mal el reconocedor)
  ['es', 'reproduce dulce soledad', 'play'], ['es', 'produce dulce soledad', 'play'], ['es', 'desde produce dulce soledad', 'play'], ['es', 'pon dulce soledad', 'play'],
  ['es', 'ponme música de Peso Pluma', 'play'], ['es', 'pone una de Enjambre', 'play'], ['es', 'toca bohemian rhapsody', 'play'], ['es', 'quiero escuchar flaca', 'play'],
  ['es', 'puedes poner la canción despacito', 'play'], ['es', 'por favor reproduce nueva vida', 'play'], ['es', 'pon la de Natanael Cano', 'play'], ['es', 'reproduce algo de Bad Bunny', 'play'],
  ['es', 'pon desfases de Enjambre en Spotify', 'play'], ['es', 'pon la canción en youtube', 'play'], ['es', 'quiero que pongas música de Soda Stereo', 'play'],
  ['es', 'pausa', 'media:pause'], ['es', 'pausa la música', 'media:pause'], ['es', 'siguiente canción', 'media:next'], ['es', 'salta esta', 'media:next'], ['es', 'canción anterior', 'media:previous'],
  ['es', 'continúa la música', 'media:play'], ['es', 'reanuda', 'media:play'], ['es', 'sube el volumen', 'media:volup'], ['es', 'baja el volumen', 'media:voldown'], ['es', 'silencia', 'media:mute'],
  ['es', 'sube el volumen al 50', 'volume'], ['es', 'volumen al 30 por ciento', 'volume'], ['es', 'pon el volumen al 80', 'volume'],
  // ---- apps
  ['es', 'abre spotify', 'open'], ['es', 'abre guasap', 'open'], ['es', 'abri youtube', 'open'], ['es', 'ya abre el chrome', 'open'], ['es', 'puedes abrir discord', 'open'], ['es', 'inicia la cámara', 'open'],
  ['es', 'abre la calculadora', 'open'], ['es', 'ejecuta netflix', 'open'], ['es', 'abre mi calendario', 'open'], ['es', 'abre ajustes', 'open'],
  // ---- hora, fecha, clima, noticias, linterna
  ['es', 'qué hora es', 'time'], ['es', 'dime la hora', 'time'], ['es', 'qué día es hoy', 'date'], ['es', 'a qué fecha estamos', 'date'], ['es', 'qué clima hace', 'weather'], ['es', 'va a llover mañana', 'weather'],
  ['es', 'cómo está el clima en Guadalajara', 'weather'], ['es', 'qué noticias hay', 'news'], ['es', 'dame las noticias', 'news'], ['es', 'enciende la linterna', 'torch'], ['es', 'apaga la linterna', 'torch'], ['es', 'prende la lámpara del celular', 'torch'],
  // ---- llamadas, alarmas, temporizadores
  ['es', 'llama a mamá', 'call'], ['es', 'yama a mi papá', 'call'], ['es', 'desde llama a Ana', 'call'], ['es', 'quiero llamar al doctor', 'call'], ['es', 'marca al 555 123 4567', 'call'],
  ['es', 'pon una alarma a las 7', 'clock'], ['es', 'despiértame a las seis y media', 'clock'], ['es', 'ya pon una alarma a las ocho', 'clock'], ['es', 'temporizador de 5 minutos', 'clock'], ['es', 'pon un temporizador de diez minutos', 'clock'],
  // ---- casa
  ['es', 'apaga las luces', 'home'], ['es', 'ya apaga la luz de la sala', 'home'], ['es', 'prende el ventilador', 'home'], ['es', 'enciende la luz del cuarto', 'home'], ['es', 'pon el aire a 22 grados', 'home'], ['es', 'abre las persianas', 'home'],
  ['es', 'apaja las luces', 'home'], ['es', 'ensiende la luz', 'home'], ['es', 'sube la luz', 'home'], ['es', 'pon la luz roja', 'home'], ['es', 'apaga la tele', 'home'],
  // ---- resumen del día (1.17.0)
  ['es', 'mi resumen del día', 'brief'], ['es', 'dame mi resumen del día', 'brief'], ['es', 'resumen del dia', 'brief'], ['es', 'resumen de hoy', 'brief'], ['es', 'qué tengo hoy', 'agenda'],
  ['es', 'cómo viene mi día', 'brief'], ['es', 'ponme al día', 'brief'], ['es', 'buenos días capri', 'brief'], ['es', 'el resumen del día', 'brief'],
  ['en', 'my daily brief', 'brief'], ['en', 'give me my morning briefing', 'brief'], ['en', 'what does my day look like', 'agenda'], ['en', 'catch me up', 'brief'],
  ['fr', 'mon point du jour', 'brief'], ['fr', 'résumé de ma journée', 'brief'], ['pt', 'resumo do dia', 'brief'], ['pt', 'o que tenho hoje', 'agenda'],
  ['de', 'meine tagesübersicht', 'brief'], ['de', 'was steht heute an', 'agenda'], ['it', 'riassunto di oggi', 'brief'], ['it', 'cosa ho oggi', 'agenda'],
  ['ru', 'сводка дня', 'brief'], ['ru', 'что у меня на сегодня', 'agenda'], ['vi', 'tóm tắt ngày', 'brief'], ['ja', '今日のまとめ', 'brief'],
  // ---- otras formas de decirlo (1.17.0)
  ['es', 'sube más el volumen', 'media:volup'], ['es', 'bájale a la música', 'media:voldown'], ['es', 'baja más el volumen', 'media:voldown'], ['es', 'cambia de canción', 'media:next'],
  ['es', 'otra canción', 'media:next'], ['es', 'regresa la canción', 'media:previous'], ['es', 'quita el sonido', 'media:mute'], ['es', 'pon un cronómetro de tres minutos', 'clock'],
  ['en', 'whats the whether', 'weather'],
  // ---- estudiar y preparar trabajos (1.18)
  ['es', 'hazme tarjetas de mis apuntes', 'school'], ['es', 'repasa mis tarjetas', 'school'], ['es', 'ensayemos mi exposición', 'school'], ['es', 'hazme una entrevista de práctica', 'school'], ['es', 'divide mi proyecto de historia para el viernes', 'school'], ['es', 'ayúdame con mi tarea paso a paso', 'school'],
  ['en', 'review my flashcards', 'school'], ['en', 'rehearse my presentation', 'school'], ['en', 'practice interview for a nurse', 'school'], ['en', 'break down my thesis project for friday', 'school'],
  ['fr', 'fais des fiches de mes notes', 'school'], ['de', 'erstelle karteikarten aus meinen notizen', 'school'], ['pt', 'ensaiar minha apresentação', 'school'],
  ['es', 'paga con tarjeta de crédito', 'ai'], ['es', 'toca la canción del proyecto', 'play'],
  // ---- English
  ['en', 'play dulce soledad', 'play'], ['en', 'play some bad bunny', 'play'], ['en', 'plei bad bunny', 'play'], ['en', 'can you play hotel california', 'play'], ['en', 'put on some queen', 'play'], ['en', 'so play shape of you', 'play'],
  ['en', 'pause the music', 'media:pause'], ['en', 'pause', 'media:pause'], ['en', 'next song', 'media:next'], ['en', 'skip', 'media:next'], ['en', 'previous song', 'media:previous'], ['en', 'resume', 'media:play'],
  ['en', 'louder', 'media:volup'], ['en', 'turn it down', 'media:voldown'], ['en', 'mute', 'media:mute'], ['en', 'set the volume to 40', 'volume'],
  ['en', 'open spotify', 'open'], ['en', 'launch chrome', 'open'], ['en', 'open whatsapp', 'open'], ['en', 'could you open youtube please', 'open'], ['en', 'start the camera', 'open'],
  ['en', 'what time is it', 'time'], ['en', 'what day is it', 'date'], ['en', 'what\'s the weather', 'weather'], ['en', 'will it rain tomorrow', 'weather'], ['en', 'what\'s the news', 'news'], ['en', 'turn on the flashlight', 'torch'],
  ['en', 'call mom', 'call'], ['en', 'give Sam a call', 'call'], ['en', 'please call John Smith', 'call'], ['en', 'set an alarm for 7', 'clock'], ['en', 'wake me up at 6:30', 'clock'], ['en', 'set a timer for 5 minutes', 'clock'], ['en', 'timer for ten minutes', 'clock'],
  ['en', 'turn off the lights', 'home'], ['en', 'turn on the living room fan', 'home'], ['en', 'set the ac to 22 degrees', 'home'], ['en', 'open the blinds', 'home'], ['en', 'turn of the lights', 'home'], ['en', 'switch off the tv', 'home'],
  // ---- français
  ['fr', 'joue bohemian rhapsody', 'play'], ['fr', 'mets de la musique de daft punk', 'play'], ['fr', 'peux-tu jouer despacito', 'play'], ['fr', 'mets la chanson shape of you', 'play'],
  ['fr', 'pause', 'media:pause'], ['fr', 'chanson suivante', 'media:next'], ['fr', 'passe à la suivante', 'media:next'], ['fr', 'monte le son', 'media:volup'], ['fr', 'baisse le son', 'media:voldown'], ['fr', 'coupe le son', 'media:mute'],
  ['fr', 'ouvre spotify', 'open'], ['fr', 'lance youtube', 'open'], ['fr', 'ouvre l’appareil photo', 'open'], ['fr', 'quelle heure est-il', 'time'], ['fr', 'quel jour sommes-nous', 'date'], ['fr', 'quel temps fait-il', 'weather'], ['fr', 'les actualités', 'news'],
  ['fr', 'allume la lampe torche', 'torch'], ['fr', 'appelle maman', 'call'], ['fr', 'mets un réveil à 7h', 'clock'], ['fr', 'minuteur 5 minutes', 'clock'], ['fr', 'éteins les lumières', 'home'], ['fr', 'allume la lumière du salon', 'home'],
  // ---- português
  ['pt', 'toca despacito', 'play'], ['pt', 'coloca música do Anitta', 'play'], ['pt', 'toque uma música do Legião Urbana', 'play'], ['pt', 'você pode colocar shape of you', 'play'],
  ['pt', 'pausa a música', 'media:pause'], ['pt', 'próxima música', 'media:next'], ['pt', 'aumenta o volume', 'media:volup'], ['pt', 'abaixa o volume', 'media:voldown'],
  ['pt', 'abre o spotify', 'open'], ['pt', 'abre o youtube', 'open'], ['pt', 'que horas são', 'time'], ['pt', 'que dia é hoje', 'date'], ['pt', 'como está o tempo', 'weather'], ['pt', 'quais são as notícias', 'news'],
  ['pt', 'liga a lanterna', 'torch'], ['pt', 'liga para a mãe', 'call'], ['pt', 'coloca um alarme às 7', 'clock'], ['pt', 'temporizador de 10 minutos', 'clock'], ['pt', 'apaga as luzes', 'home'], ['pt', 'liga o ventilador da sala', 'home'],
  // ---- русский
  ['ru', 'включи Баста', 'play'], ['ru', 'поставь музыку Мумий Тролль', 'play'], ['ru', 'пауза', 'media:pause'], ['ru', 'следующая песня', 'media:next'], ['ru', 'громче', 'media:volup'], ['ru', 'тише', 'media:voldown'],
  ['ru', 'открой ютуб', 'open'], ['ru', 'открой телеграм', 'open'], ['ru', 'который час', 'time'], ['ru', 'какое сегодня число', 'date'], ['ru', 'какая погода', 'weather'], ['ru', 'какие новости', 'news'],
  ['ru', 'включи фонарик', 'torch'], ['ru', 'позвони маме', 'call'], ['ru', 'поставь будильник на 7', 'clock'], ['ru', 'таймер на 5 минут', 'clock'], ['ru', 'выключи свет', 'home'], ['ru', 'включи вентилятор', 'home'],
  // ---- tiếng Việt
  ['vi', 'mở youtube', 'open'], ['vi', 'mở spotify', 'open'], ['vi', 'mấy giờ rồi', 'time'], ['vi', 'hôm nay ngày mấy', 'date'], ['vi', 'thời tiết hôm nay', 'weather'], ['vi', 'tin tức hôm nay', 'news'],
  ['vi', 'bật đèn pin', 'torch'], ['vi', 'gọi cho mẹ', 'call'], ['vi', 'đặt báo thức lúc 7 giờ', 'clock'], ['vi', 'tắt đèn', 'home'], ['vi', 'bật quạt', 'home'],
  // ---- 日本語
  ['ja', 'YouTubeを開いて', 'open'], ['ja', 'Spotifyを起動して', 'open'], ['ja', '今何時', 'time'], ['ja', '今日は何日', 'date'], ['ja', '今日の天気は', 'weather'], ['ja', 'ニュースを教えて', 'news'],
  ['ja', '懐中電灯をつけて', 'torch'], ['ja', 'お母さんに電話して', 'call'], ['ja', '7時にアラームをセットして', 'clock'], ['ja', '5分のタイマー', 'clock'], ['ja', '電気を消して', 'home'], ['ja', '扇風機をつけて', 'home'],
  // ---- Deutsch
  ['de', 'spiel Despacito', 'play'], ['de', 'spiele Musik von Rammstein', 'play'], ['de', 'pause', 'media:pause'], ['de', 'nächstes Lied', 'media:next'], ['de', 'lauter', 'media:volup'], ['de', 'leiser', 'media:voldown'],
  ['de', 'öffne Spotify', 'open'], ['de', 'öffne die Kamera', 'open'], ['de', 'wie spät ist es', 'time'], ['de', 'welcher Tag ist heute', 'date'], ['de', 'wie ist das Wetter', 'weather'], ['de', 'was gibt es Neues', 'news'],
  ['de', 'schalte die Taschenlampe ein', 'torch'], ['de', 'ruf Mama an', 'call'], ['de', 'stell einen Wecker auf 7 Uhr', 'clock'], ['de', 'Timer 10 Minuten', 'clock'], ['de', 'mach das Licht aus', 'home'], ['de', 'schalte den Ventilator ein', 'home'],
  // ---- italiano
  ['it', 'metti despacito', 'play'], ['it', 'suona qualcosa di Vasco Rossi', 'play'], ['it', 'pausa', 'media:pause'], ['it', 'brano successivo', 'media:next'], ['it', 'alza il volume', 'media:volup'], ['it', 'abbassa il volume', 'media:voldown'],
  ['it', 'apri spotify', 'open'], ['it', 'apri la fotocamera', 'open'], ['it', 'che ore sono', 'time'], ['it', 'che giorno è oggi', 'date'], ['it', 'che tempo fa', 'weather'], ['it', 'le notizie di oggi', 'news'],
  ['it', 'accendi la torcia', 'torch'], ['it', 'chiama mamma', 'call'], ['it', 'metti una sveglia alle 7', 'clock'], ['it', 'timer di 5 minuti', 'clock'], ['it', 'spegni le luci', 'home'], ['it', 'accendi il ventilatore', 'home'],
  // ---- más: versiones mal oídas y formas indirectas
  ['es', 'oye pon música', 'ai'], ['es', 'ya reproduce algo de Enjambre', 'play'], ['es', 'a ver toca despacito', 'play'], ['es', 'pues pon la de Peso Pluma', 'play'], ['es', 'bueno abre youtube', 'open'],
  ['es', 'oye puedes abrir spotify por favor', 'open'], ['es', 'por favor qué hora es', 'time'], ['es', 'ya dime la hora', 'time'], ['es', 'oye qué noticias hay hoy', 'news'], ['es', 'a ver qué clima hace', 'weather'],
  ['es', 'pausa la canción', 'media:pause'], ['es', 'para la música', 'media:pause'], ['es', 'más fuerte', 'ai'], ['es', 'pon la siguiente', 'media:next'], ['es', 'quita esa canción', 'media:next'],
  ['es', 'ya llama a mi hermana', 'call'], ['es', 'pues yama al doctor', 'call'], ['es', 'hazle una llamada a Pedro', 'call'], ['es', 'marca a Luis', 'call'],
  ['es', 'oye ponme una alarma a las siete de la mañana', 'clock'], ['es', 'a ver despiertame a las cinco', 'clock'], ['es', 'temporizador de media hora', 'clock'], ['es', 'alarma para las 8 y cuarto', 'clock'],
  ['es', 'prende el aire', 'home'], ['es', 'apaga el aire', 'home'], ['es', 'baja la luz', 'home'], ['es', 'pon la luz al 30', 'home'], ['es', 'cierra las cortinas', 'home'], ['es', 'prende la tele de la sala', 'home'],
  ['es', 'enciende el clima', 'home'], ['es', 'apaga el clima', 'home'],
  ['en', 'hey play shape of you', 'play'], ['en', 'could you play some queen please', 'play'], ['en', 'i want to hear bohemian rhapsody', 'play'], ['en', 'okay open spotify', 'open'], ['en', 'what time is it right now', 'time'],
  ['en', 'whats the weather like', 'weather'], ['en', 'what s the weather today', 'weather'], ['en', 'please set an alarm for 8 am', 'clock'], ['en', 'can you set a timer for 3 minutes', 'clock'], ['en', 'call my dad', 'call'],
  ['en', 'dim the lights', 'home'], ['en', 'turn the lights on', 'home'], ['en', 'switch on the fan', 'home'], ['en', 'close the curtains', 'home'], ['en', 'make it warmer', 'ai'],
  ['fr', 'ouvre whatsapp', 'open'], ['fr', 'mets de la musique', 'ai'], ['fr', 'joue du Stromae', 'play'], ['fr', 'appelle Paul', 'call'], ['fr', 'réveille-moi à 7h30', 'clock'], ['fr', 'éteins la télé', 'home'],
  ['pt', 'toca uma do Djavan', 'play'], ['pt', 'abre o whatsapp', 'open'], ['pt', 'me acorda às 6', 'clock'], ['pt', 'liga para o João', 'call'], ['pt', 'desliga a luz', 'home'],
  ['ru', 'включи Король и Шут', 'play'], ['ru', 'открой youtube', 'open'], ['ru', 'разбуди меня в 7', 'clock'], ['ru', 'выключи телевизор', 'home'],
  ['de', 'ruf Anna an', 'call'], ['de', 'öffne YouTube', 'open'], ['de', 'mach die Lampe an', 'home'], ['de', 'weck mich um 7', 'clock'],
  ['it', 'chiama Giulia', 'call'], ['it', 'apri youtube', 'open'], ['it', 'svegliami alle 6', 'clock'], ['it', 'spegni la tv', 'home'],
  ['vi', 'bài tiếp theo', 'media:next'], ['vi', 'tạm dừng', 'media:pause'], ['vi', 'tăng âm lượng', 'media:volup'], ['vi', 'giảm âm lượng', 'media:voldown'], ['vi', 'gọi Lan', 'call'], ['vi', 'đặt hẹn giờ 5 phút', 'clock'],
  ['ja', '次の曲', 'media:next'], ['ja', '一時停止', 'media:pause'], ['ja', '音量を上げて', 'media:volup'], ['ja', '音量を下げて', 'media:voldown'], ['ja', '田中さんに電話', 'call'], ['ja', 'エアコンをつけて', 'home'], ['ja', 'テレビを消して', 'home'],
  // ---- encargos completos (1.18): «prepárame para mañana» → errand, y lo parecido NO (agenda, resumen del día, la IA)
  ['es', 'prepárame para mañana', 'errand'], ['es', 'prepárame para el lunes', 'errand'], ['es', 'prepara mi día', 'errand'], ['es', 'prepara mi mañana', 'errand'],
  ['es', 'encárgate de mañana', 'errand'], ['es', 'déjame listo para mañana', 'errand'], ['es', 'oye prepárame para hoy', 'errand'],
  ['en', 'get me ready for tomorrow', 'errand'], ['en', 'prepare my day', 'errand'], ['en', 'set me up for tomorrow', 'errand'],
  ['fr', 'prépare-moi pour demain', 'errand'], ['pt', 'prepara-me para amanhã', 'errand'], ['ru', 'подготовь меня к завтра', 'errand'], ['vi', 'chuẩn bị cho ngày mai', 'errand'],
  ['ja', '明日の準備をして', 'errand'], ['de', 'bereite mich auf morgen vor', 'errand'], ['it', 'preparami per domani', 'errand'],
  ['es', 'planea mi día', 'agenda'], ['es', 'resumen del día', 'brief'], ['es', 'cómo viene mi día', 'brief'], ['es', 'qué tengo mañana', 'agenda'],
  ['es', 'prepara un café', 'ai'], ['es', 'prepárame un mensaje', 'ai'],
  ['en', 'prepare a coffee', 'ai'], ['fr', 'prépare un café', 'ai'], ['it', 'preparami un caffè', 'ai'],
  // ---- no son órdenes: van a la IA
  ['es', 'cuéntame un chiste', 'ai'], ['es', 'cómo estás hoy', 'ai'], ['es', 'quién ganó el mundial de 2022', 'ai'], ['es', 'explícame qué es un agujero negro', 'ai'], ['es', 'me siento un poco triste', 'ai'],
  ['en', 'tell me a joke', 'ai'], ['en', 'how are you feeling', 'ai'], ['en', 'who won the world cup in 2022', 'ai'], ['en', 'explain what a black hole is', 'ai'],
  ['fr', 'raconte-moi une blague', 'ai'], ['pt', 'me conta uma piada', 'ai'], ['de', 'erzähl mir einen Witz', 'ai'], ['it', 'raccontami una barzelletta', 'ai'],
];
for (const [lang, said, want] of BANK) {
  test(`${lang}: «${said}» → ${want}`, () => assert.equal(route(said, lang), want));
}
