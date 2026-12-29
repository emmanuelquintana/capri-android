import { applyPageMotion } from './motion-page.js';
// Games with her (1.10.0, games.html in the app: PageActivity "games"). "Que puedas jugar juegos
// con ella (no juegos que exijan mucho) sino clásicos como ajedrez, buscaminas, cartas…".
// Six, all here on the phone, no internet: chess, minesweeper, 21 (blackjack, she deals),
// tic-tac-toe, ping pong and rock-paper-scissors. She plays (or watches) and says what she thinks,
// with her faces. How she plays, like a person and not a machine: brain.js.

import './icons.js';
import { rival, record } from './brain.js';
import { rpgGame } from './rpg.js';
import { RPG_TEXT } from './rpg-text.js';
import { breachGame } from './breach.js';
import { BREACH_TEXT } from './breach-text.js';
import { sudokuMake, sudokuConflicts, hitRect, towerHit, nextGap } from './games-core.js';
import { CHALLENGE_GAMES, cleanResult, seeded, makeChallengeCode, makeReplyCode, putChallenge, markSeen, standing } from './friends-core.js';
import { rtext as roomText } from './friends-room-words.js';
import { gameSide } from './friends-live.js'; // (1.18) retos con amigos
import { ui as friendsUi } from './friends-words.js';
import { takePlay, loadBook as loadFriends, saveBook as saveFriends, getHere, setPrank } from "./friends-store.js";

applyPageMotion();
const stillMotion = () => document.documentElement.dataset.motion === 'off';
const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const lang = LANGS.includes(info.lang) ? info.lang : 'es';
const you = String(info.name || '').trim();
const FACES = '../capri/assets/capri/';
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// line icons (icons.js): a pill is its icon, then its text; a tile's icon is a span like the old glyph's
const pill = (name, text, cls = 'pill') => {
  const b = el('button', cls);
  b.append(CapriIcons.el(name, 14), ' ', text);
  return b;
};
const iconSpan = (name, size, cls) => {
  const s = el('span', cls);
  s.append(CapriIcons.el(name, size));
  return s;
};
const buzz = () => { try { bridge?.haptic?.(); } catch {} };

// ---------- her words ----------
const W = {
  es: {
    title: 'Juegos', pick: 'Elige un juego', back: 'Menú', again: 'Otra vez', level: 'Dificultad',
    stampYou: 'Ganaste', stampHer: 'Capri gana', stampDraw: 'Empate',
    pong: 'Ping pong', rps: 'Piedra, papel o tijera',
    pongHow: 'Mueve tu pala con el dedo. A 5 puntos.', rpsHow: 'Al mejor de 5. Yo también elijo.',
    rock: 'Piedra', paper: 'Papel', scissors: 'Tijera', score: 'Marcador',
    herPoint: ['Punto mío.', 'Muy lenta… o lento.', 'Ja, no la viste.'],
    yourPoint: ['Ok, esa fue buena.', 'Suerte.', 'Hmph. Punto tuyo.'],
    rpsTie: ['Lo mismo. ¿Me lees la mente?', 'Empate. Otra.'],
    rpsMine: ['Te leí.', 'Predecible.', 'Esa era fácil.'],
    rpsYours: ['¿Cómo supiste?', 'Ugh. Bien.', 'Ok, esa no la vi venir.'],
    easy: 'Fácil', normal: 'Normal', hard: 'Difícil',
    chess: 'Ajedrez', mines: 'Buscaminas', cards: '21', ttt: 'Tres en raya',
    chessHow: 'Tú juegas con blancas.', minesHow: 'Toca para abrir; usa la bandera para marcar.', cardsHow: 'Llega a 21 sin pasarte. Yo reparto.', tttHow: 'Tú eres X, yo soy O.',
    hit: 'Pedir', stand: 'Plantarse', flag: 'Bandera', you: 'Tú', her: 'Capri',
    hello: ['¿Jugamos? Elige uno, {name}.', 'Tengo ganas de ganarte en algo.', 'Juegos clásicos. Me encantan.'],
    start: ['Va, a ver qué tienes.', 'Prepárate.', 'No te voy a dejar ganar.', 'Concéntrate, {name}.'],
    think: ['Mmm…', 'Déjame pensar…', 'Interesante…', 'Calculando…'],
    youWin: ['Ganaste… esta vez.', 'Ok, ok, eres buena… o bueno. Otra.', 'Me ganaste. No se lo cuentes a nadie.', '¡Bien jugado, {name}!'],
    herWin: ['Gané. Obviamente.', 'Ja. Otra vez será.', 'Eso fue fácil.', 'Netrunner 1, tú 0.'],
    draw: ['Empate. Nadie pierde, nadie gana.', 'Tablas. Respeto.', 'Empate… sospechoso.'],
    check: ['Jaque.', 'Cuidado con tu rey.', 'Jaque, {name}.'],
    inCheck: ['Uy, jaque. Bien visto.', 'Mi rey… ok.'],
    took: ['Esa me la quedo.', 'Gracias por la pieza.', 'Mía.'],
    lost: ['Ey, esa era mía.', 'Ok, te la dejo pasar.', 'Hmph.'],
    boom: ['¡BOOM! Ja, una mina.', 'Explotaste. Literalmente.', 'Uy… eso dolió.'],
    cleared: ['¡Limpiaste todo! Impresionante.', 'Ni una mina. Eres de las buenas.'],
    bust: ['Te pasaste.', '¡Más de 21! Perdiste.'],
    herBust: ['Me pasé… no digas nada.', 'Ugh, me pasé.'],
    blackjack: ['¡21 de una! Suerte.', 'Blackjack. Ok, eso fue bonito.'],
    hitLine: ['¿Otra? Valiente.', 'Arriesgado…'],
  },
  en: {
    title: 'Games', pick: 'Pick a game', back: 'Menu', again: 'Again', level: 'Difficulty',
    stampYou: 'You win', stampHer: 'Capri wins', stampDraw: 'Draw',
    pong: 'Ping pong', rps: 'Rock, paper, scissors',
    pongHow: 'Move your paddle with your finger. First to 5.', rpsHow: 'Best of 5. I pick too.',
    rock: 'Rock', paper: 'Paper', scissors: 'Scissors', score: 'Score',
    herPoint: ['My point.', 'Too slow.', 'Ha, you didn’t even see it.'],
    yourPoint: ['Ok, that was a good one.', 'Lucky.', 'Hmph. Your point.'],
    rpsTie: ['Same thing. Are you reading my mind?', 'Tie. Again.'],
    rpsMine: ['Read you.', 'Predictable.', 'That one was easy.'],
    rpsYours: ['How did you know?', 'Ugh. Fine.', 'Ok, didn’t see that coming.'],
    easy: 'Easy', normal: 'Normal', hard: 'Hard',
    chess: 'Chess', mines: 'Minesweeper', cards: '21', ttt: 'Tic-tac-toe',
    chessHow: 'You play white.', minesHow: 'Tap to open; use the flag to mark.', cardsHow: 'Get to 21 without going over. I deal.', tttHow: 'You’re X, I’m O.',
    hit: 'Hit', stand: 'Stand', flag: 'Flag', you: 'You', her: 'Capri',
    hello: ['Wanna play? Pick one, {name}.', 'I feel like beating you at something.', 'Classic games. I love them.'],
    start: ['Okay, show me what you’ve got.', 'Get ready.', 'I’m not letting you win.', 'Focus, {name}.'],
    think: ['Hmm…', 'Let me think…', 'Interesting…', 'Calculating…'],
    youWin: ['You won… this time.', 'Okay, okay, you’re good. Again.', 'You beat me. Don’t tell anyone.', 'Well played, {name}!'],
    herWin: ['I won. Obviously.', 'Ha. Next time.', 'That was easy.', 'Netrunner 1, you 0.'],
    draw: ['A draw. Nobody wins, nobody loses.', 'Draw. Respect.', 'A draw… suspicious.'],
    check: ['Check.', 'Watch your king.', 'Check, {name}.'],
    inCheck: ['Oh, check. Nice one.', 'My king… fine.'],
    took: ['I’ll keep that one.', 'Thanks for the piece.', 'Mine.'],
    lost: ['Hey, that one was mine.', 'Okay, I’ll let that slide.', 'Hmph.'],
    boom: ['BOOM! Ha, a mine.', 'You blew up. Literally.', 'Ouch… that hurt.'],
    cleared: ['You cleared it all! Impressive.', 'Not a single mine. You’re good.'],
    bust: ['You went over.', 'Over 21! You lose.'],
    herBust: ['I went over… don’t say anything.', 'Ugh, bust.'],
    blackjack: ['21 right away! Lucky.', 'Blackjack. Okay, that was nice.'],
    hitLine: ['Another? Brave.', 'Risky…'],
  },
  fr: {
    title: 'Jeux', pick: 'Choisis un jeu', back: 'Menu', again: 'Encore', level: 'Difficulté',
    stampYou: 'Gagné', stampHer: 'Capri gagne', stampDraw: 'Égalité',
    pong: 'Ping-pong', rps: 'Pierre, feuille, ciseaux',
    pongHow: 'Bouge ta raquette avec le doigt. En 5 points.', rpsHow: 'En 3 manches gagnantes sur 5. Je choisis aussi.',
    rock: 'Pierre', paper: 'Feuille', scissors: 'Ciseaux', score: 'Score',
    herPoint: ['Point pour moi.', 'Trop lent.', 'Ha, tu ne l’as même pas vue.'],
    yourPoint: ['Ok, celle-là était bien.', 'Coup de chance.', 'Hmph. Point pour toi.'],
    rpsTie: ['Pareil. Tu lis dans mes pensées ?', 'Égalité. Encore.'],
    rpsMine: ['Je t’ai lu.', 'Prévisible.', 'Trop facile.'],
    rpsYours: ['Comment tu as su ?', 'Pff. D’accord.', 'Ok, je ne l’ai pas vue venir.'],
    easy: 'Facile', normal: 'Normal', hard: 'Difficile',
    chess: 'Échecs', mines: 'Démineur', cards: '21', ttt: 'Morpion',
    chessHow: 'Tu joues les blancs.', minesHow: 'Touche pour ouvrir ; le drapeau pour marquer.', cardsHow: 'Atteins 21 sans dépasser. Je distribue.', tttHow: 'Tu es X, je suis O.',
    hit: 'Carte', stand: 'Rester', flag: 'Drapeau', you: 'Toi', her: 'Capri',
    hello: ['On joue ? Choisis, {name}.', 'J’ai envie de te battre à quelque chose.', 'Des jeux classiques. J’adore.'],
    start: ['Allez, montre-moi.', 'Prépare-toi.', 'Je ne vais pas te laisser gagner.', 'Concentre-toi, {name}.'],
    think: ['Hmm…', 'Laisse-moi réfléchir…', 'Intéressant…', 'Je calcule…'],
    youWin: ['Tu as gagné… cette fois.', 'Bon, bon, tu es fort·e. Encore.', 'Tu m’as battue. Ne le dis à personne.', 'Bien joué, {name} !'],
    herWin: ['J’ai gagné. Évidemment.', 'Ha. La prochaine fois.', 'C’était facile.', 'Netrunner 1, toi 0.'],
    draw: ['Égalité. Personne ne gagne.', 'Nulle. Respect.', 'Égalité… louche.'],
    check: ['Échec.', 'Attention à ton roi.', 'Échec, {name}.'],
    inCheck: ['Oh, échec. Bien vu.', 'Mon roi… d’accord.'],
    took: ['Je garde celle-là.', 'Merci pour la pièce.', 'À moi.'],
    lost: ['Hé, c’était la mienne.', 'Bon, je laisse passer.', 'Hmph.'],
    boom: ['BOUM ! Ha, une mine.', 'Tu as explosé. Littéralement.', 'Aïe… ça fait mal.'],
    cleared: ['Tout déminé ! Impressionnant.', 'Pas une seule mine. Bravo.'],
    bust: ['Tu as dépassé.', 'Plus de 21 ! Perdu.'],
    herBust: ['J’ai dépassé… ne dis rien.', 'Raté, j’ai dépassé.'],
    blackjack: ['21 d’entrée ! Chanceux·se.', 'Blackjack. Bon, c’était joli.'],
    hitLine: ['Encore une ? Courageux·se.', 'Risqué…'],
  },
  pt: {
    title: 'Jogos', pick: 'Escolha um jogo', back: 'Menu', again: 'De novo', level: 'Dificuldade',
    stampYou: 'Você venceu', stampHer: 'Capri venceu', stampDraw: 'Empate',
    pong: 'Pingue-pongue', rps: 'Pedra, papel e tesoura',
    pongHow: 'Mova sua raquete com o dedo. Até 5 pontos.', rpsHow: 'Melhor de 5. Eu também escolho.',
    rock: 'Pedra', paper: 'Papel', scissors: 'Tesoura', score: 'Placar',
    herPoint: ['Ponto meu.', 'Lento demais.', 'Ha, nem viu.'],
    yourPoint: ['Ok, essa foi boa.', 'Sorte.', 'Hmph. Ponto seu.'],
    rpsTie: ['A mesma coisa. Tá lendo minha mente?', 'Empate. De novo.'],
    rpsMine: ['Te li.', 'Previsível.', 'Essa foi fácil.'],
    rpsYours: ['Como você soube?', 'Argh. Tá bom.', 'Ok, essa eu não vi chegando.'],
    easy: 'Fácil', normal: 'Normal', hard: 'Difícil',
    chess: 'Xadrez', mines: 'Campo minado', cards: '21', ttt: 'Jogo da velha',
    chessHow: 'Você joga de brancas.', minesHow: 'Toque para abrir; use a bandeira para marcar.', cardsHow: 'Chegue a 21 sem passar. Eu dou as cartas.', tttHow: 'Você é X, eu sou O.',
    hit: 'Pedir', stand: 'Parar', flag: 'Bandeira', you: 'Você', her: 'Capri',
    hello: ['Vamos jogar? Escolha um, {name}.', 'Tô com vontade de ganhar de você em alguma coisa.', 'Jogos clássicos. Amo.'],
    start: ['Vai, mostra o que você tem.', 'Se prepara.', 'Não vou te deixar ganhar.', 'Foco, {name}.'],
    think: ['Hmm…', 'Deixa eu pensar…', 'Interessante…', 'Calculando…'],
    youWin: ['Você ganhou… dessa vez.', 'Tá, tá, você é bom. De novo.', 'Você me venceu. Não conta pra ninguém.', 'Boa jogada, {name}!'],
    herWin: ['Ganhei. Óbvio.', 'Ha. Fica pra próxima.', 'Essa foi fácil.', 'Netrunner 1, você 0.'],
    draw: ['Empate. Ninguém ganha, ninguém perde.', 'Empate. Respeito.', 'Empate… suspeito.'],
    check: ['Xeque.', 'Cuidado com seu rei.', 'Xeque, {name}.'],
    inCheck: ['Opa, xeque. Boa.', 'Meu rei… tá bom.'],
    took: ['Essa eu fico.', 'Valeu pela peça.', 'Minha.'],
    lost: ['Ei, essa era minha.', 'Tá, deixo passar.', 'Hmph.'],
    boom: ['BUM! Ha, uma mina.', 'Você explodiu. Literalmente.', 'Ai… essa doeu.'],
    cleared: ['Você limpou tudo! Impressionante.', 'Nenhuma mina. Mandou bem.'],
    bust: ['Você passou.', 'Mais de 21! Perdeu.'],
    herBust: ['Passei… não fala nada.', 'Argh, estourei.'],
    blackjack: ['21 de cara! Sorte.', 'Blackjack. Tá, essa foi bonita.'],
    hitLine: ['Mais uma? Corajoso.', 'Arriscado…'],
  },
  ru: {
    title: 'Игры', pick: 'Выбери игру', back: 'Меню', again: 'Ещё раз', level: 'Сложность',
    stampYou: 'Победа', stampHer: 'Капри победила', stampDraw: 'Ничья',
    pong: 'Пинг-понг', rps: 'Камень, ножницы, бумага',
    pongHow: 'Двигай ракетку пальцем. До 5 очков.', rpsHow: 'До трёх побед. Я тоже выбираю.',
    rock: 'Камень', paper: 'Бумага', scissors: 'Ножницы', score: 'Счёт',
    herPoint: ['Очко моё.', 'Слишком медленно.', 'Ха, ты даже не увидел(а).'],
    yourPoint: ['Ладно, это было неплохо.', 'Повезло.', 'Хмф. Твоё очко.'],
    rpsTie: ['Одно и то же. Ты читаешь мои мысли?', 'Ничья. Ещё.'],
    rpsMine: ['Я тебя прочитала.', 'Предсказуемо.', 'Это было легко.'],
    rpsYours: ['Как ты узнал(а)?', 'Ух. Ладно.', 'Ок, этого я не ожидала.'],
    easy: 'Легко', normal: 'Нормально', hard: 'Сложно',
    chess: 'Шахматы', mines: 'Сапёр', cards: '21', ttt: 'Крестики-нолики',
    chessHow: 'Ты играешь белыми.', minesHow: 'Нажми, чтобы открыть; флажок — чтобы отметить.', cardsHow: 'Набери 21 и не перебери. Я сдаю.', tttHow: 'Ты — X, я — O.',
    hit: 'Ещё', stand: 'Хватит', flag: 'Флажок', you: 'Ты', her: 'Капри',
    hello: ['Сыграем? Выбирай, {name}.', 'Хочу тебя в чём-нибудь обыграть.', 'Классические игры. Обожаю.'],
    start: ['Давай, покажи, что умеешь.', 'Готовься.', 'Поддаваться не буду.', 'Сосредоточься, {name}.'],
    think: ['Хмм…', 'Дай подумать…', 'Интересно…', 'Считаю…'],
    youWin: ['Ты выиграл… на этот раз.', 'Ладно, ладно, ты хорош. Ещё.', 'Ты меня обыграл. Никому не говори.', 'Хорошая игра, {name}!'],
    herWin: ['Я выиграла. Очевидно.', 'Ха. В другой раз.', 'Это было легко.', 'Нетраннер 1, ты 0.'],
    draw: ['Ничья. Никто не проиграл.', 'Ничья. Уважаю.', 'Ничья… подозрительно.'],
    check: ['Шах.', 'Береги короля.', 'Шах, {name}.'],
    inCheck: ['Ой, шах. Неплохо.', 'Мой король… ладно.'],
    took: ['Эту я заберу.', 'Спасибо за фигуру.', 'Моя.'],
    lost: ['Эй, это была моя.', 'Ладно, прощаю.', 'Хмф.'],
    boom: ['БУМ! Ха, мина.', 'Ты взорвался. Буквально.', 'Ай… больно.'],
    cleared: ['Всё разминировано! Впечатляет.', 'Ни одной мины. Молодец.'],
    bust: ['Перебор.', 'Больше 21! Проиграл.'],
    herBust: ['У меня перебор… молчи.', 'Ну вот, перебор.'],
    blackjack: ['21 сразу! Везёт.', 'Блэкджек. Ладно, красиво.'],
    hitLine: ['Ещё? Смело.', 'Рискованно…'],
  },
  vi: {
    title: 'Trò chơi', pick: 'Chọn một trò', back: 'Menu', again: 'Chơi lại', level: 'Độ khó',
    stampYou: 'Bạn thắng', stampHer: 'Capri thắng', stampDraw: 'Hòa',
    pong: 'Bóng bàn', rps: 'Oẳn tù tì',
    pongHow: 'Di chuyển vợt bằng ngón tay. Ai được 5 điểm trước thắng.', rpsHow: 'Thắng 3 trong 5. Mình cũng chọn.',
    rock: 'Búa', paper: 'Bao', scissors: 'Kéo', score: 'Điểm',
    herPoint: ['Điểm của mình.', 'Chậm quá.', 'Ha, bạn còn chẳng thấy.'],
    yourPoint: ['Được, cú đó hay đấy.', 'May thôi.', 'Hừ. Điểm của bạn.'],
    rpsTie: ['Giống nhau. Bạn đọc được suy nghĩ của mình à?', 'Hòa. Lại nào.'],
    rpsMine: ['Đọc được bạn rồi.', 'Dễ đoán.', 'Ván đó dễ.'],
    rpsYours: ['Sao bạn biết?', 'Ugh. Thôi được.', 'Được, mình không ngờ.'],
    easy: 'Dễ', normal: 'Thường', hard: 'Khó',
    chess: 'Cờ vua', mines: 'Dò mìn', cards: '21', ttt: 'Cờ ca-rô',
    chessHow: 'Bạn cầm quân trắng.', minesHow: 'Chạm để mở; dùng cờ để đánh dấu.', cardsHow: 'Đạt 21 mà không vượt quá. Mình chia bài.', tttHow: 'Bạn là X, mình là O.',
    hit: 'Rút', stand: 'Dừng', flag: 'Cờ', you: 'Bạn', her: 'Capri',
    hello: ['Chơi không? Chọn một trò đi, {name}.', 'Mình đang muốn thắng bạn một ván.', 'Trò chơi kinh điển. Mình mê lắm.'],
    start: ['Được, cho mình xem bạn có gì.', 'Chuẩn bị.', 'Mình không nhường đâu.', 'Tập trung, {name}.'],
    think: ['Hừm…', 'Để mình nghĩ…', 'Thú vị đây…', 'Đang tính toán…'],
    youWin: ['Bạn thắng… lần này.', 'Được rồi, bạn giỏi. Lại nào.', 'Bạn thắng mình. Đừng nói ai nhé.', 'Chơi hay lắm, {name}!'],
    herWin: ['Mình thắng. Hiển nhiên.', 'Ha. Lần sau nhé.', 'Dễ ợt.', 'Netrunner 1, bạn 0.'],
    draw: ['Hòa. Không ai thắng, không ai thua.', 'Hòa. Nể đấy.', 'Hòa… đáng ngờ ghê.'],
    check: ['Chiếu.', 'Coi chừng vua của bạn.', 'Chiếu, {name}.'],
    inCheck: ['Ồ, chiếu. Hay đấy.', 'Vua của mình… được thôi.'],
    took: ['Mình giữ con này.', 'Cảm ơn quân cờ nhé.', 'Của mình.'],
    lost: ['Này, con đó của mình mà.', 'Được, mình bỏ qua lần này.', 'Hừ.'],
    boom: ['BÙM! Ha, mìn kìa.', 'Bạn nổ tung rồi. Theo nghĩa đen.', 'Ui… đau đấy.'],
    cleared: ['Bạn dọn sạch rồi! Ấn tượng ghê.', 'Không dính quả mìn nào. Bạn giỏi đấy.'],
    bust: ['Bạn vượt quá rồi.', 'Quá 21! Bạn thua.'],
    herBust: ['Mình quá rồi… đừng nói gì.', 'Ugh, quắc.'],
    blackjack: ['21 ngay lập tức! May ghê.', 'Blackjack. Được, cái đó đẹp đấy.'],
    hitLine: ['Thêm lá nữa? Gan đấy.', 'Mạo hiểm…'],
  },
  ja: {
    title: 'ゲーム', pick: 'ゲームを選んで', back: 'メニュー', again: 'もう一回', level: '難易度',
    stampYou: 'あなたの勝ち', stampHer: 'カプリの勝ち', stampDraw: '引き分け',
    pong: 'ピンポン', rps: 'じゃんけん',
    pongHow: '指でパドルを動かして。先に5点取ったほうが勝ち。', rpsHow: '5回勝負。わたしも選ぶよ。',
    rock: 'グー', paper: 'パー', scissors: 'チョキ', score: 'スコア',
    herPoint: ['わたしの点。', '遅いよ。', 'はは、見えてもいなかったでしょ。'],
    yourPoint: ['今のはよかった。', 'まぐれね。', 'ふん。あなたの点。'],
    rpsTie: ['同じ。わたしの心読んでる？', 'あいこ。もう一回。'],
    rpsMine: ['読めてた。', 'わかりやすい。', '今のは簡単。'],
    rpsYours: ['なんでわかったの？', 'もう。いいよ。', 'それは予想してなかった。'],
    easy: 'かんたん', normal: 'ふつう', hard: 'むずかしい',
    chess: 'チェス', mines: 'マインスイーパー', cards: '21', ttt: '三目並べ',
    chessHow: 'あなたは白。', minesHow: 'タップで開く、旗でマーク。', cardsHow: '21を超えないように近づけて。配るのはわたし。', tttHow: 'あなたが×、わたしが○。',
    hit: 'ヒット', stand: 'スタンド', flag: '旗', you: 'あなた', her: 'カプリ',
    hello: ['遊ぶ？選んで、{name}。', '何かであなたに勝ちたい気分。', '定番ゲーム。大好き。'],
    start: ['よし、実力を見せて。', '準備して。', '勝たせてあげないよ。', '集中、{name}。'],
    think: ['うーん…', '考えさせて…', '面白い…', '計算中…'],
    youWin: ['あなたの勝ち…今回はね。', 'はいはい、上手だね。もう一回。', '負けちゃった。誰にも言わないでよ。', 'ナイスプレー、{name}！'],
    herWin: ['わたしの勝ち。当然。', 'はは。また今度ね。', '楽勝。', 'ネットランナー1、あなた0。'],
    draw: ['引き分け。勝ちも負けもなし。', '引き分け。リスペクト。', '引き分け…怪しいな。'],
    check: ['チェック。', 'キングに気をつけて。', 'チェックだよ、{name}。'],
    inCheck: ['おっと、チェック。やるね。', 'わたしのキングが…まあいいか。'],
    took: ['これはもらっとく。', '駒をありがと。', 'いただき。'],
    lost: ['ちょっと、それわたしのだったのに。', 'いいよ、見逃してあげる。', 'ふん。'],
    boom: ['ドカーン！はは、地雷。', '爆発したね。文字通り。', 'いたっ…今のは痛い。'],
    cleared: ['全部クリア！すごい。', '地雷ひとつも踏まなかった。上手だね。'],
    bust: ['超えちゃった。', '21オーバー！あなたの負け。'],
    herBust: ['超えちゃった…何も言わないで。', 'うわ、バースト。'],
    blackjack: ['いきなり21！ラッキー。', 'ブラックジャック。今のはきれいだった。'],
    hitLine: ['もう一枚？勇気あるね。', '危ないよ…'],
  },
  de: {
    title: 'Spiele', pick: 'Such dir ein Spiel aus', back: 'Menü', again: 'Nochmal', level: 'Schwierigkeit',
    stampYou: 'Du gewinnst', stampHer: 'Capri gewinnt', stampDraw: 'Unentschieden',
    pong: 'Ping Pong', rps: 'Schere, Stein, Papier',
    pongHow: 'Beweg deinen Schläger mit dem Finger. Wer zuerst 5 hat.', rpsHow: 'Best of 5. Ich wähle auch.',
    rock: 'Stein', paper: 'Papier', scissors: 'Schere', score: 'Punkte',
    herPoint: ['Mein Punkt.', 'Zu langsam.', 'Ha, den hast du nicht mal gesehen.'],
    yourPoint: ['Okay, der war gut.', 'Glück gehabt.', 'Hmpf. Dein Punkt.'],
    rpsTie: ['Dasselbe. Liest du meine Gedanken?', 'Unentschieden. Nochmal.'],
    rpsMine: ['Durchschaut.', 'Vorhersehbar.', 'Das war leicht.'],
    rpsYours: ['Woher wusstest du das?', 'Ugh. Na gut.', 'Okay, das hab ich nicht kommen sehen.'],
    easy: 'Leicht', normal: 'Normal', hard: 'Schwer',
    chess: 'Schach', mines: 'Minesweeper', cards: '21', ttt: 'Tic-Tac-Toe',
    chessHow: 'Du spielst Weiß.', minesHow: 'Tippen zum Aufdecken; mit der Flagge markieren.', cardsHow: 'Komm auf 21, ohne drüber zu gehen. Ich gebe.', tttHow: 'Du bist X, ich bin O.',
    hit: 'Karte', stand: 'Halten', flag: 'Flagge', you: 'Du', her: 'Capri',
    hello: ['Lust zu spielen? Such dir eins aus, {name}.', 'Ich hab Lust, dich in irgendwas zu schlagen.', 'Klassische Spiele. Ich liebe sie.'],
    start: ['Okay, zeig mal, was du drauf hast.', 'Mach dich bereit.', 'Ich lass dich nicht gewinnen.', 'Konzentration, {name}.'],
    think: ['Hmm…', 'Lass mich nachdenken…', 'Interessant…', 'Berechne…'],
    youWin: ['Du hast gewonnen… diesmal.', 'Okay, okay, du bist gut. Nochmal.', 'Du hast mich geschlagen. Sag’s keinem.', 'Gut gespielt, {name}!'],
    herWin: ['Ich hab gewonnen. Natürlich.', 'Ha. Nächstes Mal.', 'Das war leicht.', 'Netrunner 1, du 0.'],
    draw: ['Unentschieden. Keiner gewinnt, keiner verliert.', 'Unentschieden. Respekt.', 'Unentschieden… verdächtig.'],
    check: ['Schach.', 'Pass auf deinen König auf.', 'Schach, {name}.'],
    inCheck: ['Oh, Schach. Nicht schlecht.', 'Mein König… na gut.'],
    took: ['Die behalte ich.', 'Danke für die Figur.', 'Meins.'],
    lost: ['Hey, die gehörte mir.', 'Okay, das lass ich durchgehen.', 'Hmpf.'],
    boom: ['BUMM! Ha, eine Mine.', 'Du bist explodiert. Wortwörtlich.', 'Autsch… das tat weh.'],
    cleared: ['Du hast alles geräumt! Beeindruckend.', 'Keine einzige Mine. Du bist gut.'],
    bust: ['Du bist drüber.', 'Über 21! Du verlierst.'],
    herBust: ['Ich bin drüber… sag nichts.', 'Ugh, überkauft.'],
    blackjack: ['Sofort 21! Glück gehabt.', 'Blackjack. Okay, das war schön.'],
    hitLine: ['Noch eine? Mutig.', 'Riskant…'],
  },
  it: {
    title: 'Giochi', pick: 'Scegli un gioco', back: 'Menu', again: 'Ancora', level: 'Difficoltà',
    stampYou: 'Hai vinto', stampHer: 'Vince Capri', stampDraw: 'Pareggio',
    pong: 'Ping pong', rps: 'Sasso, carta, forbici',
    pongHow: 'Muovi la racchetta con il dito. Vince chi arriva a 5.', rpsHow: 'Al meglio di 5. Scelgo anch’io.',
    rock: 'Sasso', paper: 'Carta', scissors: 'Forbici', score: 'Punteggio',
    herPoint: ['Punto mio.', 'Troppo lento.', 'Ah, non l’hai nemmeno vista.'],
    yourPoint: ['Ok, quella era bella.', 'Fortuna.', 'Hmpf. Punto tuo.'],
    rpsTie: ['Uguale. Mi leggi nel pensiero?', 'Pari. Ancora.'],
    rpsMine: ['Ti ho letto.', 'Prevedibile.', 'Questa era facile.'],
    rpsYours: ['Come facevi a saperlo?', 'Uff. Va bene.', 'Ok, non me l’aspettavo.'],
    easy: 'Facile', normal: 'Normale', hard: 'Difficile',
    chess: 'Scacchi', mines: 'Campo minato', cards: '21', ttt: 'Tris',
    chessHow: 'Giochi col bianco.', minesHow: 'Tocca per aprire; usa la bandierina per segnare.', cardsHow: 'Arriva a 21 senza sballare. Do io le carte.', tttHow: 'Tu sei X, io sono O.',
    hit: 'Carta', stand: 'Sto', flag: 'Bandiera', you: 'Tu', her: 'Capri',
    hello: ['Giochiamo? Scegline uno, {name}.', 'Ho voglia di batterti a qualcosa.', 'Giochi classici. Li adoro.'],
    start: ['Ok, fammi vedere cosa sai fare.', 'Preparati.', 'Non ti lascio vincere.', 'Concentrati, {name}.'],
    think: ['Hmm…', 'Fammi pensare…', 'Interessante…', 'Calcolo…'],
    youWin: ['Hai vinto… stavolta.', 'Ok, ok, sei bravo. Ancora.', 'Mi hai battuta. Non dirlo a nessuno.', 'Ben giocato, {name}!'],
    herWin: ['Ho vinto. Ovviamente.', 'Ah. La prossima volta.', 'Facile.', 'Netrunner 1, tu 0.'],
    draw: ['Pareggio. Nessuno vince, nessuno perde.', 'Pareggio. Rispetto.', 'Pareggio… sospetto.'],
    check: ['Scacco.', 'Attento al tuo re.', 'Scacco, {name}.'],
    inCheck: ['Oh, scacco. Bella.', 'Il mio re… va bene.'],
    took: ['Questo lo tengo io.', 'Grazie per il pezzo.', 'Mio.'],
    lost: ['Ehi, quello era mio.', 'Ok, questa te la lascio passare.', 'Hmpf.'],
    boom: ['BUM! Ah, una mina.', 'Sei esploso. Letteralmente.', 'Ahi… ha fatto male.'],
    cleared: ['Hai sminato tutto! Impressionante.', 'Neanche una mina. Sei bravo.'],
    bust: ['Hai sballato.', 'Oltre 21! Hai perso.'],
    herBust: ['Ho sballato… non dire niente.', 'Uff, sballato.'],
    blackjack: ['21 subito! Che fortuna.', 'Blackjack. Ok, questa era bella.'],
    hitLine: ['Un’altra? Coraggioso.', 'Rischioso…'],
  },
}[lang];
// (1.11.0) three more games: Conecta 4, Memorama (her faces), Secuencia neural
const W_MORE = {
  es: {
    c4: 'Conecta 4', c4How: 'Cuatro en línea antes que yo. Tú amarillo.',
    c4Her: ['Esta vez empiezo yo.', 'Mi turno primero. Mira y aprende.'], c4You: 'Empiezas tú.',
    memo: 'Memorama', memoHow: 'Parejas de mis caras. Por turnos, yo también recuerdo.',
    simon: 'Secuencia neural', simonHow: 'Repite la secuencia. Supera mi marca.',
    memoMine: ['Pareja. Mía.', 'Te dije que me acuerdo de todo.', 'Fácil.'],
    memoYours: ['Ok, buena memoria.', 'Hmph. Esa me la sabía.', 'Bien visto.'],
    memoMiss: ['Uy, no.', 'Juraría que estaba ahí…', 'Ups.'],
    simonWatch: ['Mira bien.', 'Atención…', 'Sigue el patrón.'],
    simonGo: ['Tu turno.', 'Ahora tú.', 'Repítela.'],
    simonGood: ['Bien. Otra más larga.', 'Nada mal.', 'Sigue así.'],
    simonFail: ['Te perdiste en la ronda {n}.', 'Error en la {n}. Mi chip no se equivoca.'],
    simonGoal: 'Mi marca: {n}', round: 'Ronda',
  },
  en: {
    c4: 'Connect 4', c4How: 'Four in a row before me. You’re yellow.',
    c4Her: ['This time I go first.', 'Me first. Watch and learn.'], c4You: 'You go first.',
    memo: 'Memory', memoHow: 'Pairs of my faces. Taking turns, I remember too.',
    simon: 'Neural sequence', simonHow: 'Repeat the sequence. Beat my record.',
    memoMine: ['Pair. Mine.', 'Told you I remember everything.', 'Easy.'],
    memoYours: ['Ok, good memory.', 'Hmph. I knew that one.', 'Nice catch.'],
    memoMiss: ['Nope.', 'I swear it was there…', 'Oops.'],
    simonWatch: ['Watch closely.', 'Eyes on me…', 'Follow the pattern.'],
    simonGo: ['Your turn.', 'Now you.', 'Repeat it.'],
    simonGood: ['Good. A longer one.', 'Not bad.', 'Keep going.'],
    simonFail: ['You lost it in round {n}.', 'Wrong in round {n}. My chip doesn’t miss.'],
    simonGoal: 'My record: {n}', round: 'Round',
  },
  fr: {
    c4: 'Puissance 4', c4How: 'Quatre alignés avant moi. Tu es jaune.',
    c4Her: ['Cette fois, je commence.', 'Moi d’abord. Regarde et apprends.'], c4You: 'Tu commences.',
    memo: 'Memory', memoHow: 'Des paires de mes visages. Chacun son tour, je me souviens aussi.',
    simon: 'Séquence neurale', simonHow: 'Répète la séquence. Bats mon record.',
    memoMine: ['Paire. À moi.', 'Je t’avais dit que je me souviens de tout.', 'Facile.'],
    memoYours: ['Ok, bonne mémoire.', 'Hmph. Je la connaissais.', 'Bien vu.'],
    memoMiss: ['Raté.', 'J’aurais juré qu’elle était là…', 'Oups.'],
    simonWatch: ['Regarde bien.', 'Attention…', 'Suis le motif.'],
    simonGo: ['À toi.', 'Maintenant toi.', 'Répète.'],
    simonGood: ['Bien. Une plus longue.', 'Pas mal.', 'Continue.'],
    simonFail: ['Perdu à la manche {n}.', 'Erreur à la manche {n}. Ma puce ne rate jamais.'],
    simonGoal: 'Mon record : {n}', round: 'Manche',
  },
  pt: {
    c4: 'Lig 4', c4How: 'Quatro em linha antes de mim. Você é amarelo.',
    c4Her: ['Desta vez eu começo.', 'Eu primeiro. Olha e aprende.'], c4You: 'Você começa.',
    memo: 'Jogo da memória', memoHow: 'Pares das minhas caras. Por turnos, eu também lembro.',
    simon: 'Sequência neural', simonHow: 'Repita a sequência. Supere meu recorde.',
    memoMine: ['Par. Meu.', 'Eu disse que lembro de tudo.', 'Fácil.'],
    memoYours: ['Ok, boa memória.', 'Hmph. Essa eu sabia.', 'Boa.'],
    memoMiss: ['Ih, não.', 'Juro que estava ali…', 'Ops.'],
    simonWatch: ['Olha bem.', 'Atenção…', 'Siga o padrão.'],
    simonGo: ['Sua vez.', 'Agora você.', 'Repete.'],
    simonGood: ['Boa. Uma mais longa.', 'Nada mal.', 'Continua.'],
    simonFail: ['Você se perdeu na rodada {n}.', 'Erro na rodada {n}. Meu chip não erra.'],
    simonGoal: 'Meu recorde: {n}', round: 'Rodada',
  },
  ru: {
    c4: 'Четыре в ряд', c4How: 'Собери четыре в ряд раньше меня. Ты жёлтые.',
    c4Her: ['На этот раз начинаю я.', 'Я первая. Смотри и учись.'], c4You: 'Ты начинаешь.',
    memo: 'Мемори', memoHow: 'Пары моих лиц. По очереди, я тоже запоминаю.',
    simon: 'Нейропоследовательность', simonHow: 'Повтори последовательность. Побей мой рекорд.',
    memoMine: ['Пара. Моя.', 'Я же говорила, что всё помню.', 'Легко.'],
    memoYours: ['Ок, хорошая память.', 'Хмф. Я её знала.', 'Неплохо.'],
    memoMiss: ['Не-а.', 'Клянусь, она была тут…', 'Упс.'],
    simonWatch: ['Смотри внимательно.', 'Внимание…', 'Следи за узором.'],
    simonGo: ['Твой ход.', 'Теперь ты.', 'Повтори.'],
    simonGood: ['Хорошо. Длиннее.', 'Неплохо.', 'Продолжай.'],
    simonFail: ['Ты сбился в раунде {n}.', 'Ошибка в раунде {n}. Мой чип не ошибается.'],
    simonGoal: 'Мой рекорд: {n}', round: 'Раунд',
  },
  vi: {
    c4: 'Connect 4', c4How: 'Xếp bốn quân liền trước mình. Bạn là màu vàng.',
    c4Her: ['Lần này mình đi trước.', 'Mình trước nhé. Xem và học đi.'], c4You: 'Bạn đi trước.',
    memo: 'Trí nhớ', memoHow: 'Các cặp gương mặt của mình. Lần lượt nhau, mình cũng nhớ đấy.',
    simon: 'Chuỗi thần kinh', simonHow: 'Lặp lại chuỗi. Phá kỷ lục của mình.',
    memoMine: ['Một cặp. Của mình.', 'Đã bảo mình nhớ hết mà.', 'Dễ ợt.'],
    memoYours: ['Được, trí nhớ tốt đấy.', 'Hừ. Mình biết cái đó mà.', 'Bắt hay đấy.'],
    memoMiss: ['Không phải.', 'Mình thề nó ở đó mà…', 'Ối.'],
    simonWatch: ['Nhìn kỹ nhé.', 'Nhìn mình nè…', 'Theo mẫu nhé.'],
    simonGo: ['Tới lượt bạn.', 'Giờ tới bạn.', 'Lặp lại đi.'],
    simonGood: ['Tốt. Dài hơn nhé.', 'Không tệ.', 'Tiếp tục.'],
    simonFail: ['Bạn sai ở vòng {n}.', 'Sai ở vòng {n}. Chip của mình không bao giờ sai.'],
    simonGoal: 'Kỷ lục của mình: {n}', round: 'Vòng',
  },
  ja: {
    c4: 'コネクトフォー', c4How: 'わたしより先に4つ並べて。あなたは黄色。',
    c4Her: ['今回はわたしが先。', 'わたしから。見て覚えて。'], c4You: 'あなたが先。',
    memo: '神経衰弱', memoHow: 'わたしの顔のペア。交代でね、わたしも覚えてるよ。',
    simon: 'ニューラルシーケンス', simonHow: '順番を繰り返して。わたしの記録を破って。',
    memoMine: ['ペア。わたしの。', '全部覚えてるって言ったでしょ。', '楽勝。'],
    memoYours: ['おお、記憶力いいね。', 'ふん。それ知ってたのに。', 'ナイス。'],
    memoMiss: ['ハズレ。', '絶対そこだったのに…', 'おっと。'],
    simonWatch: ['よく見てて。', 'こっち見て…', 'パターンを追って。'],
    simonGo: ['あなたの番。', '次はあなた。', '繰り返して。'],
    simonGood: ['いいね。もっと長くするよ。', '悪くない。', 'その調子。'],
    simonFail: ['{n}ラウンドで間違えたね。', '{n}ラウンドでミス。わたしのチップは間違えないよ。'],
    simonGoal: 'わたしの記録：{n}', round: 'ラウンド',
  },
  de: {
    c4: 'Vier gewinnt', c4How: 'Vier in einer Reihe vor mir. Du bist Gelb.',
    c4Her: ['Diesmal fange ich an.', 'Ich zuerst. Schau und lern.'], c4You: 'Du fängst an.',
    memo: 'Memory', memoHow: 'Paare meiner Gesichter. Abwechselnd, ich merk mir auch alles.',
    simon: 'Neuronale Sequenz', simonHow: 'Wiederhol die Sequenz. Schlag meinen Rekord.',
    memoMine: ['Paar. Meins.', 'Hab doch gesagt, ich merk mir alles.', 'Leicht.'],
    memoYours: ['Okay, gutes Gedächtnis.', 'Hmpf. Das wusste ich.', 'Gut erwischt.'],
    memoMiss: ['Nope.', 'Ich schwör, es war da…', 'Ups.'],
    simonWatch: ['Schau genau hin.', 'Augen auf mich…', 'Folge dem Muster.'],
    simonGo: ['Du bist dran.', 'Jetzt du.', 'Wiederhol es.'],
    simonGood: ['Gut. Eine längere.', 'Nicht schlecht.', 'Weiter so.'],
    simonFail: ['Du hast es in Runde {n} verloren.', 'Falsch in Runde {n}. Mein Chip irrt sich nie.'],
    simonGoal: 'Mein Rekord: {n}', round: 'Runde',
  },
  it: {
    c4: 'Forza 4', c4How: 'Quattro in fila prima di me. Tu sei il giallo.',
    c4Her: ['Stavolta comincio io.', 'Prima io. Guarda e impara.'], c4You: 'Cominci tu.',
    memo: 'Memory', memoHow: 'Coppie delle mie facce. A turno, anch’io ricordo.',
    simon: 'Sequenza neurale', simonHow: 'Ripeti la sequenza. Batti il mio record.',
    memoMine: ['Coppia. Mia.', 'Te l’avevo detto che ricordo tutto.', 'Facile.'],
    memoYours: ['Ok, bella memoria.', 'Hmpf. Quella la sapevo.', 'Bella presa.'],
    memoMiss: ['No.', 'Giuro che era lì…', 'Ops.'],
    simonWatch: ['Guarda bene.', 'Occhi su di me…', 'Segui lo schema.'],
    simonGo: ['Tocca a te.', 'Ora tu.', 'Ripetila.'],
    simonGood: ['Bene. Una più lunga.', 'Niente male.', 'Continua.'],
    simonFail: ['L’hai persa al round {n}.', 'Sbagliato al round {n}. Il mio chip non sbaglia.'],
    simonGoal: 'Il mio record: {n}', round: 'Round',
  },
};
Object.assign(W, W_MORE[lang] || W_MORE.es);
// 1.16.0: light word game. The lists stay on-device and are intentionally short so
// the game works offline on modest phones. Every supported language has its own list.
const HANGMAN_WORDS = {
  es: [
    ['netrunner', 'Hackea redes desde su propia cabeza.'],
    ['cyberdeck', 'Tu equipo para entrar a la red.'],
    ['sandevistan', 'Acelera el mundo a tu alrededor.'],
    ['monofilamento', 'Un cable tan fino que corta todo.'],
    ['ciberpsicosis', 'Lo que pasa cuando el implante gana.'],
    ['braindance', 'Grabación de sensaciones para revivir.'],
    ['implante', 'Lo llevas bajo la piel.'],
    ['hackeo', 'Entrar donde no debes.'],
    ['arasaka', 'La megacorp que manda en la ciudad.'],
    ['maelstrom', 'Una pandilla de Night City.'],
    ['choomba', 'Amigo de la calle, de los de verdad.'],
    ['eddies', 'Lo que ganas y gastas en la ciudad.'],
    ['nightcity', 'La ciudad que nunca duerme.'],
    ['lucy', 'Netrunner que sueña con la luna.'],
    ['david', 'Mercenario de corazón grande.'],
    ['rebecca', 'Pistolera de lengua afilada.'],
    ['kiwi', 'Una amiga del equipo.'],
    ['mantis', 'Cuchillas en los brazos.'],
    ['naruto', 'Ninja que quiere ser Hokage.'],
    ['rasengan', 'Esfera de chakra que gira.'],
    ['sharingan', 'Ojo que copia técnicas.'],
    ['hokage', 'El líder de la aldea.'],
    ['goku', 'Saiyajin que nunca se rinde.'],
    ['kamehameha', 'Onda de energía desde las manos.'],
    ['luffy', 'Quiere ser el Rey de los Piratas.'],
    ['nakama', 'Compañeros de viaje.'],
    ['titan', 'Gigante detrás del muro.'],
    ['espada', 'Hoja de los espadachines.'],
    ['evangelion', 'Mecha que pilotan niños.'],
    ['shinji', 'Piloto que duda demasiado.'],
    ['deathnote', 'Cuaderno que mata con un nombre.'],
    ['kira', 'El justiciero del cuaderno.'],
    ['ghibli', 'El estudio de Miyazaki.'],
    ['totoro', 'Espíritu del bosque, grande y peludo.'],
    ['pikachu', 'Ratón eléctrico y amarillo.'],
    ['tanjiro', 'Cazador de demonios con cicatriz.'],
    ['nezuko', 'Hermana que se volvió demonio.'],
    ['demonio', 'Ser de la noche que te persigue.'],
    ['otaku', 'Fan de todo lo japonés.'],
    ['senpai', 'El que llegó antes que tú.'],
    ['kawaii', 'Tan tierno que desarma.'],
    ['manga', 'Cómic japonés.'],
    ['waifu', 'Tu personaje favorito.'],
    ['anime', 'Dibujos animados japoneses.'],
    ['neon', 'Una luz que Capri adora.'], ['circuito', 'Por aquí viaja la señal.'], ['mascara', 'Oculta una identidad.'], ['estrella', 'Brilla lejos, pero la ves.'], ['pixel', 'Pequeño punto de una pantalla.']],
  en: [
    ['netrunner', 'Hacks networks with a brain deck.'],
    ['cyberdeck', 'Your rig for getting into the net.'],
    ['sandevistan', 'Speeds up the world around you.'],
    ['monofilament', 'A wire so thin it cuts anything.'],
    ['cyberpsychosis', 'What happens when the implant wins.'],
    ['braindance', 'Replays what someone else felt.'],
    ['implant', 'You carry it under the skin.'],
    ['hack', 'Getting in where you should not.'],
    ['arasaka', 'The megacorp that runs the city.'],
    ['maelstrom', 'A gang from Night City.'],
    ['choomba', 'A street friend, the real kind.'],
    ['eddies', 'What you earn and spend in the city.'],
    ['nightcity', 'The city that never sleeps.'],
    ['lucy', 'A netrunner who dreams of the moon.'],
    ['david', 'A mercenary with a big heart.'],
    ['rebecca', 'A gunner with a big mouth.'],
    ['kiwi', 'A friend on the crew.'],
    ['mantis', 'Blades in her arms.'],
    ['naruto', 'A ninja who wants to be Hokage.'],
    ['rasengan', 'A spinning ball of chakra.'],
    ['sharingan', 'An eye that copies techniques.'],
    ['hokage', 'The leader of the village.'],
    ['goku', 'A Saiyan who never gives up.'],
    ['kamehameha', 'A wave of energy from the hands.'],
    ['luffy', 'Wants to be the Pirate King.'],
    ['nakama', 'Friends who sail with you.'],
    ['titan', 'A giant behind the wall.'],
    ['sword', 'The blade of a swordsman.'],
    ['evangelion', 'A mecha piloted by kids.'],
    ['shinji', 'A pilot who doubts too much.'],
    ['deathnote', 'A notebook that kills by name.'],
    ['kira', 'The judge of the notebook.'],
    ['ghibli', 'The studio behind Totoro.'],
    ['totoro', 'A big, fluffy forest spirit.'],
    ['pikachu', 'A yellow electric mouse.'],
    ['tanjiro', 'A demon hunter with a scar.'],
    ['nezuko', 'A sister who became a demon.'],
    ['demon', 'A night creature that hunts you.'],
    ['otaku', 'A fan of all things Japanese.'],
    ['senpai', 'The one who came before you.'],
    ['kawaii', 'Cute enough to disarm you.'],
    ['manga', 'Japanese comics.'],
    ['waifu', 'Your favorite character.'],
    ['anime', 'Japanese animation.'],
    ['neon', 'A light Capri loves.'], ['circuit', 'The signal travels here.'], ['mask', 'It hides an identity.'], ['star', 'It shines far away.'], ['pixel', 'A tiny screen dot.']],
  fr: [
    ['netrunner', 'Il pirate les réseaux depuis son crâne.'],
    ['cyberdeck', 'Ton matériel pour entrer dans le réseau.'],
    ['sandevistan', 'Accélère le monde autour de toi.'],
    ['monofilament', 'Un fil si fin qu’il coupe tout.'],
    ['cyberpsychose', 'Ce qui arrive quand l’implant gagne.'],
    ['braindance', 'Enregistrement de sensations à revivre.'],
    ['implant', 'Tu le portes sous la peau.'],
    ['hack', 'Entrer là où tu ne devrais pas.'],
    ['arasaka', 'La mégacorp qui dirige la ville.'],
    ['maelstrom', 'Un gang de Night City.'],
    ['choomba', 'Un pote de la rue, pour de vrai.'],
    ['eddies', 'Ce que tu gagnes et dépenses en ville.'],
    ['nightcity', 'La ville qui ne dort jamais.'],
    ['lucy', 'Une netrunneuse qui rêve de la lune.'],
    ['david', 'Un mercenaire au grand cœur.'],
    ['rebecca', 'Une tireuse à la grande gueule.'],
    ['kiwi', 'Une amie de l’équipe.'],
    ['mantis', 'Des lames au bout des bras.'],
    ['naruto', 'Un ninja qui rêve d’être Hokage.'],
    ['rasengan', 'Une sphère de chakra qui tourne.'],
    ['sharingan', 'Un œil qui copie les techniques.'],
    ['hokage', 'Le chef du village.'],
    ['goku', 'Un Saiyan qui ne lâche jamais.'],
    ['kamehameha', 'Une vague d’énergie des mains.'],
    ['luffy', 'Veut devenir le Roi des pirates.'],
    ['nakama', 'Des compagnons de route.'],
    ['titan', 'Un géant derrière le mur.'],
    ['epee', 'La lame d’un bretteur.'],
    ['evangelion', 'Un mecha piloté par des enfants.'],
    ['shinji', 'Un pilote qui doute beaucoup.'],
    ['deathnote', 'Un carnet qui tue avec un nom.'],
    ['kira', 'Le justicier du carnet.'],
    ['ghibli', 'Le studio de Miyazaki.'],
    ['totoro', 'Un gros esprit de la forêt, tout doux.'],
    ['pikachu', 'Une souris jaune électrique.'],
    ['tanjiro', 'Un chasseur de démons à cicatrice.'],
    ['nezuko', 'Une sœur devenue démon.'],
    ['demon', 'Une créature de la nuit qui te traque.'],
    ['otaku', 'Fan de tout ce qui est japonais.'],
    ['senpai', 'Celui qui est là depuis plus longtemps.'],
    ['kawaii', 'Trop mignon pour résister.'],
    ['manga', 'Une bande dessinée japonaise.'],
    ['waifu', 'Ton personnage préféré.'],
    ['anime', 'Dessins animés japonais.'],
    ['neon', 'Une lumière que Capri adore.'], ['circuit', 'Le signal passe par ici.'], ['masque', 'Il cache une identité.'], ['etoile', 'Elle brille au loin.'], ['pixel', 'Un petit point de l’écran.']],
  pt: [
    ['netrunner', 'Invade redes com a própria mente.'],
    ['cyberdeck', 'Seu equipamento para invadir a rede.'],
    ['sandevistan', 'Acelera o mundo ao seu redor.'],
    ['monofilamento', 'Um fio tão fino que corta tudo.'],
    ['ciberpsicose', 'O que acontece quando o implante vence.'],
    ['braindance', 'Gravação de sensações para reviver.'],
    ['implante', 'Você carrega sob a pele.'],
    ['hack', 'Entrar onde você não deveria.'],
    ['arasaka', 'A megacorp que manda na cidade.'],
    ['maelstrom', 'Gangue de Night City.'],
    ['choomba', 'Amigo de rua, de verdade.'],
    ['eddies', 'O que você ganha e gasta na cidade.'],
    ['nightcity', 'A cidade que nunca dorme.'],
    ['lucy', 'Netrunner que sonha com a lua.'],
    ['david', 'Mercenário de coração grande.'],
    ['rebecca', 'Pistoleira de língua afiada.'],
    ['kiwi', 'Amiga da equipe.'],
    ['mantis', 'Lâminas nos braços.'],
    ['naruto', 'Ninja que quer ser Hokage.'],
    ['rasengan', 'Esfera de chakra que gira.'],
    ['sharingan', 'Olho que copia técnicas.'],
    ['hokage', 'O líder da vila.'],
    ['goku', 'Saiyajin que nunca desiste.'],
    ['kamehameha', 'Onda de energia das mãos.'],
    ['luffy', 'Quer ser o Rei dos Piratas.'],
    ['nakama', 'Companheiros de viagem.'],
    ['titan', 'Gigante atrás do muro.'],
    ['espada', 'Lâmina de espadachim.'],
    ['evangelion', 'Robô pilotado por crianças.'],
    ['shinji', 'Piloto que duvida demais.'],
    ['deathnote', 'Caderno que mata com um nome.'],
    ['kira', 'Justiceiro do caderno.'],
    ['ghibli', 'Estúdio do Miyazaki.'],
    ['totoro', 'Espírito da floresta, gordo e peludo.'],
    ['pikachu', 'Ratinho elétrico e amarelo.'],
    ['tanjiro', 'Caçador de demônios com cicatriz.'],
    ['nezuko', 'Irmã que virou demônio.'],
    ['demonio', 'Ser da noite que te persegue.'],
    ['otaku', 'Fã de tudo que é japonês.'],
    ['senpai', 'Quem chegou antes de você.'],
    ['kawaii', 'Fofo a ponto de desarmar.'],
    ['manga', 'Quadrinho japonês.'],
    ['waifu', 'Seu personagem favorito.'],
    ['anime', 'Desenhos animados japoneses.'],
    ['neon', 'Uma luz que Capri adora.'], ['circuito', 'O sinal passa por aqui.'], ['mascara', 'Esconde uma identidade.'], ['estrela', 'Brilha lá longe.'], ['pixel', 'Um pontinho da tela.']],
  ru: [['neon', 'Свет, который любит Капри.'], ['kontur', 'По нему идёт сигнал.'], ['maska', 'Скрывает личность.'], ['zvezda', 'Сияет далеко.'], ['piksel', 'Маленькая точка экрана.']],
  vi: [
    ['netrunner', 'Xâm nhập mạng bằng đầu óc.'],
    ['cyberdeck', 'Thiết bị để xâm nhập mạng.'],
    ['sandevistan', 'Làm bạn nhanh hơn cả thế giới.'],
    ['monofilament', 'Sợi dây mảnh đến mức cắt được mọi thứ.'],
    ['braindance', 'Ghi lại cảm giác của người khác.'],
    ['cayghep', 'Thứ bạn mang dưới da.'],
    ['hack', 'Vào nơi bạn không nên vào.'],
    ['arasaka', 'Tập đoàn lớn điều hành thành phố.'],
    ['maelstrom', 'Băng nhóm ở Night City.'],
    ['choomba', 'Bạn đường phố, thật sự.'],
    ['eddies', 'Tiền kiếm được và tiêu ở thành phố.'],
    ['nightcity', 'Thành phố không bao giờ ngủ.'],
    ['lucy', 'Hacker mơ về mặt trăng.'],
    ['david', 'Lính đánh thuê trái tim lớn.'],
    ['mantis', 'Lưỡi dao trên tay.'],
    ['naruto', 'Ninja muốn thành Hokage.'],
    ['rasengan', 'Quả cầu chakra xoay tròn.'],
    ['sharingan', 'Mắt sao chép kỹ thuật.'],
    ['hokage', 'Người đứng đầu làng.'],
    ['goku', 'Saiyan không bao giờ bỏ cuộc.'],
    ['kamehameha', 'Luồng năng lượng từ tay.'],
    ['luffy', 'Muốn thành Vua Hải Tặc.'],
    ['nakama', 'Những người bạn đồng hành.'],
    ['titan', 'Người khổng lồ sau bức tường.'],
    ['kiem', 'Lưỡi kiếm của kiếm sĩ.'],
    ['evangelion', 'Robot do trẻ em lái.'],
    ['shinji', 'Phi công hay do dự.'],
    ['deathnote', 'Cuốn sổ giết người bằng tên.'],
    ['kira', 'Người phán xét trong sổ.'],
    ['totoro', 'Thần rừng to và lông xù.'],
    ['pikachu', 'Chuột điện màu vàng.'],
    ['tanjiro', 'Thợ săn quỷ có vết sẹo.'],
    ['nezuko', 'Em gái hóa thành quỷ.'],
    ['quy', 'Sinh vật đêm săn bạn.'],
    ['otaku', 'Fan mọi thứ của Nhật.'],
    ['senpai', 'Người đi trước bạn.'],
    ['kawaii', 'Dễ thương đến mức đánh gục.'],
    ['manga', 'Truyện tranh Nhật.'],
    ['waifu', 'Nhân vật yêu thích của bạn.'],
    ['anime', 'Phim hoạt hình Nhật.'],
    ['neon', 'Ánh sáng Capri thích.'], ['mach', 'Tín hiệu đi qua đây.'], ['matna', 'Nó che giấu danh tính.'], ['ngoisao', 'Tỏa sáng ở xa.'], ['pixel', 'Một chấm nhỏ trên màn hình.']],
  ja: [['neon', 'カプリが好きな光。'], ['kairo', '信号が通る道。'], ['mask', '正体を隠すもの。'], ['hoshi', '遠くで輝くもの。'], ['pixel', '画面の小さな点。']],
  de: [
    ['netrunner', 'Hackt Netze mit dem eigenen Kopf.'],
    ['cyberdeck', 'Dein Gerät für das Netz.'],
    ['sandevistan', 'Beschleunigt die Welt um dich herum.'],
    ['monofilament', 'Ein Draht, der alles durchschneidet.'],
    ['cyberpsychose', 'Wenn das Implantat gewinnt.'],
    ['braindance', 'Aufnahme fremder Sinneseindrücke.'],
    ['implantat', 'Trägst du unter der Haut.'],
    ['hack', 'Rein, wo du nicht sollst.'],
    ['arasaka', 'Der Megakonzern, der die Stadt regiert.'],
    ['maelstrom', 'Gang aus Night City.'],
    ['choomba', 'Ein Kumpel von der Straße.'],
    ['eddies', 'Was du in der Stadt verdienst und ausgibst.'],
    ['nightcity', 'Die Stadt, die nie schläft.'],
    ['lucy', 'Netrunnerin, die vom Mond träumt.'],
    ['david', 'Söldner mit großem Herz.'],
    ['rebecca', 'Schützin mit großer Klappe.'],
    ['kiwi', 'Eine Freundin aus dem Team.'],
    ['mantis', 'Klingen an den Armen.'],
    ['naruto', 'Ninja, der Hokage werden will.'],
    ['rasengan', 'Eine kreisende Chakra-Kugel.'],
    ['sharingan', 'Ein Auge, das Techniken kopiert.'],
    ['hokage', 'Der Anführer des Dorfes.'],
    ['goku', 'Ein Saiyajin, der nie aufgibt.'],
    ['kamehameha', 'Energiewelle aus den Händen.'],
    ['luffy', 'Will der Piratenkönig werden.'],
    ['nakama', 'Gefährten auf der Reise.'],
    ['titan', 'Ein Riese hinter der Mauer.'],
    ['schwert', 'Klinge eines Schwertkämpfers.'],
    ['evangelion', 'Mecha, gesteuert von Kindern.'],
    ['shinji', 'Ein Pilot, der zweifelt.'],
    ['deathnote', 'Ein Heft, das mit Namen tötet.'],
    ['kira', 'Der Richter aus dem Heft.'],
    ['ghibli', 'Miyazakis Studio.'],
    ['totoro', 'Gewaltiger, flauschiger Waldgeist.'],
    ['pikachu', 'Gelbe elektrische Maus.'],
    ['tanjiro', 'Dämonenjäger mit Narbe.'],
    ['nezuko', 'Schwester, die zum Dämon wurde.'],
    ['damon', 'Nachtwesen, das dich jagt.'],
    ['otaku', 'Fan von allem Japanischen.'],
    ['senpai', 'Der, der vor dir da war.'],
    ['kawaii', 'So süß, dass es entwaffnet.'],
    ['manga', 'Japanischer Comic.'],
    ['waifu', 'Dein Lieblingscharakter.'],
    ['anime', 'Japanische Zeichentrickserie.'],
    ['neon', 'Ein Licht, das Capri liebt.'], ['schaltkreis', 'Hier reist das Signal.'], ['maske', 'Sie verbirgt eine Identität.'], ['stern', 'Er leuchtet weit weg.'], ['pixel', 'Ein kleiner Bildschirmpunkt.']],
  it: [
    ['netrunner', 'Entra nelle reti con la testa.'],
    ['cyberdeck', 'Il tuo strumento per la rete.'],
    ['sandevistan', 'Accelera il mondo intorno a te.'],
    ['monofilamento', 'Un filo così sottile da tagliare tutto.'],
    ['ciberpsicosi', 'Succede quando l’impianto vince.'],
    ['braindance', 'Registrazione di sensazioni da rivivere.'],
    ['impianto', 'Lo porti sotto pelle.'],
    ['hack', 'Entrare dove non dovresti.'],
    ['arasaka', 'La megacorp che comanda la città.'],
    ['maelstrom', 'Una gang di Night City.'],
    ['choomba', 'Amico di strada, quello vero.'],
    ['eddies', 'Quello che guadagni e spendi in città.'],
    ['nightcity', 'La città che non dorme mai.'],
    ['lucy', 'Netrunner che sogna la luna.'],
    ['david', 'Mercenario dal cuore grande.'],
    ['rebecca', 'Pistolera dalla lingua lunga.'],
    ['kiwi', 'Un’amica della squadra.'],
    ['mantis', 'Lame sulle braccia.'],
    ['naruto', 'Ninja che vuole diventare Hokage.'],
    ['rasengan', 'Sfera di chakra che gira.'],
    ['sharingan', 'Occhio che copia le tecniche.'],
    ['hokage', 'Il capo del villaggio.'],
    ['goku', 'Saiyan che non si arrende mai.'],
    ['kamehameha', 'Onda di energia dalle mani.'],
    ['luffy', 'Vuole diventare il Re dei pirati.'],
    ['nakama', 'Compagni di viaggio.'],
    ['titan', 'Gigante dietro il muro.'],
    ['spada', 'Lama dello spadaccino.'],
    ['evangelion', 'Mecha guidato da ragazzi.'],
    ['shinji', 'Pilota che dubita troppo.'],
    ['deathnote', 'Quaderno che uccide con un nome.'],
    ['kira', 'Il giustiziere del quaderno.'],
    ['ghibli', 'Lo studio di Miyazaki.'],
    ['totoro', 'Spirito del bosco, grosso e peloso.'],
    ['pikachu', 'Topo elettrico e giallo.'],
    ['tanjiro', 'Cacciatore di demoni con la cicatrice.'],
    ['nezuko', 'Sorella diventata demone.'],
    ['demone', 'Creatura della notte che ti caccia.'],
    ['otaku', 'Fan di tutto ciò che è giapponese.'],
    ['senpai', 'Chi è arrivato prima di te.'],
    ['kawaii', 'Così carino da disarmarti.'],
    ['manga', 'Fumetto giapponese.'],
    ['waifu', 'Il tuo personaggio preferito.'],
    ['anime', 'Cartoni animati giapponesi.'],
    ['neon', 'Una luce che Capri adora.'], ['circuito', 'Qui viaggia il segnale.'], ['maschera', 'Nasconde un’identità.'], ['stella', 'Brilla lontano.'], ['pixel', 'Un piccolo punto dello schermo.']],
};
const HANGMAN_TEXT = {
  es: { name: 'Ahorcado', how: 'Adivina la palabra antes de quedarte sin intentos.', hint: 'Pista', lives: 'Intentos', score: 'Puntos', win: 'Bien jugado. La palabra era', lose: 'Te quedaste sin intentos. Era', used: 'Usadas' },
  en: { name: 'Hangman', how: 'Guess the word before you run out of tries.', hint: 'Hint', lives: 'Tries', score: 'Score', win: 'Nice. The word was', lose: 'Out of tries. It was', used: 'Used' },
  fr: { name: 'Pendu', how: 'Trouve le mot avant de perdre tes essais.', hint: 'Indice', lives: 'Essais', score: 'Score', win: 'Bien joué. Le mot était', lose: 'Plus d’essais. C’était', used: 'Utilisées' },
  pt: { name: 'Forca', how: 'Adivinhe a palavra antes de acabar as tentativas.', hint: 'Dica', lives: 'Tentativas', score: 'Pontos', win: 'Boa. A palavra era', lose: 'Acabaram as tentativas. Era', used: 'Usadas' },
  ru: { name: 'Виселица', how: 'Угадай слово, пока не кончились попытки.', hint: 'Подсказка', lives: 'Попытки', score: 'Очки', win: 'Отлично. Слово было', lose: 'Попытки закончились. Это было', used: 'Использованы' },
  vi: { name: 'Treo cổ', how: 'Đoán từ trước khi hết lượt.', hint: 'Gợi ý', lives: 'Lượt', score: 'Điểm', win: 'Hay lắm. Từ là', lose: 'Hết lượt. Từ là', used: 'Đã dùng' },
  ja: { name: 'ハングマン', how: '残りの回数がなくなる前に言葉を当てよう。', hint: 'ヒント', lives: '回数', score: 'スコア', win: 'いいね。答えは', lose: '回数切れ。答えは', used: '使用済み' },
  de: { name: 'Galgenmännchen', how: 'Errate das Wort, bevor die Versuche ausgehen.', hint: 'Tipp', lives: 'Versuche', score: 'Punkte', win: 'Gut gespielt. Das Wort war', lose: 'Keine Versuche mehr. Es war', used: 'Benutzt' },
  it: { name: 'Impiccato', how: 'Indovina la parola prima di finire i tentativi.', hint: 'Indizio', lives: 'Tentativi', score: 'Punti', win: 'Brava. La parola era', lose: 'Tentativi finiti. Era', used: 'Usate' },
};
const gameText = (id) => HANGMAN_TEXT[lang]?.[id] || HANGMAN_TEXT.es[id];
Object.assign(W, { hangman: gameText('name'), hangmanHow: gameText('how') });
const TETRIS_TEXT = {
  es: { name: 'Tetris', how: 'Completa líneas. Usa botones o teclado.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Nivel', score: 'Puntos', over: 'Fin de partida' },
  en: { name: 'Tetris', how: 'Clear lines. Use buttons or keyboard.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Level', score: 'Score', over: 'Game over' },
  fr: { name: 'Tetris', how: 'Fais des lignes. Utilise les boutons ou le clavier.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Niveau', score: 'Score', over: 'Fin de partie' },
  pt: { name: 'Tetris', how: 'Complete linhas. Use botões ou teclado.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Nível', score: 'Pontos', over: 'Fim de jogo' },
  ru: { name: 'Тетрис', how: 'Собирай линии. Используй кнопки или клавиатуру.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Уровень', score: 'Очки', over: 'Игра окончена' },
  vi: { name: 'Tetris', how: 'Xóa hàng. Dùng nút hoặc bàn phím.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Cấp', score: 'Điểm', over: 'Hết ván' },
  ja: { name: 'テトリス', how: 'ラインを消そう。ボタンかキーボードで操作。', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'レベル', score: 'スコア', over: 'ゲームオーバー' },
  de: { name: 'Tetris', how: 'Vervollständige Reihen. Nutze Tasten oder Tastatur.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Level', score: 'Punkte', over: 'Spiel vorbei' },
  it: { name: 'Tetris', how: 'Completa le righe. Usa pulsanti o tastiera.', left: '◀', right: '▶', drop: '▼', rotate: '↻', level: 'Livello', score: 'Punti', over: 'Partita finita' },
};
const tetrisText = TETRIS_TEXT[lang] || TETRIS_TEXT.es;
Object.assign(W, { tetris: tetrisText.name, tetrisHow: tetrisText.how });
const PINBALL_TEXT = {
  es: { name: 'Pinball', how: 'Mueve las paletas y mantén la bola en juego.', left: '◀', right: '▶', score: 'Puntos', over: 'Fin de partida' },
  en: { name: 'Pinball', how: 'Move the flippers and keep the ball alive.', left: '◀', right: '▶', score: 'Score', over: 'Game over' },
  fr: { name: 'Flipper', how: 'Bouge les palettes et garde la bille en jeu.', left: '◀', right: '▶', score: 'Score', over: 'Fin de partie' },
  pt: { name: 'Pinball', how: 'Mova as palhetas e mantenha a bola em jogo.', left: '◀', right: '▶', score: 'Pontos', over: 'Fim de jogo' },
  ru: { name: 'Пинбол', how: 'Двигай ракетками и не дай шару упасть.', left: '◀', right: '▶', score: 'Очки', over: 'Игра окончена' },
  vi: { name: 'Pinball', how: 'Điều khiển thanh gạt và giữ bóng trong bàn.', left: '◀', right: '▶', score: 'Điểm', over: 'Hết ván' },
  ja: { name: 'ピンボール', how: 'フリッパーを動かしてボールを守ろう。', left: '◀', right: '▶', score: 'スコア', over: 'ゲームオーバー' },
  de: { name: 'Pinball', how: 'Bewege die Flipper und halte den Ball im Spiel.', left: '◀', right: '▶', score: 'Punkte', over: 'Spiel vorbei' },
  it: { name: 'Pinball', how: 'Muovi le palette e tieni la palla in gioco.', left: '◀', right: '▶', score: 'Punti', over: 'Partita finita' },
};
const pinballText = PINBALL_TEXT[lang] || PINBALL_TEXT.es;
Object.assign(W, { pinball: pinballText.name, pinballHow: pinballText.how });
// Minecraft is a workspace, not another minigame. Keep its entry localized here so
// Android, desktop and the future iOS WebView use exactly the same strings.
const MINECRAFT_LABELS = {
  es: ['Minecraft', 'Crea y organiza addons de Bedrock'], en: ['Minecraft', 'Create and manage Bedrock addons'],
  fr: ['Minecraft', 'Crée et organise tes addons Bedrock'], pt: ['Minecraft', 'Crie e organize addons de Bedrock'],
  ru: ['Minecraft', 'Создавай и храни аддоны Bedrock'], vi: ['Minecraft', 'Tạo và quản lý addon Bedrock'],
  ja: ['Minecraft', 'Bedrock アドオンを作成・管理'], de: ['Minecraft', 'Bedrock-Add-ons erstellen und verwalten'],
  it: ['Minecraft', 'Crea e organizza addon Bedrock'],
};
[W.minecraft, W.minecraftHow] = MINECRAFT_LABELS[lang] || MINECRAFT_LABELS.es;
const fill = (s) => s.replace(/\{name\}/g, you || ({ en: 'you', ru: 'ты', fr: 'toi', pt: 'você', vi: 'bạn', ja: 'あなた', de: 'du', it: 'tu' }[lang] || 'tú')).replace(/,\s*(tú|you|toi|você|ты|bạn|あなた|du|tu)([.!?])/i, '$2');

// her face and her line, at the top
const face = $('#face');
const line = $('#line');
let lineTimer = 0;
function say(key, mood = 'look') {
  const text = Array.isArray(W[key]) ? fill(pick(W[key])) : fill(key);
  face.src = mood === 'grin' ? `${FACES}capri-face.png` : `${FACES}face-${mood}.png`;
  face.classList.remove('is-new');
  void face.offsetWidth;
  face.classList.add('is-new');
  line.textContent = '';
  clearInterval(lineTimer);
  if (stillMotion()) { line.textContent = text; return; }
  const chars = [...text];
  let i = 0;
  lineTimer = setInterval(() => {
    i += 1;
    line.textContent = chars.slice(0, i).join('');
    if (i >= chars.length) clearInterval(lineTimer);
  }, 22);
}
// (1.10.0) her, from the corner, alive: an animation for what she's doing or feeling. The games'
// own ones (anim-game-*.png, made from tools/prompts-juegos) come first when they're there; until
// then, her everyday animations that fit; and if none loads, a still pose.
const body = $('#body');
const ANIMS = `${FACES}anims/`;
const ACTS = {
  menu: ['game-hello', 'wave', 'wave'],
  watch: ['game-watch', 'gamer-watch', 'prone-watch'],
  pong: ['game-paddle', 'gamer-play', 'prone-watch'],
  think: ['game-think', 'think', 'lean'],
  hesitate: ['game-hesitate', 'think', 'lean'],
  her: ['game-cheer', 'party', 'prone-kick'],
  you: ['game-pout', 'cry', 'hug-knees'],
  draw: ['game-shrug', 'bored-tap', 'bored-back'],
  shock: ['game-shock', 'surprised', 'hug-knees'],
  tilt: ['game-tilt', 'angry', 'lean'],
  zone: ['game-zone', 'hack', 'lean'],
  smug: ['game-smug', 'lean-nails', 'lean'],
  bluff: ['game-bluff', 'shy', 'wave'],
  laugh: ['game-laugh', 'laugh', 'prone-kick'],
  regret: ['game-facepalm', 'dizzy', 'hug-knees'],
  idle: ['game-idle', 'yawn', 'bored-back'],
};
// what she says → what she does (brain.js line keys)
const LINE_ACTS = {
  youGood: 'shock', behind: 'shock', tilt: 'tilt', serious: 'tilt', comeback: 'tilt', regret: 'regret',
  confident: 'smug', material: 'smug', obvious: 'smug', pattern: 'smug', openRepeat: 'smug', counted: 'smug', stand15: 'smug',
  focus: 'zone', rally: 'zone', riskHit: 'zone', announce: 'bluff', hint: 'bluff', tease21: 'bluff',
  lied: 'laugh', youBlunder: 'laugh', idle: 'idle', hesitate: 'hesitate', hard: 'think',
};
let animMeta = null;
let baseAct = 'menu';
let nowAct = '';
let actBack = 0;
fetch(`${ANIMS}anims.json`).then((r) => r.json()).then((j) => { animMeta = j; const a = nowAct; nowAct = ''; act(a || baseAct); }).catch(() => {});
/** She does `id` (ACTS); with `ms`, then back to what she was doing (baseAct). */
function act(id, ms = 0) {
  clearTimeout(actBack);
  if (ms) actBack = setTimeout(() => act(baseAct), ms);
  if (id === nowAct) return;
  nowAct = id;
  const [own, everyday, still] = ACTS[id] || ACTS.watch;
  const name = stillMotion() ? null : animMeta?.[own] ? own : animMeta?.[everyday] ? everyday : null;
  body.getAnimations?.().forEach((a) => a.cancel());
  if (name) {
    const m = animMeta[name];
    const tall = m.kind === 'lie' ? 96 : 150;
    const k = tall / m.h;
    const w = Math.round(m.w * k);
    body.classList.toggle('is-wide', m.kind === 'lie');
    Object.assign(body.style, { width: `${w}px`, height: `${tall}px`, backgroundImage: `url(${ANIMS}${name}.png)`, backgroundSize: `${w * m.n}px ${tall}px`, backgroundPosition: '0 0' });
    body.animate?.([{ backgroundPosition: '0 0' }, { backgroundPosition: `-${w * m.n}px 0` }], { duration: (m.n / (m.fps || 6)) * 1000, iterations: Infinity, easing: `steps(${m.n})` });
  } else {
    const wide = ['prone-watch', 'prone-kick', 'bored-back'].includes(still);
    body.classList.toggle('is-wide', wide);
    Object.assign(body.style, { width: wide ? '170px' : '90px', height: wide ? '96px' : '150px', backgroundImage: `url(${FACES}poses/pose-${still}.png)`, backgroundSize: 'contain', backgroundPosition: 'right bottom' });
  }
  body.classList.remove('is-new'); void body.offsetWidth; body.classList.add('is-new');
}
const pose = (id) => {
  if (id === 'menu' || id === 'play' || id === 'pong') { baseAct = id === 'play' ? 'watch' : id; act(baseAct); } else act(id);
};
// the end of a game: a stamp across the screen
function stamp(result) {
  document.querySelector('.stamp')?.remove();
  const s = el('div', `stamp is-${result}`, W[result === 'you' ? 'stampYou' : result === 'her' ? 'stampHer' : 'stampDraw']);
  document.body.append(s);
  setTimeout(() => s.remove(), 2600);
}
const played = (game, result, count = 0) => {
  brain?.end(result);
  pose(result);
  stamp(result);
  try { bridge?.played?.(JSON.stringify({ game, result, at: Date.now() })); } catch {}
  chalEnd(game, result, count);
};

// ---------- (1.18) a challenge with a friend: the same game for both (friends-core.js), no server ----------
// The Amigos screen sets what to play (friends-store.js takePlay) and opens this page; the game is dealt with a seeded dice
// (only while it is being set up, so what the friend sees is the same secret code, the same lit cells, the same grid), and at the
// end the result becomes a short code to send back by any chat. Nothing is uploaded.
let live = null, liveMine = null;
let chal = null; // { game, level, seed, nonce, mode:'make'|'accept', who?, theirs?, start, done }
let chalLevelBefore = null;
const copyText = (t) => { try { if (bridge?.friendsShare?.(t)) return true; } catch {} try { return bridge?.recapCopy?.(t) === true; } catch { return false; } };
function chalEnd(game, result, count) {
  const c = chal;
  if (!c || c.game !== game || c.done) return;
  c.done = true;
  const mine = cleanResult({ win: result === 'you', count, secs: (Date.now() - c.start) / 1000 });
  let book = loadFriends();
  const nonceNum = parseInt(c.nonce, 16) >>> 0;
  if (c.mode === 'live') { // (1.18) live over Wi-Fi: my result goes to my friend and theirs comes back; nothing is saved or sent through a chat
    liveMine = mine;
    setTimeout(() => live?.finish(mine), stillMotion() ? 0 : 1400);
    return;
  }
  let code, text, theirs = c.theirs || null, verdict = null;
  if (c.mode === 'make') {
    book = putChallenge(book, { nonce: c.nonce, game, level: c.level, seed: c.seed, by: 'me', who: '', at: Date.now(), raid: c.raid === true, mine, theirs: null });
    code = makeChallengeCode({ game, level: c.level, seed: c.seed, raid: c.raid === true, result: mine, me: book.me, nonce: nonceNum });
    text = friendsUi(lang, 'msgChallenge', { game: W[game], code });
  } else {
    book = markSeen(putChallenge(book, { nonce: c.nonce, game, level: c.level, seed: c.seed, by: 'them', who: c.who || '', at: Date.now(), raid: c.raid === true, mine, theirs }), c.nonce);
    code = makeReplyCode({ nonce: nonceNum, result: mine, me: book.me });
    text = friendsUi(lang, 'msgReply', { code });
    verdict = standing({ mine, theirs });
    if (c.raid && verdict === 'them') setPrank(book.friends[c.who]?.name || '', 10); // the raider won: my room looks messed up for 10 minutes (on screen only)
  }
  saveFriends(book);
  setTimeout(() => showChalPanel({ mine, theirs, verdict, text, mode: c.mode }), stillMotion() ? 0 : 1400);
}
function showChalPanel({ mine, theirs, verdict, text, mode }) {
  if (!chal || !stage.isConnected) return;
  $('.chal')?.remove();
  const u = (k, v) => friendsUi(lang, k, v);
  const row = (who, r) => {
    const d = el('div', 'chal__row');
    d.append(el('span', 'chal__who', who), el('span', `chal__res${r.win ? ' is-win' : ''}`, `${r.win ? u('won') : u('lost')} · ${u('detail', { n: r.count, s: r.secs })}`));
    return d;
  };
  const box2 = el('section', 'chal cut');
  box2.append(el('p', 'tag', `// ${u('title')}`), row(u('you'), mine));
  if (theirs) box2.append(row(u('them'), theirs));
  box2.append(el('p', 'chal__verdict', mode === 'make' || (mode === 'live' && !verdict) ? u('waiting') : verdict === 'me' ? u('wonMe') : verdict === 'them' ? u('wonThem') : u('drawn')));
  if (chal?.raid && mode !== 'make' && verdict) box2.append(el('p', 'chal__verdict', roomText(lang, verdict === 'them' ? 'raidLost' : 'raidSafe')));
  const acts = el('div', 'bar');
  if (mode === 'live') { const back = el('button', 'pill', u('seeFriends')); back.addEventListener('click', () => { buzz(); if (bridge?.done) bridge.done(); else menu(); }); acts.append(back); box2.append(acts); stage.append(box2); return; }
  const send = el('button', 'pill', mode === 'make' ? u('shareChallenge') : u('shareReply'));
  send.addEventListener('click', () => { buzz(); const ok = copyText(text) || false; send.textContent = ok ? u('copied') : (mode === 'make' ? u('shareChallenge') : u('shareReply')); });
  const copy = el('button', 'pill', u('copy'));
  copy.addEventListener('click', async () => { buzz(); let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = (() => { try { return bridge?.recapCopy?.(text) === true; } catch { return false; } })(); } copy.textContent = ok ? u('copied') : u('copy'); });
  const back = el('button', 'pill', u('seeFriends'));
  back.addEventListener('click', () => { buzz(); if (bridge?.done) bridge.done(); else menu(); });
  acts.append(send, copy, back);
  box2.append(acts);
  stage.append(box2);
  box2.scrollIntoView?.({ block: 'center', behavior: stillMotion() ? 'auto' : 'smooth' });
}

// ---------- the menu ----------
const stage = $('#stage');
const GAMES = [
  { id: 'chess', icon: 'pawn', how: 'chessHow', run: chess },
  { id: 'mines', icon: 'bomb', how: 'minesHow', run: mines },
  { id: 'cards', icon: 'spade', how: 'cardsHow', run: cards },
  { id: 'ttt', icon: 'grid', how: 'tttHow', run: ttt },
  { id: 'pong', icon: 'paddle', how: 'pongHow', run: pong },
  { id: 'rps', icon: 'fist', how: 'rpsHow', run: rps },
  { id: 'c4', icon: 'ring', how: 'c4How', run: connect4 },
  { id: 'memo', icon: 'cards', how: 'memoHow', run: memory },
  { id: 'simon', icon: 'diamond', how: 'simonHow', run: sequence },
  { id: 'react', icon: 'bolt', how: 'reactHow', run: reflexes },
  { id: 'guess', icon: 'hash', how: 'guessHow', run: guessNumber },
  { id: 'hilo', icon: 'updown', how: 'hiloHow', run: higherLower },
  { id: 'gifts', icon: 'gift', how: 'giftsHow', run: giftCatch },
  { id: 'merge', icon: 'quad', how: 'mergeHow', run: mergeGame },
  { id: 'dice', icon: 'die', how: 'diceHow', run: diceRace },
  { id: 'rpg', icon: 'blade', how: 'rpgHow', run: (box) => rpgGame(box, rpgHelpers()) },
  { id: 'breach', icon: 'matrix', how: 'breachHow', run: (box) => breachGame(box, breachHelpers()) },
  { id: 'hack', icon: 'brackets', how: 'hackHow', run: hackGame },
  { id: 'snake', icon: 'wave', how: 'snakeHow', run: snakeGame },
  { id: 'lights', icon: 'sun', how: 'lightsHow', run: lightsGame },
  { id: 'hangman', icon: 'gallows', how: 'hangmanHow', run: hangman },
  { id: 'tetris', icon: 'blocks', how: 'tetrisHow', run: tetris },
  { id: 'pinball', icon: 'pinball', how: 'pinballHow', run: pinball },
  { id: 'breakout', icon: 'bricks', how: 'breakoutHow', run: breakoutGame },
  { id: 'flap', icon: 'pillars', how: 'flapHow', run: flapGame },
  { id: 'sudoku', icon: 'nine', how: 'sudokuHow', run: sudokuGame },
];
// (1.16.0, Emma: "agrupa los minijuegos") the menu's sections, in order; every game of GAMES is in one.
// Each section folds on a tap (kept on this device); NEW_GAMES carry the NUEVO mark (this version).
const GROUPS = [
  { id: 'strategy', title: 'grpStrategy', ids: ['rpg', 'chess', 'c4', 'ttt', 'cards', 'merge'] },
  { id: 'arcade', title: 'grpArcade', ids: ['pong', 'snake', 'tetris', 'pinball', 'breakout', 'flap', 'gifts'] },
  { id: 'mind', title: 'grpMind', ids: ['mines', 'memo', 'simon', 'guess', 'hack', 'breach', 'lights', 'sudoku', 'hangman'] },
  { id: 'quick', title: 'grpQuick', ids: ['rps', 'dice', 'react', 'hilo'] },
];
const NEW_GAMES = new Set(['rpg', 'breach']);
const FOLDED_KEY = 'capri.games.folded';
let folded = (() => { try { return JSON.parse(localStorage.getItem(FOLDED_KEY) || '[]'); } catch { return []; } })();
let level = (() => { try { return localStorage.getItem('capri.games.level') || 'normal'; } catch { return 'normal'; } })();
// Ajedrez tiene seis niveles propios; los demás juegos conservan Fácil/Normal/Difícil.
let chessLevel = (() => { try { return Math.max(1, Math.min(6, Number(localStorage.getItem('capri.chess.level') || 3))); } catch { return 3; } })();
let current = null;
let stopGame = null; // a game with its own loop leaves this to stop it
let brain = null; // her, as your rival in the game that's open (brain.js)
const halt = () => { try { stopGame?.(); } catch {} stopGame = null; brain?.stop(); brain = null; if (chalLevelBefore) { level = chalLevelBefore; chalLevelBefore = null; } chal = null; };

// (1.17) what Cobalto (rpg.js) borrows from this page
const rpgHelpers = () => ({
  el, iconSpan, buzz, say, fill, pick, level, lang, FACES, played, stillMotion,
  setStop: (fn) => { stopGame = fn; },
});


// (1.18) a friend's Capri is visiting: she sits by the title while you play (friends.js sets who is here)
const WARD = new URL('../capri/assets/capri/wardrobe/', import.meta.url).href;
function visitorChip() {
  $('.visitor')?.remove();
  const v = getHere();
  if (!v) return;
  const row = el('div', 'visitor');
  const img = new Image();
  img.alt = '';
  img.onerror = () => { img.onerror = null; img.src = new URL('../capri/assets/capri/capri-full.png', import.meta.url).href; };
  img.src = v.outfit === 'default' ? new URL('../capri/assets/capri/capri-full.png', import.meta.url).href : `${WARD}outfit-${v.outfit}.png`;
  row.append(img, el('span', '', friendsUi(lang, 'withVisitor', { name: v.name })));
  stage.prepend(row);
}

// (1.18) what Intrusión (breach.js) borrows from this page
const breachHelpers = () => ({
  el, iconSpan, buzz, say, fill, pick, level, lang, played, stillMotion,
  setStop: (fn) => { stopGame = fn; },
});

function menu() {
  halt();
  current = null;
  stage.innerHTML = '';
  $('#title').textContent = W.title;
  const tile = (g) => {
    const b = el('button', 'game');
    b.append(iconSpan(g.icon, 30, 'game__icon'), el('span', 'game__name', W[g.id]), el('span', 'game__how', W[g.how]));
    if (NEW_GAMES.has(g.id)) b.append(el('span', 'game__new', W.newTag));
    // your record against her
    const r = record(g.id);
    if (r && (r.you || r.her || r.draw)) b.append(el('span', 'game__rec', `${W.you} ${r.you} · ${W.her} ${r.her}`));
    b.addEventListener('click', () => { buzz(); open(g); });
    return b;
  };
  visitorChip();
  stage.append(el('p', 'tag', `// ${W.pick}`));
  for (const grp of GROUPS) {
    const shut = folded.includes(grp.id);
    const sec = el('section', `grp${shut ? ' is-folded' : ''}`);
    const head = el('button', 'grp__head');
    const arrow = el('span', 'grp__arrow');
    arrow.append(CapriIcons.el(shut ? 'chev-right' : 'chev-down', 14));
    head.append(el('span', 'grp__title', W[grp.title]), el('span', 'grp__count', String(grp.ids.length)), arrow);
    head.setAttribute('aria-expanded', String(!shut));
    const body = el('div', 'menu grp__body');
    for (const id of grp.ids) body.append(tile(GAMES.find((g) => g.id === id)));
    head.addEventListener('click', () => {
      buzz();
      const off = !sec.classList.contains('is-folded');
      sec.classList.toggle('is-folded', off);
      arrow.replaceChildren(CapriIcons.el(off ? 'chev-right' : 'chev-down', 14));
      head.setAttribute('aria-expanded', String(!off));
      folded = off ? [...new Set([...folded, grp.id])] : folded.filter((x) => x !== grp.id);
      try { localStorage.setItem(FOLDED_KEY, JSON.stringify(folded)); } catch {}
    });
    sec.append(head, body);
    stage.append(sec);
  }
  // Minecraft addons have their own workspace: the generator still lives in chat,
  // while this screen keeps examples and the local creation history together.
  if (bridge?.openPage) {
    const grid = el('div', 'menu');
    const minecraft = el('button', 'game minecraft-entry');
    minecraft.append(iconSpan('cube', 30, 'game__icon'), el('span', 'game__name', W.minecraft || 'Minecraft'),
      el('span', 'game__how', W.minecraftHow || 'Create and manage Bedrock addons'));
    minecraft.addEventListener('click', () => { buzz(); bridge.openPage('minecraft'); });
    grid.append(minecraft);
    stage.append(grid);
  }
  // (1.18) challenges and visits with friends: their own screen (friends.html)
  if (bridge?.openPage) {
    const grid = el('div', 'menu');
    const friendsTile = el('button', 'game');
    friendsTile.append(iconSpan('heart', 30, 'game__icon'), el('span', 'game__name', friendsUi(lang, 'title')), el('span', 'game__how', friendsUi(lang, 'seeFriends')));
    friendsTile.addEventListener('click', () => { buzz(); bridge.openPage('friends'); });
    grid.append(friendsTile);
    stage.append(grid);
  }
  const lv = el('div', 'levels');
  lv.append(el('span', 'tag', `// ${W.level}`));
  for (const id of ['easy', 'normal', 'hard']) {
    const b = el('button', `pill${id === level ? ' is-on' : ''}`, W[id]);
    b.addEventListener('click', () => {
      level = id;
      try { localStorage.setItem('capri.games.level', id); } catch {}
      lv.querySelectorAll('.pill').forEach((p) => p.classList.toggle('is-on', p === b));
    });
    lv.append(b);
  }
  stage.append(lv);
  const cl = el('div', 'levels');
  cl.append(el('span', 'tag', `// ${W.chess} · ${W.level}`));
  for (let n = 1; n <= 6; n++) {
    const b = el('button', `pill${n === chessLevel ? ' is-on' : ''}`, String(n));
    b.title = `${W.chess} · ${W.level} ${n}`;
    b.addEventListener('click', () => { chessLevel = n; try { localStorage.setItem('capri.chess.level', String(n)); } catch {} cl.querySelectorAll('.pill').forEach((p) => p.classList.toggle('is-on', p === b)); });
    cl.append(b);
  }
  stage.append(cl);
  say('hello', 'grin');
  pose('menu');
}

function open(g, c = null) {
  halt();
  current = g;
  if (c) { chal = { ...c, start: Date.now(), done: false }; chalLevelBefore = level; level = c.level; live = c.mode === 'live' ? gameSide(bridge, (theirs, verdict) => { if (liveMine) showChalPanel({ mine: liveMine, theirs, verdict, text: '', mode: 'live' }); }) : null; } // (1.18) the friend's result may arrive while I still play
  stage.innerHTML = '';
  $('#title').textContent = W[g.id];
  const bar = el('div', 'bar');
  const back = pill('back', W.back);
  back.addEventListener('click', menu);
  const again = pill('again', W.again);
  again.addEventListener('click', () => open(g));
  // (1.12.0, community: "no se puede cambiar la dificultad de los juegos": from the Juegos tab you land in
  // the game itself, and the levels were only on the games' menu) the level here too: a tap, the next one,
  // and the game starts again with it
  const lvl = pill('sliders', g.id === 'chess' ? `${W.level} ${chessLevel}` : W[level]);
  lvl.addEventListener('click', () => {
    if (g.id === 'chess') {
      chessLevel = chessLevel >= 6 ? 1 : chessLevel + 1;
      try { localStorage.setItem('capri.chess.level', String(chessLevel)); } catch {}
      return open(g);
    }
    level = { easy: 'normal', normal: 'hard', hard: 'easy' }[level] || 'normal';
    try { localStorage.setItem('capri.games.level', level); } catch {}
    open(g);
  });
  if (chal) bar.append(back); else bar.append(back, lvl, again); // (1.18) a challenge is played once, at the level it was made
  const box = el('div', 'box');
  stage.append(bar, box);
  visitorChip();
  brain = rival({ game: g.id, level, lang, talk: (text, mood, key) => { say(text, mood); if (LINE_ACTS[key]) act(LINE_ACTS[key], 2600); } });
  brain.start();
  pose(g.id === 'pong' ? 'pong' : 'play');
  if (chal) { // the same deal as your friend's: the dice is seeded only while the game is being set up
    const real = Math.random;
    Math.random = seeded(chal.seed);
    try { g.run(box); } finally { Math.random = real; }
  } else g.run(box);
}

window.capriBack = () => {
  if (!current) return false;
  menu();
  return true;
};

// ---------- tic-tac-toe ----------
function ttt(box) {
  const cells = Array(9).fill(null);
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const winner = (b) => {
    for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    return b.every(Boolean) ? 'draw' : null;
  };
  const grid = el('div', 'ttt');
  const btns = cells.map((_, i) => {
    const b = el('button', 'ttt__cell');
    b.addEventListener('click', () => play(i));
    grid.append(b);
    return b;
  });
  box.append(grid);
  let over = false;
  let eye = -1; // a cell she's eyeing before she decides
  const draw = () => cells.forEach((v, i) => { btns[i].textContent = v || ''; btns[i].className = `ttt__cell${v ? ` is-${v.toLowerCase()}` : ''}${!v && i === eye ? ' is-eye' : ''}`; });
  // minimax, the whole tree (it's small): how it ends for her (O) with best play from here
  const value = (bb, turn, depth) => {
    const w = winner(bb);
    if (w === 'O') return 10 - depth;
    if (w === 'X') return depth - 10;
    if (w === 'draw') return 0;
    let top = turn === 'O' ? -99 : 99;
    for (let i = 0; i < 9; i++) {
      if (bb[i]) continue;
      bb[i] = turn;
      const v = value(bb, turn === 'O' ? 'X' : 'O', depth + 1);
      bb[i] = null;
      top = turn === 'O' ? Math.max(top, v) : Math.min(top, v);
    }
    return top;
  };
  // every free cell and what it's worth to `who` (higher = better for them)
  const options = (who) => {
    const out = [];
    for (let i = 0; i < 9; i++) {
      if (cells[i]) continue;
      cells[i] = who;
      const v = value(cells, who === 'O' ? 'X' : 'O', 1);
      cells[i] = null;
      out.push({ move: i, score: who === 'O' ? v : -v });
    }
    return out;
  };
  function end(w) {
    over = true;
    if (w === 'X') { say('youWin', 'surprised'); played('ttt', 'you'); }
    else if (w === 'O') { say('herWin', 'smug'); played('ttt', 'her'); }
    else { say('draw', 'calm'); played('ttt', 'draw'); }
  }
  let busy = false;
  function play(i) {
    if (over || busy || cells[i]) return;
    buzz();
    // how good was that? (only judged when it mattered: some cells were better or worse than others)
    const yours = options('X');
    const top = Math.max(...yours.map((o) => o.score));
    const low = Math.min(...yours.map((o) => o.score));
    const mine = yours.find((o) => o.move === i).score;
    cells[i] = 'X';
    draw();
    let w = winner(cells);
    if (w) return end(w);
    if (top !== low) brain.yourMove(mine === top ? (top - low >= 10 ? 1 : 0.8) : (mine - low) / (top - low) * 0.6, { missed: mine < top });
    busy = true;
    const choice = brain.choose(options('O'), { scale: 12 });
    face.src = `${FACES}face-thinking.png`;
    act('think', 1500);
    const wait = brain.hesitation(choice, (k) => { eye = k ?? -1; draw(); });
    setTimeout(() => {
      eye = -1;
      cells[choice.move] = 'O';
      busy = false;
      draw();
      w = winner(cells);
      if (w) return end(w);
      brain.afterHer(choice);
      brain.standing(Math.max(...options('O').map((o) => o.score)) / 10);
      face.src = `${FACES}face-${brain.face()}.png`;
      brain.yourTurn();
    }, wait + brain.thinkTime({ choice, many: 9 - cells.filter(Boolean).length }));
  }
  draw();
  brain.yourTurn();
}

// ---------- minesweeper ----------
function mines(box) {
  const size = { easy: [8, 8, 8], normal: [9, 9, 12], hard: [10, 12, 22] }[level];
  const [W2, H2, N] = size;
  const cells = Array.from({ length: W2 * H2 }, () => ({ mine: false, open: false, flag: false, n: 0 }));
  let placed = false;
  let over = false;
  let flagging = false;
  const around = (i) => {
    const x = i % W2;
    const y = Math.floor(i / W2);
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W2 && ny < H2) out.push(ny * W2 + nx);
    }
    return out;
  };
  const place = (safe) => {
    const banned = new Set([safe, ...around(safe)]);
    let left = N;
    while (left) {
      const i = Math.floor(Math.random() * cells.length);
      if (cells[i].mine || banned.has(i)) continue;
      cells[i].mine = true;
      left -= 1;
    }
    cells.forEach((c, i) => { c.n = around(i).filter((k) => cells[k].mine).length; });
    placed = true;
  };
  const info2 = el('div', 'mines__info');
  const flagBtn = pill('flag', W.flag);
  flagBtn.addEventListener('click', () => { flagging = !flagging; flagBtn.classList.toggle('is-on', flagging); });
  const count = el('span', 'mines__count');
  info2.append(count, flagBtn);
  const grid = el('div', 'mines');
  grid.style.gridTemplateColumns = `repeat(${W2}, 1fr)`;
  const btns = cells.map((_, i) => {
    const b = el('button', 'mines__cell');
    let held = 0;
    b.addEventListener('touchstart', () => { held = setTimeout(() => { held = -1; toggle(i); }, 420); }, { passive: true });
    b.addEventListener('touchend', () => { if (held > 0) clearTimeout(held); });
    b.addEventListener('click', () => {
      if (held === -1) { held = 0; return; }
      if (flagging) toggle(i);
      else reveal(i);
    });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); toggle(i); });
    grid.append(b);
    return b;
  });
  box.append(info2, grid);
  // she watches: fast taps, and when you're stuck (not on Difícil) a whispered safe cell
  const taps = [];
  let stuck = 0;
  const watch = () => {
    clearTimeout(stuck);
    if (level === 'hard') return;
    stuck = setTimeout(() => {
      if (over || !placed || current?.id !== 'mines') return;
      const near = cells.map((c, i) => i).filter((i) => !cells[i].open && !cells[i].flag && !cells[i].mine && around(i).some((k) => cells[k].open));
      if (!near.length) return;
      const at = pick(near);
      btns[at].classList.add('is-hint');
      setTimeout(() => btns[at].classList.remove('is-hint'), 2500);
      brain.line('hint', 'wink', { r: Math.floor(at / W2) + 1, c: (at % W2) + 1 }, 2);
    }, 22000);
  };
  const draw = () => {
    cells.forEach((c, i) => {
      const b = btns[i];
      b.className = `mines__cell${c.open ? ' is-open' : ''}${c.open && c.mine ? ' is-boom' : ''}${c.flag ? ' is-flag' : ''}`;
      b.textContent = c.open ? (c.mine ? '✹' : c.n || '') : c.flag ? '⚑' : '';
      if (c.open && c.n && !c.mine) b.dataset.n = c.n;
      else delete b.dataset.n;
    });
    count.textContent = `✹ ${N - cells.filter((c) => c.flag).length}`;
  };
  const toggle = (i) => {
    if (over || cells[i].open) return;
    buzz();
    cells[i].flag = !cells[i].flag;
    draw();
  };
  let opened = 0;
  const reveal = (i) => {
    if (over || cells[i].open || cells[i].flag) return;
    if (!placed) place(i);
    const c = cells[i];
    if (c.mine) {
      over = true;
      cells.forEach((k) => { if (k.mine) k.open = true; });
      draw();
      buzz();
      clearTimeout(stuck);
      say('boom', 'laugh');
      played('mines', 'her');
      return;
    }
    const stack = [i];
    while (stack.length) {
      const k = stack.pop();
      const cc = cells[k];
      if (cc.open || cc.flag) continue;
      cc.open = true;
      opened += 1;
      if (!cc.n) stack.push(...around(k).filter((j) => !cells[j].open && !cells[j].mine));
    }
    draw();
    if (cells.every((k) => k.mine || k.open)) {
      over = true;
      clearTimeout(stuck);
      say('cleared', 'love');
      played('mines', 'you');
      return;
    }
    const now = Date.now();
    taps.push(now);
    while (taps.length && now - taps[0] > 3500) taps.shift();
    if (taps.length >= 5) { taps.length = 0; brain.line('fast', 'surprised', {}, 1); }
    brain.standing(-cells.filter((k) => k.open).length / cells.filter((k) => !k.mine).length);
    watch();
  };
  draw();
}

// ---------- 21 ----------
function cards(box) {
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ s, r });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const value = (hand) => {
    let v = 0;
    let aces = 0;
    for (const c of hand) {
      if (c.r === 'A') { v += 11; aces += 1; } else v += ['J', 'Q', 'K'].includes(c.r) ? 10 : Number(c.r);
    }
    while (v > 21 && aces) { v -= 10; aces -= 1; }
    return v;
  };
  const mine = [deck.pop(), deck.pop()];
  const hers = [deck.pop(), deck.pop()];
  let hidden = true;
  let over = false;
  const herRow = el('div', 'cards__row');
  const youRow = el('div', 'cards__row');
  const herSum = el('p', 'tag');
  const youSum = el('p', 'tag');
  const acts = el('div', 'cards__acts');
  const hit = el('button', 'pill pill--big', W.hit);
  const stand = el('button', 'pill pill--big', W.stand);
  acts.append(hit, stand);
  box.append(herSum, herRow, youSum, youRow, acts);
  const card = (c, back = false) => {
    const d = el('div', `card${back ? ' is-back' : ''}${['♥', '♦'].includes(c.s) ? ' is-red' : ''}`);
    if (!back) d.innerHTML = `<b>${c.r}</b><i>${c.s}</i>`;
    return d;
  };
  const draw = () => {
    herRow.replaceChildren(...hers.map((c, i) => card(c, hidden && i === 1)));
    youRow.replaceChildren(...mine.map((c) => card(c)));
    herSum.textContent = `// ${W.her} ${hidden ? '?' : value(hers)}`;
    youSum.textContent = `// ${W.you} ${value(mine)}`;
    hit.disabled = stand.disabled = over;
  };
  const finish = (who) => {
    over = true;
    hidden = false;
    draw();
    played('cards', who);
  };
  // what would bust her now, from the cards she hasn't seen yet (she counts them)
  const bustChance = () => {
    const unseen = deck.length;
    if (!unseen) return 1;
    return deck.filter((c) => value([...hers, c]) > 21).length / unseen;
  };
  // her call, like a player: she sees your cards, so with her head on she hits while she's behind
  // and weighs a tie; distracted or annoyed she plays the house's old rule (17), with nerves
  const wantsCard = () => {
    const h = value(hers);
    const y = value(mine);
    const risk = bustChance();
    if (Math.random() < brain.skill()) {
      if (h < y) return true;
      if (h > y) return false;
      return risk < 0.25 + brain.mood.confidence * 0.2; // a tie: only if it's fairly safe
    }
    if (brain.mood.tilt > 0.4 && h >= 15 && h < 17) return Math.random() < 0.5;
    return h < 17;
  };
  const herTurn = () => {
    hidden = false;
    draw();
    brain.stop();
    say('think', 'thinking');
    let first = true;
    const step = () => {
      const h = value(hers);
      if (h <= 21 && wantsCard()) {
        const risk = bustChance();
        if (risk > 0.45) brain.line('riskHit', 'focus', {}, first ? 1 : 0);
        else if (level === 'hard' && first && risk < 0.2) brain.line('counted', 'smug', {}, 0);
        first = false;
        hers.push(deck.pop());
        draw();
        setTimeout(step, 600 + Math.round(risk * 900) + Math.random() * 300); // a risky card: she takes her time
        return;
      }
      const y = value(mine);
      if (h === y && h <= 21) brain.line('safeStand', 'calm', {}, 0);
      if (h > 21) { say('herBust', 'cringe'); finish('you'); } else if (h > y) { say('herWin', 'smug'); finish('her'); } else if (h < y) { say('youWin', 'surprised'); finish('you'); } else { say('draw', 'calm'); finish('draw'); }
    };
    setTimeout(step, 700);
  };
  // reading you: a nudge when you're on the fence, and how you usually stand (she remembers)
  const yourCall = () => {
    const y = value(mine);
    if (y >= 12 && y <= 16) brain.line('tease21', 'wink', {}, 0);
    brain.yourTurn();
  };
  hit.addEventListener('click', () => {
    if (over) return;
    buzz();
    mine.push(deck.pop());
    draw();
    if (value(mine) > 21) { brain.stop(); say('bust', 'laugh'); finish('her'); } else if (value(mine) === 21) herTurn();
    else if (Math.random() < 0.3) say('hitLine', 'aside');
    else yourCall();
  });
  stand.addEventListener('click', () => {
    if (over) return;
    buzz();
    const y = value(mine);
    const usual = brain.habitOf('stand');
    brain.habit('stand', String(y));
    if (usual && usual.total >= 4 && usual.share >= 0.4 && Number(usual.value) === y && y <= 16) brain.line('stand15', 'smug', { x: y }, 2);
    over = true;
    hit.disabled = stand.disabled = true;
    herTurn();
  });
  draw();
  if (value(mine) === 21) { say('blackjack', 'wide'); setTimeout(herTurn, 600); }
  else setTimeout(yourCall, 2500);
}

// ---------- chess ----------
// Board: 64 squares, 0 = a8 … 63 = h1 (white at the bottom). A piece: 'wP', 'bK'…
function chess(box) {
  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  const start = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
  let s = {
    b: [...start].map((c) => (c === '.' ? null : (c === c.toUpperCase() ? 'w' : 'b') + c.toUpperCase())),
    turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null,
  };
  const rc = (i) => [Math.floor(i / 8), i % 8];
  const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);
  const other = (col) => (col === 'w' ? 'b' : 'w');

  function attacked(st, sq, by) {
    const [r, c] = rc(sq);
    const b = st.b;
    const pr = by === 'w' ? 1 : -1; // a white pawn attacks from the row below
    for (const dc of [-1, 1]) { const k = at(r + pr, c + dc); if (k >= 0 && b[k] === `${by}P`) return true; }
    for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) { const k = at(r + dr, c + dc); if (k >= 0 && b[k] === `${by}N`) return true; }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const k = at(r + dr, c + dc); if (k >= 0 && b[k] === `${by}K`) return true; }
    const ray = (dirs, kinds) => {
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const p = b[rr * 8 + cc];
          if (p) { if (p[0] === by && kinds.includes(p[1])) return true; break; }
          rr += dr; cc += dc;
        }
      }
      return false;
    };
    return ray([[1, 0], [-1, 0], [0, 1], [0, -1]], 'RQ') || ray([[1, 1], [1, -1], [-1, 1], [-1, -1]], 'BQ');
  }

  function pseudo(st) {
    const moves = [];
    const b = st.b;
    const me = st.turn;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || p[0] !== me) continue;
      const [r, c] = rc(i);
      const add = (to, extra = {}) => moves.push({ from: i, to, ...extra });
      const kind = p[1];
      if (kind === 'P') {
        const dir = me === 'w' ? -1 : 1;
        const home = me === 'w' ? 6 : 1;
        const last = me === 'w' ? 0 : 7;
        const one = at(r + dir, c);
        if (one >= 0 && !b[one]) {
          add(one, r + dir === last ? { promo: 'Q' } : {});
          const two = at(r + 2 * dir, c);
          if (r === home && !b[two]) add(two, { double: true });
        }
        for (const dc of [-1, 1]) {
          const k = at(r + dir, c + dc);
          if (k < 0) continue;
          if (b[k] && b[k][0] !== me) add(k, r + dir === last ? { promo: 'Q' } : {});
          else if (k === st.ep) add(k, { enPassant: true });
        }
      } else if (kind === 'N' || kind === 'K') {
        const steps = kind === 'N' ? [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        for (const [dr, dc] of steps) { const k = at(r + dr, c + dc); if (k >= 0 && (!b[k] || b[k][0] !== me)) add(k); }
        if (kind === 'K') {
          const row = me === 'w' ? 7 : 0;
          if (i === row * 8 + 4 && !attacked(st, i, other(me))) {
            if (st.castle[`${me}K`] && !b[row * 8 + 5] && !b[row * 8 + 6] && b[row * 8 + 7] === `${me}R` && !attacked(st, row * 8 + 5, other(me))) add(row * 8 + 6, { castle: 'K' });
            if (st.castle[`${me}Q`] && !b[row * 8 + 3] && !b[row * 8 + 2] && !b[row * 8 + 1] && b[row * 8] === `${me}R` && !attacked(st, row * 8 + 3, other(me))) add(row * 8 + 2, { castle: 'Q' });
          }
        }
      } else {
        const dirs = { R: [[1, 0], [-1, 0], [0, 1], [0, -1]], B: [[1, 1], [1, -1], [-1, 1], [-1, -1]], Q: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] }[kind];
        for (const [dr, dc] of dirs) {
          let rr = r + dr;
          let cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            const k = rr * 8 + cc;
            if (b[k]) { if (b[k][0] !== me) add(k); break; }
            add(k);
            rr += dr; cc += dc;
          }
        }
      }
    }
    return moves;
  }

  function apply(st, m) {
    const b = st.b.slice();
    const p = b[m.from];
    const took = m.enPassant ? b[m.to + (st.turn === 'w' ? 8 : -8)] : b[m.to];
    b[m.to] = m.promo ? `${st.turn}${m.promo}` : p;
    b[m.from] = null;
    if (m.enPassant) b[m.to + (st.turn === 'w' ? 8 : -8)] = null;
    if (m.castle) {
      const row = st.turn === 'w' ? 7 : 0;
      if (m.castle === 'K') { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = null; } else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = null; }
    }
    const castle = { ...st.castle };
    if (p[1] === 'K') { castle[`${st.turn}K`] = false; castle[`${st.turn}Q`] = false; }
    for (const [sq, key] of [[63, 'wK'], [56, 'wQ'], [7, 'bK'], [0, 'bQ']]) if (m.from === sq || m.to === sq) castle[key] = false;
    return { b, turn: other(st.turn), castle, ep: m.double ? (m.from + m.to) / 2 : null, took };
  }

  const kingAt = (st, col) => st.b.indexOf(`${col}K`);
  const legal = (st) => pseudo(st).filter((m) => { const n = apply(st, m); return !attacked(n, kingAt(n, st.turn), n.turn); });
  const inCheck = (st) => attacked(st, kingAt(st, st.turn), other(st.turn));

  // her eye for a position: material, and pieces toward the middle (pawns: forward)
  const CENTER = Array.from({ length: 64 }, (_, i) => { const [r, c] = rc(i); return 14 - (Math.abs(3.5 - r) + Math.abs(3.5 - c)) * 4; });
  function evaluate(st) {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = st.b[i];
      if (!p) continue;
      const [r] = rc(i);
      let x = VAL[p[1]];
      if (p[1] === 'N' || p[1] === 'B') x += CENTER[i];
      if (p[1] === 'P') x += (p[0] === 'w' ? 6 - r : r - 1) * 8 + CENTER[i] / 3;
      if (p[1] === 'Q') x += CENTER[i] / 3;
      v += p[0] === 'b' ? x : -x;
    }
    return v; // good for her (black)
  }
  let thinkDeadline = 0;
  function search(st, depth, alpha, beta) {
    // Evita bloquear dispositivos modestos en los niveles altos: la mejor evaluación
    // disponible se devuelve cuando vence el presupuesto de esta jugada.
    if (thinkDeadline && Date.now() >= thinkDeadline) return evaluate(st);
    const moves = legal(st);
    if (!moves.length) return inCheck(st) ? (st.turn === 'b' ? -99999 - depth : 99999 + depth) : 0;
    if (!depth) return evaluate(st);
    // captures first: alpha-beta cuts more
    moves.sort((a, b) => (st.b[b.to] ? VAL[st.b[b.to][1]] : 0) - (st.b[a.to] ? VAL[st.b[a.to][1]] : 0));
    if (st.turn === 'b') {
      let best = -Infinity;
      for (const m of moves) {
        best = Math.max(best, search(apply(st, m), depth - 1, alpha, beta));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of moves) {
      best = Math.min(best, search(apply(st, m), depth - 1, alpha, beta));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  // every move she has and what it's worth to her (deeper the harder the level, and when she's focused)
  function think(st) {
    const depth = chessLevel + (chessLevel >= 3 && brain.mood.focus > 0.7 ? 1 : 0);
    thinkDeadline = Date.now() + Math.min(1900, 350 + chessLevel * 230);
    return legal(st).map((m) => ({ move: m, score: Math.max(-3000, Math.min(3000, search(apply(st, m), depth - 1, -Infinity, Infinity))) }));
  }
  // your moves, each with what it leaves you (her best answer, one move deep): to judge yours
  function yourOptions(st) {
    return legal(st).map((m) => ({ move: m, score: Math.max(-3000, Math.min(3000, search(apply(st, m), 1, -Infinity, Infinity))) }));
  }

  const board = el('div', 'chess');
  const squares = [];
  for (let i = 0; i < 64; i++) {
    const [r, c] = rc(i);
    const d = el('button', `chess__sq${(r + c) % 2 ? ' is-dark' : ''}`);
    d.addEventListener('click', () => tap(i));
    squares.push(d);
    board.append(d);
  }
  const caps = el('p', 'tag chess__caps');
  box.append(board, caps);
  let chosen = null;
  let targets = [];
  let over = false;
  let lastMove = null;
  let eye = null; // a move she's eyeing before she decides
  let mine = 0; // your moves so far
  const taken = { w: [], b: [] };
  function draw() {
    const check = inCheck(s) ? kingAt(s, s.turn) : -1;
    for (let i = 0; i < 64; i++) {
      const p = s.b[i];
      const d = squares[i];
      d.textContent = p ? GLYPH[p[1]] : '';
      d.className = `chess__sq${(Math.floor(i / 8) + (i % 8)) % 2 ? ' is-dark' : ''}${p ? ` is-${p[0]}` : ''}${i === chosen ? ' is-chosen' : ''}${targets.some((m) => m.to === i) ? ' is-target' : ''}${lastMove && (lastMove.from === i || lastMove.to === i) ? ' is-last' : ''}${eye && (eye.from === i || eye.to === i) ? ' is-eye' : ''}${i === check ? ' is-check' : ''}`;
    }
    caps.textContent = `${taken.b.map((k) => GLYPH[k]).join('')}  ·  ${taken.w.map((k) => GLYPH[k]).join('')}`;
  }
  function done() {
    const moves = legal(s);
    if (moves.length) return false;
    over = true;
    if (inCheck(s)) {
      if (s.turn === 'b') { say('youWin', 'surprised'); played('chess', 'you'); } else { say('herWin', 'smug'); played('chess', 'her'); }
    } else { say('draw', 'calm'); played('chess', 'draw'); }
    return true;
  }
  function move(m) {
    const n = apply(s, m);
    if (n.took) taken[s.turn === 'w' ? 'w' : 'b'].push(n.took[1]);
    lastMove = m;
    s = n;
  }
  function tap(i) {
    if (over || s.turn !== 'w') return;
    const t = targets.find((m) => m.to === i);
    if (t) {
      buzz();
      const took = s.b[i] || t.enPassant;
      // how good was it: what it leaves you next to the best you had (lower = better for you)
      const opts = yourOptions(s);
      const best = Math.min(...opts.map((o) => o.score));
      const yours = opts.find((o) => o.move.from === t.from && o.move.to === t.to)?.score ?? best;
      const loss = yours - best;
      const second = opts.map((o) => o.score).sort((a, b) => a - b)[1] ?? best;
      // your opening: she remembers it
      if (mine === 0) {
        const key = `${t.from}-${t.to}`;
        const usual = brain.habitOf('open');
        if (usual && usual.total >= 3 && usual.share >= 0.6 && usual.value === key) brain.line('openRepeat', 'smug', {}, 2);
        brain.habit('open', key);
      }
      mine += 1;
      move(t);
      chosen = null;
      targets = [];
      draw();
      if (done()) return;
      if (inCheck(s)) say('inCheck', 'surprised');
      else if (took && Math.random() < 0.5) say('lost', 'angry');
      else if (mine > 1) brain.yourMove(loss <= 0 ? (second - best > 150 ? 1 : 0.8) : Math.max(0, 1 - loss / 300), { missed: loss > 60 });
      face.src = `${FACES}face-thinking.png`;
      act('think', 2400);
      setTimeout(herMove, 120);
      return;
    }
    if (s.b[i]?.[0] === 'w') {
      chosen = i;
      targets = legal(s).filter((m) => m.from === i);
    } else {
      chosen = null;
      targets = [];
    }
    draw();
  }
  function herMove() {
    const choice = brain.choose(think(s), { scale: 300 });
    if (!choice) return done();
    const m = choice.move;
    const took = s.b[m.to] || m.enPassant;
    const wait = brain.hesitation(choice, (k) => { eye = k; draw(); });
    setTimeout(() => {
      eye = null;
      move(m);
      draw();
      if (done()) return;
      if (inCheck(s)) say('check', 'smug');
      else if (took && Math.random() < 0.5) say('took', 'grin');
      else brain.afterHer(choice);
      // how it's going: the pieces on the board, her side positive
      const material = evaluate(s) / 900;
      const was = brain.mood.confidence;
      brain.standing(Math.max(-1, Math.min(1, material)));
      if (material > 0.35 && was < 0.6 && Math.random() < 0.4) brain.line('material', 'smug', {}, 0);
      if (material < -0.35 && was > 0.4 && Math.random() < 0.4) brain.line('behind', 'cringe', {}, 0);
      face.src = `${FACES}face-${brain.face()}.png`;
      brain.yourTurn();
    }, wait + brain.thinkTime({ choice, many: choice.sorted.length }));
  }
  draw();
  brain.yourTurn();
}

// ---------- ping pong ----------
function pong(box) {
  const css = getComputedStyle(document.documentElement);
  const YELLOW = css.getPropertyValue('--yellow').trim() || '#fcee0a';
  const GREEN = '#36ff7a';
  const score = el('div', 'mines__info');
  const you = el('span', '', `${W.you} 0`);
  const her = el('span', '', `${W.her} 0`);
  score.append(you, her);
  const cv = el('canvas', 'pong');
  box.append(score, cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(box.clientWidth || 340, 460);
  const h = Math.round(Math.min(w * 1.35, Math.max(320, window.innerHeight - cv.getBoundingClientRect().top - 110)));
  cv.width = w * dpr; cv.height = h * dpr;
  cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const pw = w * 0.24, ph = 10, r = 7;
  const mask = new Image();
  mask.src = `${FACES}capri-face.png`;
  const trail = [];
  // her, like a player (brain.js): she reads the ball only after a reaction time, guesses where it
  // will land (wall bounces included) roughly at first and better as it comes, gets tired on long
  // rallies unless she's in the zone, overreaches when annoyed, and smashes when she's confident
  const st = { me: w / 2, cap: w / 2, bx: w / 2, by: h / 2, vx: 0, vy: 0, mine: 0, hers: 0, wait: 0, over: false, react: 0, guess: 0, rally: 0, coming: false };
  const serve = (toward) => {
    const speed = h * { easy: 0.55, normal: 0.7, hard: 0.85 }[level];
    const a = (Math.random() - 0.5) * 0.9;
    st.bx = w / 2; st.by = h / 2;
    st.vx = Math.sin(a) * speed; st.vy = Math.cos(a) * speed * toward;
    st.wait = 0.8;
    st.rally = 0;
    st.coming = false;
  };
  const herY = 18 + ph;
  // where the ball will cross her line, folding the wall bounces
  const landing = () => {
    if (st.vy >= 0) return w / 2;
    const t = (st.by - herY) / -st.vy;
    let x = st.bx + st.vx * t;
    const lo = r, hi = w - r, span = hi - lo;
    x = ((x - lo) % (2 * span) + 2 * span) % (2 * span);
    return lo + (x > span ? 2 * span - x : x);
  };
  const point = (mine) => {
    buzz();
    if (mine) { st.mine += 1; you.textContent = `${W.you} ${st.mine}`; brain.event('yourPoint'); }
    else { st.hers += 1; her.textContent = `${W.her} ${st.hers}`; brain.event('herPoint'); }
    brain.event('calm');
    brain.standing((st.hers - st.mine) / 4);
    if (st.mine >= 5 || st.hers >= 5) {
      st.over = true;
      if (st.mine >= 5) { say('youWin', 'surprised'); played('pong', 'you'); }
      else { say('herWin', 'smug'); played('pong', 'her'); }
      return;
    }
    if (!brain.line(st.mine >= 4 && st.hers < 4 ? 'comeback' : st.hers >= 4 && st.mine < 4 ? 'confident' : 'none', brain.face(), {}, 1)) say(mine ? 'yourPoint' : 'herPoint', mine ? brain.face() : 'grin');
    serve(mine ? -1 : 1);
  };
  const follow = (e) => {
    const t = e.touches?.[0] || e;
    const rect = cv.getBoundingClientRect();
    st.me = Math.max(pw / 2, Math.min(w - pw / 2, t.clientX - rect.left));
    if (e.cancelable) e.preventDefault();
  };
  cv.addEventListener('touchstart', follow, { passive: false });
  cv.addEventListener('touchmove', follow, { passive: false });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') follow(e); });
  const hitPaddle = (px, y, dir) => {
    if (Math.abs(st.bx - px) > pw / 2 + r) return false;
    const off = (st.bx - px) / (pw / 2); // -1..1: where on the paddle
    // her smash: confident, she hits it harder now and then
    const smash = dir > 0 && brain.mood.confidence > 0.68 && Math.random() < 0.3 ? 1.18 : 1;
    const speed = Math.min(Math.hypot(st.vx, st.vy) * 1.06 * smash, h * 1.9);
    const a = off * 1.05;
    st.vx = Math.sin(a) * speed; st.vy = Math.cos(a) * speed * dir;
    st.by = y;
    st.rally += 1;
    brain.event('rally', st.rally);
    return true;
  };
  let last = performance.now();
  let raf = 0;
  const tick = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!st.over) {
      if (st.wait > 0) st.wait -= dt;
      else {
        st.bx += st.vx * dt; st.by += st.vy * dt;
        if (st.bx < r) { st.bx = r; st.vx = Math.abs(st.vx); }
        if (st.bx > w - r) { st.bx = w - r; st.vx = -Math.abs(st.vx); }
        const myY = h - 18 - ph;
        if (st.vy > 0 && st.by + r >= myY && st.by < myY + ph) { if (hitPaddle(st.me, myY - r, -1)) buzz(); }
        if (st.vy < 0 && st.by - r <= herY && st.by > herY - ph) hitPaddle(st.cap, herY + r, 1);
        if (st.by > h + r) point(false);
        else if (st.by < -r) point(true);
      }
      // her paddle
      const sk = brain.skill();
      const mood = brain.mood;
      if (st.vy < 0 && !st.coming) {
        // it's coming her way: she notices after a moment, with a first rough guess
        st.coming = true;
        st.react = 0.32 - sk * 0.24 + Math.random() * 0.08;
        st.guess = (Math.random() - 0.5) * 2 * (1 - sk) * w * 0.45;
      }
      if (st.vy > 0) st.coming = false;
      let goal = w / 2;
      if (st.coming) {
        if (st.react > 0) { st.react -= dt; goal = st.cap; }
        else {
          const near = Math.max(0, Math.min(1, (st.by - herY) / (h * 0.85))); // 1 far … 0 at her line
          goal = landing() + st.guess * (0.25 + near * 0.75);
          if (mood.tilt > 0.4) goal += Math.sign(goal - st.cap) * mood.tilt * 18; // overreaching
        }
      }
      const tired = Math.min(0.3, st.rally * 0.014 * (1 - mood.focus));
      const max = h * (0.45 + sk * 0.75) * (1 - tired) * dt;
      st.cap += Math.max(-max, Math.min(max, goal - st.cap));
      st.cap = Math.max(pw / 2, Math.min(w - pw / 2, st.cap));
    }
    // a neon court: grid, her half in red, yours in cyan, her mask big and faint in the middle
    g.fillStyle = '#0b0a10';
    g.fillRect(0, 0, w, h);
    g.lineWidth = 1;
    for (let x = 0; x <= w; x += 28) { g.strokeStyle = 'rgba(0, 240, 255, 0.08)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 28) { g.strokeStyle = y < h / 2 ? 'rgba(255, 32, 82, 0.1)' : 'rgba(0, 240, 255, 0.08)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    if (mask.complete && mask.naturalWidth) { g.globalAlpha = 0.1; g.drawImage(mask, w / 2 - w * 0.22, h / 2 - w * 0.22, w * 0.44, w * 0.44); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(255, 32, 82, 0.6)';
    g.setLineDash([10, 8]);
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.setLineDash([]);
    g.shadowBlur = 16;
    // her paddle, with her mask on it
    g.fillStyle = GREEN; g.shadowColor = GREEN;
    g.fillRect(st.cap - pw / 2, 18, pw, ph);
    g.shadowBlur = 0;
    if (mask.complete && mask.naturalWidth) g.drawImage(mask, st.cap - 12, 18 + ph / 2 - 12, 24, 24);
    g.shadowBlur = 16;
    g.fillStyle = YELLOW; g.shadowColor = YELLOW;
    g.fillRect(st.me - pw / 2, h - 18 - ph, pw, ph);
    if (!st.over) {
      trail.push([st.bx, st.by]);
      if (trail.length > 8) trail.shift();
      trail.forEach(([x, y], i) => { g.globalAlpha = (i + 1) / trail.length * 0.35; g.fillStyle = st.vy < 0 ? GREEN : '#00f0ff'; g.beginPath(); g.arc(x, y, r * (0.5 + i / trail.length / 2), 0, Math.PI * 2); g.fill(); });
      g.globalAlpha = 1;
      g.fillStyle = YELLOW; g.shadowColor = YELLOW;
      g.beginPath(); g.arc(st.bx, st.by, r, 0, Math.PI * 2); g.fill();
    }
    g.shadowBlur = 0;
    raf = requestAnimationFrame(tick);
  };
  serve(1);
  raf = requestAnimationFrame(tick);
  stopGame = () => cancelAnimationFrame(raf);
}

// ---------- rock, paper, scissors ----------
function rps(box) {
  const HANDS = [['rock', '✊'], ['paper', '✋'], ['scissors', '✌']];
  const beats = (a, b) => (a + 2) % 3 === b; // rock 0 > scissors 2, paper 1 > rock 0, scissors 2 > paper 1
  const score = el('div', 'mines__info');
  const you = el('span', '', `${W.you} 0`);
  const her = el('span', '', `${W.her} 0`);
  score.append(you, her);
  const show = el('div', 'rps__show');
  const mineHand = el('span', 'rps__hand', '?');
  const herHand = el('span', 'rps__hand is-her', '?');
  show.append(mineHand, el('span', 'rps__vs', 'VS'), herHand);
  const acts = el('div', 'rps__acts');
  const btns = HANDS.map(([id, icon], i) => {
    const b = el('button', 'game rps__pick');
    b.append(el('span', 'game__icon', icon), el('span', 'game__name', W[id]));
    b.addEventListener('click', () => throwHand(i));
    acts.append(b);
    return b;
  });
  box.append(score, show, acts);
  const st = { mine: 0, hers: 0, seen: [], busy: false, said: null, lie: false };
  const beat = (x) => (x + 1) % 3; // what beats x
  // she guesses your next hand (no peeking): what you did after your last hand this game, and your
  // favourite hands from all your games against her
  const guess = () => {
    const h = st.seen;
    const smart = Math.max(0, Math.min(0.9, (brain.skill() - 0.2) * 1.15));
    if (Math.random() >= smart) return Math.floor(Math.random() * 3);
    const counts = [0, 0, 0];
    const past = brain.habitOf('hand')?.counts || {};
    for (let k = 0; k < 3; k++) counts[k] += (past[k] || 0) * 0.15;
    for (let i = 1; i < h.length; i++) if (h[i - 1] === h[h.length - 1]) counts[h[i]] += 1;
    h.forEach((x) => { counts[x] += 0.3; });
    if (!counts.some(Boolean)) return Math.floor(Math.random() * 3);
    return beat(counts.indexOf(Math.max(...counts)));
  };
  // her bluff: now and then she tells you what she'll throw. Whether it's true depends on you:
  // if you usually believe her (you play what beats it), she lies
  const announce = () => {
    st.said = null;
    if (st.over || Math.random() > 0.28) return;
    const trusting = brain.habitOf('believe');
    st.lie = trusting && trusting.total >= 2 ? trusting.counts.yes / trusting.total > 0.5 : Math.random() < 0.5;
    st.said = Math.floor(Math.random() * 3);
    brain.line('announce', 'wink', { x: W[HANDS[st.said][0]].toLowerCase() }, 2);
  };
  function throwHand(i) {
    if (st.busy || st.over) return;
    buzz();
    st.busy = true;
    let hers = guess();
    if (st.said != null) {
      // she said it: the truth, or the hand that beats the one you'd play if you believed her
      hers = st.lie ? beat(beat(st.said)) : st.said;
      brain.habit('believe', i === beat(st.said) ? 'yes' : 'no');
    }
    const said = st.said;
    st.said = null;
    st.seen.push(i);
    brain.habit('hand', i);
    // the same hand three times: she notices
    const n = st.seen.length;
    if (n >= 3 && st.seen[n - 1] === st.seen[n - 2] && st.seen[n - 2] === st.seen[n - 3]) brain.line('pattern', 'smug', { x: W[HANDS[i][0]].toLowerCase() }, 2);
    mineHand.textContent = HANDS[i][1];
    herHand.textContent = '…';
    btns.forEach((b, k) => b.classList.toggle('is-chosen', k === i));
    say('think', 'thinking');
    setTimeout(() => {
      herHand.textContent = HANDS[hers][1];
      herHand.classList.remove('is-pop'); void herHand.offsetWidth; herHand.classList.add('is-pop');
      const spoke = said != null && brain.line(st.lie ? 'lied' : 'honest', st.lie ? 'laugh' : 'calm', {}, 2);
      if (i === hers) { if (!spoke) say('rpsTie', 'calm'); }
      else if (beats(i, hers)) { st.mine += 1; you.textContent = `${W.you} ${st.mine}`; brain.event('yourPoint'); if (!spoke) say('rpsYours', brain.face()); }
      else { st.hers += 1; her.textContent = `${W.her} ${st.hers}`; brain.event('herPoint'); if (!spoke) say('rpsMine', 'grin'); }
      brain.standing((st.hers - st.mine) / 2);
      st.busy = false;
      if (st.mine < 3 && st.hers < 3) setTimeout(announce, 1400);
      if (st.mine >= 3 || st.hers >= 3) {
        st.over = true;
        btns.forEach((b) => { b.disabled = true; });
        setTimeout(() => {
          if (st.mine >= 3) { say('youWin', 'surprised'); played('rps', 'you'); }
          else { say('herWin', 'smug'); played('rps', 'her'); }
        }, 900);
      }
    }, 650);
  }
}


// ---------- Conecta 4 (1.11.0) ----------
// 7 columns, 6 rows; you drop yellow, she drops her mask. Her eye: minimax with a cut-off, deeper the
// harder the level, scored by the lines of four still open for each side.
function connect4(box) {
  const C = 7, R = 6;
  const b = Array(C * R).fill(0); // 1 you, 2 her; row 0 at the top
  const at = (c, r) => b[r * C + c];
  const grid = el('div', 'c4');
  const cells = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const d = el('button', 'c4__cell');
    d.addEventListener('click', () => mine(c));
    grid.append(d);
    cells.push(d);
  }
  box.append(grid);
  const depth = { easy: 2, normal: 4, hard: 6 }[level] || 4;
  let over = false, busy = false, eye = -1, last = -1;
  const drawB = () => b.forEach((v, i) => {
    cells[i].className = `c4__cell${v === 1 ? ' is-you' : v === 2 ? ' is-her' : ''}${i === last ? ' is-last' : ''}${!v && i % C === eye ? ' is-eye' : ''}`;
  });
  const free = (c) => { for (let r = R - 1; r >= 0; r--) if (!at(c, r)) return r; return -1; };
  const WIN4 = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const ce = c + dc * 3, re = r + dr * 3;
    if (ce < 0 || ce >= C || re < 0 || re >= R) continue;
    WIN4.push([0, 1, 2, 3].map((k) => (r + dr * k) * C + c + dc * k));
  }
  const winner = () => {
    for (const w of WIN4) { const v = b[w[0]]; if (v && w.every((i) => b[i] === v)) return v; }
    return b.every(Boolean) ? 3 : 0;
  };
  // how good the board is for her: open lines, weighted by how full they are
  const heur = () => {
    let s = 0;
    for (const w of WIN4) {
      let h = 0, y = 0;
      for (const i of w) { if (b[i] === 2) h++; else if (b[i] === 1) y++; }
      if (h && !y) s += h === 3 ? 12 : h === 2 ? 3 : 1;
      else if (y && !h) s -= y === 3 ? 14 : y === 2 ? 3 : 1;
    }
    return s;
  };
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  const search = (who, d, alpha, beta) => {
    const w = winner();
    if (w === 2) return 1000 + d;
    if (w === 1) return -1000 - d;
    if (w === 3) return 0;
    if (!d) return heur();
    let best = who === 2 ? -1e9 : 1e9;
    for (const c of ORDER) {
      const r = free(c);
      if (r < 0) continue;
      b[r * C + c] = who;
      const v = search(who === 2 ? 1 : 2, d - 1, alpha, beta);
      b[r * C + c] = 0;
      if (who === 2) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
      if (beta <= alpha) break;
    }
    return best;
  };
  const options = (who) => {
    const out = [];
    for (const c of ORDER) {
      const r = free(c);
      if (r < 0) continue;
      b[r * C + c] = who;
      const v = search(who === 2 ? 1 : 2, depth - 1, -1e9, 1e9);
      b[r * C + c] = 0;
      out.push({ move: c, score: who === 2 ? v : -v });
    }
    return out;
  };
  function end(w) {
    over = true;
    if (w === 1) { say('youWin', 'surprised'); played('c4', 'you'); }
    else if (w === 2) { say('herWin', 'smug'); played('c4', 'her'); }
    else { say('draw', 'calm'); played('c4', 'draw'); }
  }
  function drop(c, who) {
    const r = free(c);
    b[r * C + c] = who;
    last = r * C + c;
    drawB();
    return winner();
  }
  function mine(c) {
    if (over || busy || free(c) < 0) return;
    buzz();
    const yours = options(1);
    const top = Math.max(...yours.map((o) => o.score)), low = Math.min(...yours.map((o) => o.score));
    const sc = yours.find((o) => o.move === c).score;
    const w = drop(c, 1);
    if (w) return end(w);
    if (top !== low) brain.yourMove(sc === top ? 1 : Math.max(0, (sc - low) / (top - low)) * 0.7, { missed: sc < top });
    hers();
  }
  function hers() {
    busy = true;
    const choice = brain.choose(options(2), { scale: 30 });
    face.src = `${FACES}face-thinking.png`;
    act('think', 1500);
    const wait = brain.hesitation(choice, (k) => { eye = k ?? -1; drawB(); });
    setTimeout(() => {
      if (over) return; // (left meanwhile)
      eye = -1;
      busy = false;
      const w2 = drop(choice.move, 2);
      if (w2) return end(w2);
      brain.afterHer(choice);
      brain.standing(Math.max(-1, Math.min(1, heur() / 40)));
      face.src = `${FACES}face-${brain.face()}.png`;
      brain.yourTurn();
    }, wait + brain.thinkTime({ choice, many: 7 }));
  }
  drawB();
  // (1.12.0, community: "would we be able to have capri go first in connect 4? Im down 21-0") whoever
  // didn't start the last game starts this one: every other game she goes first
  stopGame = () => { over = true; };
  let herFirst = false;
  try { herFirst = localStorage.getItem('capri.c4.first') === 'you'; localStorage.setItem('capri.c4.first', herFirst ? 'her' : 'you'); } catch {}
  if (herFirst) { busy = true; say(W.c4Her[Math.floor(Math.random() * W.c4Her.length)], 'smug'); setTimeout(() => { if (!over) hers(); }, 900); } else { say(W.c4You, 'look'); brain.yourTurn(); }
}

// ---------- Memorama (1.11.0) ----------
// 16 cards, 8 pairs of her faces. You and her by turns: a pair = a point and you go again. She remembers
// the cards she has seen, not perfectly: the better she plays, the more of them she keeps.
function memory(box) {
  const KINDS = ['smug', 'laugh', 'love', 'wink', 'angry', 'surprised', 'sleepy', 'cringe', 'thinking', 'focus', 'bored', 'sad'];
  const kinds = [...KINDS].sort(() => Math.random() - 0.5).slice(0, 8);
  const deck = [...kinds, ...kinds].sort(() => Math.random() - 0.5);
  const state = deck.map(() => 'down'); // down | up | gone
  const seen = new Map(); // index -> kind she remembers
  const score = el('div', 'mines__info');
  const youS = el('span', '', `${W.you} 0`), herS = el('span', '', `${W.her} 0`);
  score.append(youS, herS);
  const grid = el('div', 'memo');
  const btns = deck.map((k, i) => {
    const d = el('button', 'memo__card');
    d.addEventListener('click', () => mine(i));
    grid.append(d);
    return d;
  });
  box.append(score, grid);
  let pts = { you: 0, her: 0 }, open = [], turn = 'you', busy = false, over = false;
  const drawM = () => deck.forEach((k, i) => {
    const st = state[i];
    btns[i].className = `memo__card is-${st}`;
    btns[i].style.backgroundImage = st === 'down' ? '' : `url(${FACES}face-${k}.png)`;
  });
  const keep = () => Math.random() < 0.35 + brain.skill() * 0.6;
  const remember = (i) => { if (keep()) seen.set(i, deck[i]); };
  const forgetGone = () => { for (const i of [...seen.keys()]) if (state[i] === 'gone') seen.delete(i); };
  function check() {
    const [a, c] = open;
    const pair = deck[a] === deck[c];
    setTimeout(() => {
      if (pair) {
        state[a] = state[c] = 'gone';
        pts[turn] += 1;
        youS.textContent = `${W.you} ${pts.you}`; herS.textContent = `${W.her} ${pts.her}`;
        brain.event(turn === 'her' ? 'herPoint' : 'yourPoint');
        say(turn === 'her' ? 'memoMine' : 'memoYours', turn === 'her' ? 'smug' : 'surprised');
      } else {
        state[a] = state[c] = 'down';
        if (turn === 'her') say('memoMiss', 'cringe');
        turn = turn === 'you' ? 'her' : 'you';
      }
      open = [];
      forgetGone();
      drawM();
      brain.standing((pts.her - pts.you) / 8);
      if (state.every((x) => x === 'gone')) {
        over = true;
        const r = pts.you > pts.her ? 'you' : pts.her > pts.you ? 'her' : 'draw';
        say(r === 'you' ? 'youWin' : r === 'her' ? 'herWin' : 'draw', r === 'you' ? 'surprised' : r === 'her' ? 'smug' : 'calm');
        return played('memo', r);
      }
      busy = false;
      if (turn === 'her') herTurn(); else brain.yourTurn();
    }, pair ? 600 : 1000);
  }
  function flip(i) {
    state[i] = 'up';
    open.push(i);
    remember(i);
    drawM();
  }
  function mine(i) {
    if (over || busy || turn !== 'you' || state[i] !== 'down') return;
    buzz();
    flip(i);
    if (open.length === 2) { busy = true; check(); }
  }
  function herTurn() {
    busy = true;
    face.src = `${FACES}face-thinking.png`;
    act('think', 1400);
    const down = state.map((s, i) => (s === 'down' ? i : -1)).filter((i) => i >= 0);
    // a pair she knows?
    const byKind = {};
    for (const [i, k] of seen) if (state[i] === 'down') (byKind[k] = byKind[k] || []).push(i);
    const known = Object.values(byKind).find((l) => l.length >= 2);
    let first = known ? known[0] : down.filter((i) => !seen.has(i))[0] ?? down[0];
    if (!known) { const unknown = down.filter((i) => !seen.has(i)); first = unknown.length ? unknown[Math.floor(Math.random() * unknown.length)] : down[Math.floor(Math.random() * down.length)]; }
    setTimeout(() => {
      flip(first);
      const k = deck[first];
      const match = [...seen].find(([i, kk]) => kk === k && i !== first && state[i] === 'down');
      const rest = state.map((s, i) => (s === 'down' ? i : -1)).filter((i) => i >= 0);
      const unknown = rest.filter((i) => !seen.has(i));
      const second = match ? match[0] : (unknown.length ? unknown : rest)[Math.floor(Math.random() * (unknown.length ? unknown : rest).length)];
      setTimeout(() => { flip(second); check(); }, 700 + Math.random() * 500);
    }, 700 + Math.random() * 600);
  }
  drawM();
  brain.yourTurn();
}

// ---------- Secuencia neural (1.11.0) ----------
// Four neon pads; she shows a sequence one longer each round, you repeat it. Her record to beat depends
// on the level; your best stays on this phone.
function sequence(box) {
  const goal = { easy: 6, normal: 9, hard: 13 }[level] || 9;
  const info = el('div', 'mines__info');
  const roundS = el('span', '', `${W.round} 0`);
  info.append(roundS, el('span', '', fillN(W.simonGoal, goal)));
  const pads = el('div', 'simon');
  const COLORS = ['green', 'red', 'cyan', 'yellow'];
  const btns = COLORS.map((c, i) => {
    const d = el('button', `simon__pad is-${c}`);
    d.addEventListener('click', () => press(i));
    pads.append(d);
    return d;
  });
  box.append(info, pads);
  const seq = [];
  let pos = 0, listening = false, over = false;
  const timers = [];
  stopGame = () => timers.forEach(clearTimeout);
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const flash = (i, ms = 360) => { btns[i].classList.add('is-lit'); later(() => btns[i].classList.remove('is-lit'), ms); };
  function round() {
    seq.push(Math.floor(Math.random() * 4));
    roundS.textContent = `${W.round} ${seq.length}`;
    listening = false;
    pos = 0;
    say('simonWatch', 'look');
    act('think');
    const step = Math.max(260, 620 - seq.length * 25);
    seq.forEach((v, k) => later(() => flash(v, step * 0.7), 700 + k * step));
    later(() => { listening = true; say('simonGo', 'smug'); act('watch'); brain.yourTurn(); }, 700 + seq.length * step);
  }
  function press(i) {
    if (!listening || over) return;
    buzz();
    flash(i, 220);
    if (i !== seq[pos]) {
      over = true;
      listening = false;
      const reached = seq.length - 1;
      say(fillN(pickOne(W.simonFail), seq.length), reached >= goal ? 'surprised' : 'smug');
      return later(() => played('simon', reached >= goal ? 'you' : 'her'), 900);
    }
    pos += 1;
    if (pos === seq.length) {
      listening = false;
      brain.event('yourPoint');
      if (seq.length === goal) brain.line('youGood', 'surprised', {}, 2); else if (Math.random() < 0.4) say('simonGood', 'look');
      later(round, 900);
    }
  }
  later(round, 600);
}
function fillN(s, n) { return String(s).replace('{n}', n); }
function pickOne(list) { return Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list; }

// ---------- (1.12.0, Emma: "añade 3 minijuegos nuevos") Reflejos, Adivina el número, Mayor o menor ----------
const W_112 = {
  es: { react: 'Reflejos', reactHow: 'Toca sus caras antes de que se apaguen. 30 segundos.', guess: 'Adivina el número', guessHow: 'Pienso un número del 1 al 100. Te digo si es más o menos.', hilo: 'Mayor o menor', hiloHow: '¿La siguiente carta es mayor o menor? Supera mi racha.',
    time: 'Tiempo', points: 'Puntos', goalN: 'Mi marca: {n}', tries: 'Intentos', higher: 'Mayor', lower: 'Menor', send: 'Probar', streak: 'Racha',
    reactGo: ['¡Ya!', 'Rápido, rápido.', 'A ver esos dedos.'], reactMiss: ['Lenta… o lento.', 'Se te fue.', 'Uy, tarde.'],
    up: ['Más alto.', 'Sube.', 'Más, {name}.'], down: ['Más bajo.', 'Baja.', 'Menos.'], hot: ['¡Caliente!', 'Ya casi.'],
    gotIt: ['¡Ese era! Lo leíste en mi chip.', 'Correcto. ¿Cómo?'], gaveUp: ['Era el {n}. Te faltó poco… o no.'],
    hiloRight: ['Bien.', 'Suerte de principiante.', 'Sigue.'], hiloWrong: ['Nop. Racha de {n}.', 'Fallaste. Llegaste a {n}.'] },
  en: { react: 'Reflexes', reactHow: 'Tap her faces before they go dark. 30 seconds.', guess: 'Guess the number', guessHow: 'I think of a number from 1 to 100. I tell you higher or lower.', hilo: 'Higher or lower', hiloHow: 'Is the next card higher or lower? Beat my streak.',
    time: 'Time', points: 'Points', goalN: 'My score: {n}', tries: 'Tries', higher: 'Higher', lower: 'Lower', send: 'Try', streak: 'Streak',
    reactGo: ['Go!', 'Quick, quick.', 'Show me those fingers.'], reactMiss: ['Too slow.', 'Missed it.', 'Oops, late.'],
    up: ['Higher.', 'Go up.', 'More, {name}.'], down: ['Lower.', 'Go down.', 'Less.'], hot: ['Hot!', 'Almost.'],
    gotIt: ['That\'s it! You read my chip.', 'Correct. How?'], gaveUp: ['It was {n}. So close… or not.'],
    hiloRight: ['Nice.', 'Beginner\'s luck.', 'Keep going.'], hiloWrong: ['Nope. Streak of {n}.', 'Wrong. You got to {n}.'] },
  fr: { react: 'Réflexes', reactHow: 'Touche ses visages avant qu\'ils s\'éteignent. 30 secondes.', guess: 'Devine le nombre', guessHow: 'Je pense à un nombre de 1 à 100. Je te dis plus ou moins.', hilo: 'Plus ou moins', hiloHow: 'La carte suivante est plus haute ou plus basse ? Bats ma série.',
    time: 'Temps', points: 'Points', goalN: 'Mon score : {n}', tries: 'Essais', higher: 'Plus haut', lower: 'Plus bas', send: 'Essayer', streak: 'Série',
    reactGo: ['Go !', 'Vite, vite.', 'Montre-moi tes doigts.'], reactMiss: ['Trop lent.', 'Raté.', 'Oups, en retard.'],
    up: ['Plus.', 'Monte.', 'Plus haut, {name}.'], down: ['Moins.', 'Descends.', 'Plus bas.'], hot: ['Chaud !', 'Presque.'],
    gotIt: ['C\'est ça ! Tu as lu ma puce.', 'Correct. Comment ?'], gaveUp: ['C\'était {n}. Presque… ou pas.'],
    hiloRight: ['Bien.', 'La chance du débutant.', 'Continue.'], hiloWrong: ['Non. Série de {n}.', 'Raté. Tu es arrivé à {n}.'] },
  pt: { react: 'Reflexos', reactHow: 'Toque nos rostos dela antes que apaguem. 30 segundos.', guess: 'Adivinhe o número', guessHow: 'Penso num número de 1 a 100. Digo se é mais ou menos.', hilo: 'Maior ou menor', hiloHow: 'A próxima carta é maior ou menor? Supere minha sequência.',
    time: 'Tempo', points: 'Pontos', goalN: 'Minha marca: {n}', tries: 'Tentativas', higher: 'Maior', lower: 'Menor', send: 'Tentar', streak: 'Sequência',
    reactGo: ['Já!', 'Rápido, rápido.', 'Mostra esses dedos.'], reactMiss: ['Devagar demais.', 'Passou.', 'Ops, atrasado.'],
    up: ['Mais alto.', 'Sobe.', 'Mais, {name}.'], down: ['Mais baixo.', 'Desce.', 'Menos.'], hot: ['Quente!', 'Quase.'],
    gotIt: ['Era esse! Você leu meu chip.', 'Certo. Como?'], gaveUp: ['Era {n}. Quase… ou não.'],
    hiloRight: ['Boa.', 'Sorte de principiante.', 'Continua.'], hiloWrong: ['Não. Sequência de {n}.', 'Errou. Chegou a {n}.'] },
  ru: { react: 'Реакция', reactHow: 'Нажимай на её лица, пока не погасли. 30 секунд.', guess: 'Угадай число', guessHow: 'Я загадала число от 1 до 100. Скажу, больше или меньше.', hilo: 'Больше или меньше', hiloHow: 'Следующая карта больше или меньше? Побей мою серию.',
    time: 'Время', points: 'Очки', goalN: 'Мой рекорд: {n}', tries: 'Попытки', higher: 'Больше', lower: 'Меньше', send: 'Проверить', streak: 'Серия',
    reactGo: ['Старт!', 'Быстрее, быстрее.', 'Покажи пальцы.'], reactMiss: ['Медленно.', 'Упустил.', 'Ой, поздно.'],
    up: ['Больше.', 'Выше.', 'Ещё, {name}.'], down: ['Меньше.', 'Ниже.', 'Поменьше.'], hot: ['Горячо!', 'Почти.'],
    gotIt: ['Оно! Ты прочитал мой чип.', 'Верно. Как?'], gaveUp: ['Это было {n}. Почти… или нет.'],
    hiloRight: ['Хорошо.', 'Новичкам везёт.', 'Дальше.'], hiloWrong: ['Нет. Серия {n}.', 'Ошибка. Ты дошёл до {n}.'] },
  vi: { react: 'Phản xạ', reactHow: 'Chạm vào mặt cô ấy trước khi tắt. 30 giây.', guess: 'Đoán số', guessHow: 'Mình nghĩ một số từ 1 đến 100. Mình nói lớn hơn hay nhỏ hơn.', hilo: 'Lớn hay nhỏ', hiloHow: 'Lá bài tiếp theo lớn hơn hay nhỏ hơn? Vượt chuỗi của mình.',
    time: 'Thời gian', points: 'Điểm', goalN: 'Điểm của mình: {n}', tries: 'Lượt', higher: 'Lớn hơn', lower: 'Nhỏ hơn', send: 'Thử', streak: 'Chuỗi',
    reactGo: ['Bắt đầu!', 'Nhanh, nhanh.', 'Cho mình xem tay nào.'], reactMiss: ['Chậm quá.', 'Trượt rồi.', 'Ối, muộn.'],
    up: ['Lớn hơn.', 'Lên nữa.', 'Thêm nữa, {name}.'], down: ['Nhỏ hơn.', 'Xuống.', 'Ít hơn.'], hot: ['Nóng!', 'Gần rồi.'],
    gotIt: ['Đúng rồi! Bạn đọc được chip của mình.', 'Chính xác. Sao hay vậy?'], gaveUp: ['Là {n}. Gần lắm… hoặc không.'],
    hiloRight: ['Tốt.', 'May mắn người mới.', 'Tiếp đi.'], hiloWrong: ['Sai. Chuỗi {n}.', 'Trượt. Bạn được {n}.'] },
  ja: { react: '反射神経', reactHow: '消える前に彼女の顔をタップ。30秒。', guess: '数当て', guessHow: '1から100の数を考えたよ。大きいか小さいか教えるね。', hilo: 'ハイ＆ロー', hiloHow: '次のカードは大きい？小さい？私の連続記録を超えて。',
    time: '時間', points: 'ポイント', goalN: '私の記録：{n}', tries: '回数', higher: '大きい', lower: '小さい', send: '試す', streak: '連続',
    reactGo: ['スタート！', '早く早く。', '指の速さ見せて。'], reactMiss: ['遅い。', '逃した。', 'あ、遅れた。'],
    up: ['もっと大きい。', '上だよ。', 'もっと、{name}。'], down: ['もっと小さい。', '下だよ。', 'もっと下。'], hot: ['近い！', 'もう少し。'],
    gotIt: ['正解！私のチップ読んだでしょ。', '正解。どうやって？'], gaveUp: ['正解は{n}。惜しい…かも。'],
    hiloRight: ['いいね。', 'ビギナーズラック。', '続けて。'], hiloWrong: ['ハズレ。{n}連続。', '残念。{n}まで行ったね。'] },
  de: { react: 'Reflexe', reactHow: 'Tippe ihre Gesichter an, bevor sie erlöschen. 30 Sekunden.', guess: 'Zahl raten', guessHow: 'Ich denke an eine Zahl von 1 bis 100. Ich sage dir höher oder tiefer.', hilo: 'Höher oder tiefer', hiloHow: 'Ist die nächste Karte höher oder tiefer? Schlag meine Serie.',
    time: 'Zeit', points: 'Punkte', goalN: 'Mein Rekord: {n}', tries: 'Versuche', higher: 'Höher', lower: 'Tiefer', send: 'Raten', streak: 'Serie',
    reactGo: ['Los!', 'Schnell, schnell.', 'Zeig mir deine Finger.'], reactMiss: ['Zu langsam.', 'Verpasst.', 'Ups, zu spät.'],
    up: ['Höher.', 'Rauf.', 'Mehr, {name}.'], down: ['Tiefer.', 'Runter.', 'Weniger.'], hot: ['Heiß!', 'Fast.'],
    gotIt: ['Das war\'s! Du hast meinen Chip gelesen.', 'Richtig. Wie?'], gaveUp: ['Es war {n}. Knapp… oder nicht.'],
    hiloRight: ['Gut.', 'Anfängerglück.', 'Weiter.'], hiloWrong: ['Nein. Serie von {n}.', 'Falsch. Du kamst auf {n}.'] },
  it: { react: 'Riflessi', reactHow: 'Tocca i suoi volti prima che si spengano. 30 secondi.', guess: 'Indovina il numero', guessHow: 'Penso a un numero da 1 a 100. Ti dico più alto o più basso.', hilo: 'Più alto o più basso', hiloHow: 'La prossima carta è più alta o più bassa? Batti la mia serie.',
    time: 'Tempo', points: 'Punti', goalN: 'Il mio record: {n}', tries: 'Tentativi', higher: 'Più alta', lower: 'Più bassa', send: 'Prova', streak: 'Serie',
    reactGo: ['Via!', 'Veloce, veloce.', 'Fammi vedere le dita.'], reactMiss: ['Troppo lento.', 'Persa.', 'Ops, in ritardo.'],
    up: ['Più alto.', 'Sali.', 'Di più, {name}.'], down: ['Più basso.', 'Scendi.', 'Di meno.'], hot: ['Fuoco!', 'Quasi.'],
    gotIt: ['Era quello! Hai letto il mio chip.', 'Giusto. Come?'], gaveUp: ['Era {n}. Quasi… o no.'],
    hiloRight: ['Bene.', 'Fortuna del principiante.', 'Continua.'], hiloWrong: ['No. Serie di {n}.', 'Sbagliato. Sei arrivato a {n}.'] },
};
Object.assign(W, W_112[lang] || W_112.es);

// Reflejos: her faces light up on a 3x3 grid; tap each before it goes dark. More points than her mark wins.
function reflexes(box) {
  const goal = { easy: 18, normal: 26, hard: 34 }[level] || 26;
  const life = { easy: 1300, normal: 950, hard: 700 }[level] || 950;
  const info = el('div', 'mines__info');
  const timeS = el('span', '', `${W.time} 30`);
  const ptsS = el('span', '', `${W.points} 0 · ${fillN(W.goalN, goal)}`);
  info.append(timeS, ptsS);
  const grid = el('div', 'ttt react');
  const FACE = ['capri-face', 'face-smug', 'face-wink', 'face-laugh', 'face-surprised', 'face-love'];
  const cells = Array.from({ length: 9 }, (_, i) => {
    const b = el('button', 'ttt__cell');
    b.addEventListener('click', () => hit(i));
    grid.append(b);
    return b;
  });
  box.append(info, grid);
  const lit = new Map();
  let points = 0, left = 30, over = false, misses = 0;
  const timers = [];
  let tick = 0, spawnT = 0;
  stopGame = () => { over = true; timers.forEach(clearTimeout); clearInterval(tick); clearTimeout(spawnT); };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  function light() {
    if (over) return;
    const free = cells.map((_, i) => i).filter((i) => !lit.has(i));
    if (free.length) {
      const i = free[Math.floor(Math.random() * free.length)];
      const c = cells[i];
      c.style.background = `var(--g-panel) url(../capri/assets/capri/${pick(FACE)}.png) center / 72% no-repeat`;
      c.classList.add('is-lit');
      lit.set(i, setTimeout(() => {
        lit.delete(i); c.classList.remove('is-lit'); c.style.background = '';
        misses += 1;
        if (misses % 4 === 0) say('reactMiss', 'smug');
      }, life));
    }
    spawnT = setTimeout(light, Math.max(260, 700 - (30 - left) * 12) * (0.7 + Math.random() * 0.6));
  }
  function hit(i) {
    if (over || !lit.has(i)) return;
    buzz();
    clearTimeout(lit.get(i));
    lit.delete(i);
    const c = cells[i];
    c.classList.remove('is-lit'); c.style.background = '';
    points += 1;
    ptsS.textContent = `${W.points} ${points} · ${fillN(W.goalN, goal)}`;
    if (points === goal) brain.line('youGood', 'surprised', {}, 2);
  }
  say('reactGo', 'grin');
  act('zone');
  later(light, 600);
  tick = setInterval(() => {
    left -= 1;
    timeS.textContent = `${W.time} ${left}`;
    if (left > 0) return;
    stopGame();
    lit.forEach((t) => clearTimeout(t));
    played('react', points > goal ? 'you' : points === goal ? 'draw' : 'her');
  }, 1000);
}

// Adivina el número: 1 to 100, she says higher or lower; fewer tries on harder levels.
function guessNumber(box) {
  const max = { easy: 10, normal: 7, hard: 6 }[level] || 7;
  const secret = 1 + Math.floor(Math.random() * 100);
  let tries = 0, lo = 1, hi = 100, over = false;
  const info = el('div', 'mines__info');
  const triesS = el('span', '', `${W.tries} 0/${max}`);
  const range = el('span', '', '1 – 100');
  info.append(triesS, range);
  const big = el('div', 'rps__show');
  const shown = el('span', 'rps__hand', '?');
  big.append(shown);
  const row = el('div', 'guess');
  const input = el('input', 'guess__in');
  Object.assign(input, { type: 'number', inputMode: 'numeric', min: 1, max: 100, placeholder: '1–100' });
  const go = el('button', 'pill pill--big', W.send);
  row.append(input, go);
  box.append(info, big, row);
  function tryIt() {
    if (over) return;
    const n = Math.round(Number(input.value));
    if (!(n >= 1 && n <= 100)) return;
    buzz();
    tries += 1;
    triesS.textContent = `${W.tries} ${tries}/${max}`;
    shown.textContent = String(n);
    shown.classList.remove('is-pop'); void shown.offsetWidth; shown.classList.add('is-pop');
    input.value = '';
    if (n === secret) {
      over = true;
      say('gotIt', 'surprised');
      return played('guess', 'you', tries);
    }
    if (n < secret) lo = Math.max(lo, n + 1); else hi = Math.min(hi, n - 1);
    range.textContent = `${lo} – ${hi}`;
    if (tries >= max) {
      over = true;
      shown.textContent = String(secret);
      say(fillN(pickOne(W.gaveUp), secret), 'smug');
      return played('guess', 'her', tries);
    }
    say(Math.abs(n - secret) <= 3 ? 'hot' : n < secret ? 'up' : 'down', Math.abs(n - secret) <= 3 ? 'surprised' : 'smug');
    act(Math.abs(n - secret) <= 3 ? 'shock' : 'smug', 1800);
  }
  go.addEventListener('click', tryIt);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryIt(); });
  say(W.guessHow, 'grin');
}

// Mayor o menor: one card up; is the next one higher or lower? (equal counts as yours) Beat her streak.
function higherLower(box) {
  const goal = { easy: 4, normal: 6, hard: 9 }[level] || 6;
  const SUITS = [['♠', false], ['♥', true], ['♦', true], ['♣', false]];
  const NAMES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const draw = () => ({ v: 1 + Math.floor(Math.random() * 13), s: SUITS[Math.floor(Math.random() * 4)] });
  const info = el('div', 'mines__info');
  const streakS = el('span', '', `${W.streak} 0`);
  info.append(streakS, el('span', '', fillN(W.goalN, goal)));
  const row = el('div', 'cards__row hilo');
  const acts = el('div', 'cards__acts');
  const up = pill('up', W.higher, 'pill pill--big');
  const down = pill('down', W.lower, 'pill pill--big');
  acts.append(up, down);
  box.append(info, row, acts);
  let card = draw(), streak = 0, over = false;
  const show = (c) => {
    const d = el('div', `card${c.s[1] ? ' is-red' : ''}`);
    d.append(el('b', '', NAMES[c.v - 1]), el('i', '', c.s[0]));
    row.innerHTML = '';
    row.append(d);
  };
  show(card);
  function choose(higher) {
    if (over) return;
    buzz();
    const next = draw();
    const right = next.v === card.v || (higher ? next.v > card.v : next.v < card.v);
    card = next;
    show(card);
    if (right) {
      streak += 1;
      streakS.textContent = `${W.streak} ${streak}`;
      if (streak === goal) { over = true; brain.line('youGood', 'surprised', {}, 2); return played('hilo', 'you'); }
      if (Math.random() < 0.45) say('hiloRight', 'look');
      return;
    }
    over = true;
    up.disabled = down.disabled = true;
    say(fillN(pickOne(W.hiloWrong), streak), 'smug');
    played('hilo', 'her');
  }
  up.addEventListener('click', () => choose(true));
  down.addEventListener('click', () => choose(false));
  say(W.hiloHow, 'grin');
}

// ---------- (1.13.0, Emma: "añade 3 minijuegos más") Atrapa regalos, Fusión, Carrera de dados ----------
const W_113 = {
  es: { gifts: 'Atrapa regalos', giftsHow: 'Mueve la cesta con el dedo. Regalos suman, carbón resta. 30 segundos.', merge: 'Fusión', mergeHow: 'Desliza para juntar números iguales y llega a la meta.', dice: 'Carrera de dados', diceHow: 'Tira y suma. Un 1 pierde el turno. Plántate para guardar tus puntos.',
    goalTile: 'Meta {n}', score: 'Puntos', best: 'Récord', roll: 'Tirar', turnPts: 'Turno',
    giftsGo: ['¡A atrapar!', 'Que no caiga ninguno.', 'Cesta lista.'], giftStar: ['¡Una estrella!', 'Brillante.'], giftCoal: ['Uy, carbón.', 'Eso no era regalo.', 'Portaste mal.'],
    mergeBig: ['Eso crece rápido.', 'Mira esos números.', 'Vas muy bien.'], mergeStuck: ['Sin movimientos… llegaste a {n}.', 'Se llenó. Tu mejor ficha: {n}.'],
    diceOne: ['¡Un 1! Pierdes el turno.', 'Uno. Qué mala suerte.'], diceHerOne: ['Un 1… no digas nada.', 'Ugh, un uno.'], diceHerHold: ['Me planto con {n}.', 'Guardo {n}. Suficiente.'] },
  en: { gifts: 'Catch the gifts', giftsHow: 'Move the basket with your finger. Gifts add, coal subtracts. 30 seconds.', merge: 'Merge', mergeHow: 'Swipe to join equal numbers and reach the goal.', dice: 'Dice race', diceHow: 'Roll and add up. A 1 loses the turn. Hold to bank your points.',
    goalTile: 'Goal {n}', score: 'Score', best: 'Best', roll: 'Roll', turnPts: 'Turn',
    giftsGo: ['Catch them!', 'Don\'t drop a single one.', 'Basket ready.'], giftStar: ['A star!', 'Shiny.'], giftCoal: ['Ew, coal.', 'That wasn\'t a gift.', 'Naughty list.'],
    mergeBig: ['That\'s growing fast.', 'Look at those numbers.', 'You\'re doing great.'], mergeStuck: ['No moves left… you got to {n}.', 'The board\'s full. Your best tile: {n}.'],
    diceOne: ['A 1! Turn lost.', 'One. Bad luck.'], diceHerOne: ['A 1… say nothing.', 'Ugh, a one.'], diceHerHold: ['I\'ll hold at {n}.', 'Banking {n}. Enough.'] },
  fr: { gifts: 'Attrape les cadeaux', giftsHow: 'Bouge le panier avec ton doigt. Les cadeaux ajoutent, le charbon retire. 30 secondes.', merge: 'Fusion', mergeHow: 'Glisse pour joindre les nombres égaux et atteindre l\'objectif.', dice: 'Course de dés', diceHow: 'Lance et additionne. Un 1 perd le tour. Garde pour mettre tes points à l\'abri.',
    goalTile: 'Objectif {n}', score: 'Score', best: 'Record', roll: 'Lancer', turnPts: 'Tour',
    giftsGo: ['Attrape-les !', 'N\'en laisse tomber aucun.', 'Panier prêt.'], giftStar: ['Une étoile !', 'Brillant.'], giftCoal: ['Beurk, du charbon.', 'Ce n\'était pas un cadeau.', 'Liste des vilains.'],
    mergeBig: ['Ça monte vite.', 'Regarde ces nombres.', 'Tu gères.'], mergeStuck: ['Plus de coups… tu as atteint {n}.', 'Grille pleine. Ta meilleure tuile : {n}.'],
    diceOne: ['Un 1 ! Tour perdu.', 'Un. Pas de chance.'], diceHerOne: ['Un 1… ne dis rien.', 'Ugh, un un.'], diceHerHold: ['Je garde {n}.', 'Je mets {n} de côté. Assez.'] },
  pt: { gifts: 'Pegue os presentes', giftsHow: 'Mova a cesta com o dedo. Presentes somam, carvão tira. 30 segundos.', merge: 'Fusão', mergeHow: 'Deslize para juntar números iguais e chegar à meta.', dice: 'Corrida de dados', diceHow: 'Jogue e some. Um 1 perde a vez. Pare para guardar seus pontos.',
    goalTile: 'Meta {n}', score: 'Pontos', best: 'Recorde', roll: 'Jogar', turnPts: 'Vez',
    giftsGo: ['Pega pega!', 'Não deixe cair nenhum.', 'Cesta pronta.'], giftStar: ['Uma estrela!', 'Brilhante.'], giftCoal: ['Eca, carvão.', 'Isso não era presente.', 'Lista dos travessos.'],
    mergeBig: ['Isso cresce rápido.', 'Olha esses números.', 'Você está indo bem.'], mergeStuck: ['Sem jogadas… você chegou a {n}.', 'Encheu. Sua melhor peça: {n}.'],
    diceOne: ['Um 1! Perdeu a vez.', 'Um. Azar.'], diceHerOne: ['Um 1… não diga nada.', 'Ugh, um um.'], diceHerHold: ['Paro em {n}.', 'Guardo {n}. Chega.'] },
  ru: { gifts: 'Лови подарки', giftsHow: 'Двигай корзину пальцем. Подарки прибавляют, уголь отнимает. 30 секунд.', merge: 'Слияние', mergeHow: 'Свайпай, чтобы соединять одинаковые числа и дойти до цели.', dice: 'Гонка костей', diceHow: 'Бросай и суммируй. Единица сжигает ход. Остановись, чтобы сохранить очки.',
    goalTile: 'Цель {n}', score: 'Очки', best: 'Рекорд', roll: 'Бросить', turnPts: 'Ход',
    giftsGo: ['Лови!', 'Ни одного не упусти.', 'Корзина готова.'], giftStar: ['Звезда!', 'Блестяще.'], giftCoal: ['Фу, уголь.', 'Это не подарок.', 'Список шалунов.'],
    mergeBig: ['Быстро растёт.', 'Смотри, какие числа.', 'У тебя отлично выходит.'], mergeStuck: ['Ходов нет… ты дошёл до {n}.', 'Поле заполнено. Лучшая плитка: {n}.'],
    diceOne: ['Единица! Ход потерян.', 'Один. Не повезло.'], diceHerOne: ['Единица… молчи.', 'Ох, единица.'], diceHerHold: ['Останавливаюсь на {n}.', 'Сохраняю {n}. Хватит.'] },
  vi: { gifts: 'Hứng quà', giftsHow: 'Kéo giỏ bằng ngón tay. Quà thì cộng, than thì trừ. 30 giây.', merge: 'Gộp số', mergeHow: 'Vuốt để gộp các số giống nhau và đạt mục tiêu.', dice: 'Đua xúc xắc', diceHow: 'Tung và cộng dồn. Ra số 1 là mất lượt. Dừng lại để giữ điểm.',
    goalTile: 'Mục tiêu {n}', score: 'Điểm', best: 'Kỷ lục', roll: 'Tung', turnPts: 'Lượt',
    giftsGo: ['Hứng nào!', 'Đừng để rơi cái nào.', 'Giỏ sẵn sàng.'], giftStar: ['Một ngôi sao!', 'Lấp lánh.'], giftCoal: ['Ôi, than.', 'Đó đâu phải quà.', 'Danh sách hư.'],
    mergeBig: ['Lớn nhanh quá.', 'Nhìn mấy con số kìa.', 'Bạn chơi tốt đó.'], mergeStuck: ['Hết nước đi… bạn đạt {n}.', 'Đầy bảng rồi. Ô lớn nhất: {n}.'],
    diceOne: ['Số 1! Mất lượt.', 'Một. Xui ghê.'], diceHerOne: ['Số 1… đừng nói gì.', 'Ugh, số một.'], diceHerHold: ['Mình dừng ở {n}.', 'Giữ {n}. Đủ rồi.'] },
  ja: { gifts: 'プレゼントキャッチ', giftsHow: '指でカゴを動かして。プレゼントは加点、石炭は減点。30秒。', merge: 'マージ', mergeHow: 'スワイプして同じ数字を合体、目標を目指そう。', dice: 'ダイスレース', diceHow: '振って足していく。1が出たらターン終了。止めると得点を確保。',
    goalTile: '目標 {n}', score: 'スコア', best: 'ベスト', roll: '振る', turnPts: 'ターン',
    giftsGo: ['キャッチして！', '1個も落とさないでね。', 'カゴ準備OK。'], giftStar: ['星だ！', 'ピカピカ。'], giftCoal: ['うわ、石炭。', 'それはプレゼントじゃないよ。', 'わる子リスト行き。'],
    mergeBig: ['どんどん育つね。', 'すごい数字。', 'いい調子だよ。'], mergeStuck: ['もう動けない…{n}まで行ったね。', '盤面がいっぱい。最大タイルは{n}。'],
    diceOne: ['1！ターン終了。', '1か。ついてないね。'], diceHerOne: ['1…何も言わないで。', 'うっ、1。'], diceHerHold: ['{n}でストップ。', '{n}を確保。十分。'] },
  de: { gifts: 'Geschenke fangen', giftsHow: 'Bewege den Korb mit dem Finger. Geschenke zählen, Kohle zieht ab. 30 Sekunden.', merge: 'Verschmelzen', mergeHow: 'Wische, um gleiche Zahlen zu verbinden und das Ziel zu erreichen.', dice: 'Würfelrennen', diceHow: 'Würfle und addiere. Eine 1 verliert den Zug. Halte, um deine Punkte zu sichern.',
    goalTile: 'Ziel {n}', score: 'Punkte', best: 'Rekord', roll: 'Würfeln', turnPts: 'Zug',
    giftsGo: ['Fang sie!', 'Lass keins fallen.', 'Korb bereit.'], giftStar: ['Ein Stern!', 'Glänzend.'], giftCoal: ['Bäh, Kohle.', 'Das war kein Geschenk.', 'Liste der Unartigen.'],
    mergeBig: ['Das wächst schnell.', 'Schau dir die Zahlen an.', 'Läuft bei dir.'], mergeStuck: ['Keine Züge mehr… du kamst auf {n}.', 'Brett voll. Dein bester Stein: {n}.'],
    diceOne: ['Eine 1! Zug verloren.', 'Eins. Pech.'], diceHerOne: ['Eine 1… sag nichts.', 'Uff, eine Eins.'], diceHerHold: ['Ich halte bei {n}.', 'Sichere {n}. Reicht.'] },
  it: { gifts: 'Prendi i regali', giftsHow: 'Muovi il cesto col dito. I regali sommano, il carbone toglie. 30 secondi.', merge: 'Fusione', mergeHow: 'Scorri per unire i numeri uguali e raggiungere l\'obiettivo.', dice: 'Corsa di dadi', diceHow: 'Lancia e somma. Un 1 perde il turno. Fermati per tenere i punti.',
    goalTile: 'Obiettivo {n}', score: 'Punti', best: 'Record', roll: 'Lancia', turnPts: 'Turno',
    giftsGo: ['Prendili!', 'Non farne cadere nessuno.', 'Cesto pronto.'], giftStar: ['Una stella!', 'Brillante.'], giftCoal: ['Bleah, carbone.', 'Quello non era un regalo.', 'Lista dei cattivi.'],
    mergeBig: ['Cresce in fretta.', 'Guarda che numeri.', 'Stai andando bene.'], mergeStuck: ['Nessuna mossa… sei arrivato a {n}.', 'Griglia piena. La tua tessera migliore: {n}.'],
    diceOne: ['Un 1! Turno perso.', 'Uno. Sfortuna.'], diceHerOne: ['Un 1… non dire niente.', 'Uff, un uno.'], diceHerHold: ['Mi fermo a {n}.', 'Tengo {n}. Basta.'] },
};
Object.assign(W, W_113[lang] || W_113.es);

// Atrapa regalos: gifts, stars and coal fall; move the basket. More points than her mark wins.
function giftCatch(box) {
  const goal = { easy: 12, normal: 20, hard: 28 }[level] || 20;
  const speed0 = { easy: 0.34, normal: 0.46, hard: 0.58 }[level] || 0.46;
  const info = el('div', 'mines__info');
  const timeS = el('span', '', `${W.time} 30`);
  const ptsS = el('span', '', `${W.points} 0 · ${fillN(W.goalN, goal)}`);
  info.append(timeS, ptsS);
  const cv = el('canvas', 'pong');
  box.append(info, cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(box.clientWidth || 340, 460);
  const h = Math.round(Math.min(w * 1.25, Math.max(300, window.innerHeight - cv.getBoundingClientRect().top - 110)));
  cv.width = w * dpr; cv.height = h * dpr;
  cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const pw = w * 0.28, by = h - 26;
  const st = { x: w / 2, items: [], points: 0, left: 30, over: false, spawn: 0.4, since: 0, coals: 0 };
  const flakes = Array.from({ length: stillMotion() ? 0 : 22 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 1.6, v: 8 + Math.random() * 16 }));
  const COLORS = ['#ff2052', '#36ff7a', '#00f0ff', '#fcee0a'];
  const follow = (e) => {
    const t = e.touches?.[0] || e;
    const rect = cv.getBoundingClientRect();
    st.x = Math.max(pw / 2, Math.min(w - pw / 2, t.clientX - rect.left));
    if (e.cancelable) e.preventDefault();
  };
  cv.addEventListener('touchstart', follow, { passive: false });
  cv.addEventListener('touchmove', follow, { passive: false });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') follow(e); });
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  const score = (d) => {
    st.points = Math.max(0, st.points + d);
    ptsS.textContent = `${W.points} ${st.points} · ${fillN(W.goalN, goal)}`;
  };
  let last = performance.now();
  let raf = 0, tick = 0;
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!st.over) {
      st.since += dt;
      if (st.since >= st.spawn) {
        st.since = 0;
        st.spawn = Math.max(0.28, 0.75 - (30 - st.left) * 0.014) * (0.7 + Math.random() * 0.6);
        const r = Math.random();
        st.items.push({ x: 16 + Math.random() * (w - 32), y: -16, v: h * speed0 * (0.8 + Math.random() * 0.5) * (1 + (30 - st.left) * 0.012), k: r < 0.13 ? 'star' : r < 0.36 ? 'coal' : 'gift', c: pick(COLORS), a: Math.random() * 6 });
      }
      for (const it of st.items) it.y += it.v * dt;
      st.items = st.items.filter((it) => {
        if (it.y + 12 >= by && it.y - 12 <= by + 14 && Math.abs(it.x - st.x) <= pw / 2 + 8) {
          buzz();
          if (it.k === 'coal') { score(-2); st.coals += 1; if (st.coals % 2 === 1) say('giftCoal', 'smug'); }
          else if (it.k === 'star') { score(3); if (Math.random() < 0.6) say('giftStar', 'surprised'); }
          else score(1);
          return false;
        }
        return it.y < h + 20;
      });
    }
    g.fillStyle = '#0b0a10';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (const f of flakes) { f.y += f.v * dt; if (f.y > h) { f.y = -4; f.x = Math.random() * w; } g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill(); }
    for (const it of st.items) {
      if (it.k === 'star') { g.fillStyle = '#fcee0a'; g.shadowColor = '#fcee0a'; g.shadowBlur = 12; star(it.x, it.y, 13); g.shadowBlur = 0; }
      else if (it.k === 'coal') { g.fillStyle = '#3a3945'; g.strokeStyle = '#8b8a99'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(it.x - 11, it.y + 4); g.lineTo(it.x - 6, it.y - 9); g.lineTo(it.x + 5, it.y - 10); g.lineTo(it.x + 12, it.y + 2); g.lineTo(it.x + 3, it.y + 11); g.closePath(); g.fill(); g.stroke(); }
      else {
        g.fillStyle = it.c; g.fillRect(it.x - 11, it.y - 10, 22, 20);
        g.fillStyle = '#0b0a10'; g.fillRect(it.x - 2, it.y - 10, 4, 20); g.fillRect(it.x - 11, it.y - 2, 22, 4);
        g.fillStyle = '#fffef4'; g.fillRect(it.x - 2, it.y - 13, 4, 4);
      }
    }
    g.shadowBlur = 14; g.shadowColor = '#fcee0a'; g.fillStyle = '#fcee0a';
    g.beginPath(); g.moveTo(st.x - pw / 2, by); g.lineTo(st.x + pw / 2, by); g.lineTo(st.x + pw / 2 - 10, by + 16); g.lineTo(st.x - pw / 2 + 10, by + 16); g.closePath(); g.fill();
    g.shadowBlur = 0;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  say('giftsGo', 'grin');
  act('zone');
  tick = setInterval(() => {
    st.left -= 1;
    timeS.textContent = `${W.time} ${st.left}`;
    if (st.left > 0) return;
    st.over = true;
    stopGame();
    if (st.points > goal) { say('youWin', 'surprised'); }
    else if (st.points < goal) say('herWin', 'smug');
    played('gifts', st.points > goal ? 'you' : st.points === goal ? 'draw' : 'her');
  }, 1000);
  stopGame = () => { cancelAnimationFrame(raf); clearInterval(tick); };
}

// Fusión (2048): swipe to join equal numbers; reach the goal tile before the board fills up.
function mergeGame(box) {
  const target = { easy: 256, normal: 512, hard: 1024 }[level] || 512;
  const N = 4;
  let board = Array.from({ length: N * N }, () => 0);
  let pts = 0, over = false, biggest = 0;
  const key = 'capri.merge.best';
  let best = 0;
  try { best = Number(localStorage.getItem(key)) || 0; } catch {}
  const info = el('div', 'mines__info');
  const ptsS = el('span', '', `${W.score} 0`);
  const goalS = el('span', '', `${fillN(W.goalTile, target)} · ${W.best} ${best}`);
  info.append(ptsS, goalS);
  const grid = el('div', 'merge');
  const cells = Array.from({ length: N * N }, () => grid.appendChild(el('div', 'merge__cell')));
  box.append(info, grid);
  const addTile = () => {
    const free = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (free.length) board[pick(free)] = Math.random() < 0.9 ? 2 : 4;
  };
  const draw = () => cells.forEach((c, i) => {
    const v = board[i];
    c.textContent = v || '';
    c.className = `merge__cell${v ? ` is-v is-${Math.min(11, Math.log2(v))}` : ''}`;
  });
  // slide one line toward its start; returns [line, gained]
  const slide = (line) => {
    const t = line.filter(Boolean);
    let gain = 0;
    for (let i = 0; i < t.length - 1; i++) if (t[i] === t[i + 1]) { t[i] *= 2; gain += t[i]; biggest = Math.max(biggest, t[i]); t.splice(i + 1, 1); }
    while (t.length < N) t.push(0);
    return [t, gain];
  };
  const idx = { left: (r, c) => r * N + c, right: (r, c) => r * N + (N - 1 - c), up: (r, c) => c * N + r, down: (r, c) => (N - 1 - c) * N + r };
  const can = () => board.some((v, i) => !v || (i % N < N - 1 && v === board[i + 1]) || (i + N < N * N && v === board[i + N]));
  function move(dir) {
    if (over) return;
    let moved = false, gained = 0;
    const before = board.slice();
    for (let r = 0; r < N; r++) {
      const line = Array.from({ length: N }, (_, c) => board[idx[dir](r, c)]);
      const [t, gain] = slide(line);
      gained += gain;
      t.forEach((v, c) => { board[idx[dir](r, c)] = v; });
    }
    moved = board.some((v, i) => v !== before[i]);
    if (!moved) return;
    buzz();
    pts += gained;
    addTile();
    draw();
    ptsS.textContent = `${W.score} ${pts}`;
    if (pts > best) { best = pts; try { localStorage.setItem(key, String(best)); } catch {} goalS.textContent = `${fillN(W.goalTile, target)} · ${W.best} ${best}`; }
    if (biggest >= target) { over = true; say('youWin', 'surprised'); return played('merge', 'you'); }
    if (gained && biggest >= 128 && Math.random() < 0.35) say('mergeBig', 'look');
    if (!can()) { over = true; say(fillN(pickOne(W.mergeStuck), biggest || Math.max(...board)), 'smug'); played('merge', 'her'); }
  }
  let sx = 0, sy = 0, down = false;
  grid.style.touchAction = 'none';
  grid.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; down = true; });
  const end = (e) => {
    if (!down) return;
    down = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', () => { down = false; });
  const onKey = (e) => { const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key]; if (d) { e.preventDefault(); move(d); } };
  window.addEventListener('keydown', onKey);
  stopGame = () => window.removeEventListener('keydown', onKey);
  addTile(); addTile(); draw();
  say(W.mergeHow, 'grin');
}

// Carrera de dados (Pig): roll and add; a 1 loses the turn's points; hold to bank. First to the target wins.
function diceRace(box) {
  const target = { easy: 40, normal: 50, hard: 60 }[level] || 50;
  const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const sc = { you: 0, her: 0 };
  let turn = 0, mine = true, over = false, busy = false;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  stopGame = () => { over = true; timers.forEach(clearTimeout); };
  const info = el('div', 'mines__info');
  const youS = el('span', '', `${W.you} 0`);
  const herS = el('span', '', `${W.her} 0`);
  info.append(youS, herS);
  const goalL = el('div', 'dice__goal', fillN(W.goalTile, target));
  const big = el('div', 'rps__show');
  const die = el('span', 'rps__hand', '🎲');
  big.append(die);
  const turnS = el('div', 'dice__turn', `${W.turnPts} 0`);
  const acts = el('div', 'cards__acts');
  const rollB = pill('die', W.roll, 'pill pill--big');
  const holdB = el('button', 'pill pill--big', W.stand);
  acts.append(rollB, holdB);
  box.append(info, goalL, big, turnS, acts);
  const refresh = () => {
    youS.textContent = `${W.you} ${sc.you}`; herS.textContent = `${W.her} ${sc.her}`;
    turnS.textContent = `${mine ? W.you : W.her} · ${W.turnPts} ${turn}`;
    rollB.disabled = !mine || busy || over; holdB.disabled = !mine || busy || over || turn === 0;
  };
  const show = (d) => { die.textContent = FACES[d - 1]; die.classList.remove('is-pop'); void die.offsetWidth; die.classList.add('is-pop'); };
  const finish = (who) => {
    over = true; refresh();
    if (who === 'you') { say('youWin', 'surprised'); played('dice', 'you'); } else { say('herWin', 'smug'); played('dice', 'her'); }
  };
  const give = (toMine) => { turn = 0; mine = toMine; busy = false; refresh(); if (!mine) later(herRoll, 900); };
  function bank() {
    const who = mine ? 'you' : 'her';
    sc[who] += turn;
    if (sc[who] >= target) { refresh(); return finish(who); }
    give(!mine);
  }
  function roll() {
    if (over || busy) return;
    busy = true; refresh(); buzz();
    let n = 0;
    const spin = () => {
      if (over) return;
      show(1 + Math.floor(Math.random() * 6));
      if (++n < 5) return later(spin, 70);
      const d = 1 + Math.floor(Math.random() * 6);
      show(d);
      if (d === 1) {
        say(mine ? pickOne(W.diceOne) : pickOne(W.diceHerOne), mine ? 'smug' : 'surprised');
        return later(() => give(!mine), 1100);
      }
      turn += d; busy = false; refresh();
      if (!mine) later(herDecide, 800);
    };
    spin();
  }
  // her: a rule of thumb that gets bolder when you're ahead and more careful when she is
  function herDecide() {
    if (over) return;
    const base = { easy: 14, normal: 20, hard: 22 }[level] || 20;
    let limit = base;
    if (sc.you >= target - 14) limit += 9;          // you're about to win: she risks more
    if (sc.her - sc.you >= 18) limit -= 6;          // she's ahead: she plays safe
    if (level === 'easy') limit += Math.round((Math.random() - 0.5) * 8);
    if (sc.her + turn >= target || turn >= limit) {
      say(fillN(pickOne(W.diceHerHold), turn), 'look');
      return later(bank, 900);
    }
    herRoll();
  }
  function herRoll() { if (!over && !mine) roll(); }
  rollB.addEventListener('click', () => { if (mine) roll(); });
  holdB.addEventListener('click', () => { if (mine && turn > 0 && !busy) bank(); });
  refresh();
  say(W.diceHow, 'grin');
}


// ---------- (1.15.0, Emma: "añade 3 minijuegos más") Hackeo, Cable neural, Apagón ----------
const W_115 = {
  es: { hack: 'Hackeo', hackHow: 'Descifra el código de 4 símbolos. ● en su sitio, ○ en otro sitio.', snake: 'Cable neural', snakeHow: 'Desliza para guiar el cable. Come chips y no te choques.', lights: 'Apagón', lightsHow: 'Toca una luz: cambia ella y sus vecinas. Apágalas todas.',
    moves: 'Movimientos', length: 'Longitud', onN: 'Encendidas', clear: 'Borrar',
    hackGo: ['Mi código está listo. Rómpelo.', 'Cuatro símbolos. Suerte.', 'Hackéame si puedes.'], hackClose: ['Mmm, vas cerca.', 'Eso ya huele a código.', 'Casi me lees el chip.'], hackLose: ['Era {n}. Mi firewall aguantó.', 'Se acabaron los intentos. Era {n}.'],
    snakeGo: ['Cable en marcha.', 'No toques las paredes.', 'Rápido, {name}.'], snakeAte: ['Chip bueno.', 'Más largo.', 'Sigue así.'], snakeCrash: ['Cortocircuito. Llegaste a {n}.', 'Ay, el muro. Longitud {n}.'],
    lightsGo: ['Apaga todo.', 'Piensa antes de tocar.', 'Un puzzle de luces. Fácil… o no.'], lightsNear: ['Casi están todas apagadas.', 'Ya casi, {name}.', 'Una más y listo.'], lightsLose: ['Sin movimientos. Quedaron {n} luces.', 'Se acabó. Todavía {n} encendidas.'] },
  en: { hack: 'Hack', hackHow: 'Crack the 4-symbol code. ● right spot, ○ wrong spot.', snake: 'Neural cable', snakeHow: 'Swipe to steer the cable. Eat chips and don’t crash.', lights: 'Blackout', lightsHow: 'Tap a light: it and its neighbors flip. Turn them all off.',
    moves: 'Moves', length: 'Length', onN: 'Lit', clear: 'Clear',
    hackGo: ['My code is ready. Break it.', 'Four symbols. Good luck.', 'Hack me if you can.'], hackClose: ['Mmm, you’re close.', 'That smells like the code.', 'You almost read my chip.'], hackLose: ['It was {n}. My firewall held.', 'Out of tries. It was {n}.'],
    snakeGo: ['Cable online.', 'Don’t touch the walls.', 'Quick, {name}.'], snakeAte: ['Nice chip.', 'Longer.', 'Keep going.'], snakeCrash: ['Short circuit. You reached {n}.', 'Ouch, the wall. Length {n}.'],
    lightsGo: ['Switch them all off.', 'Think before you tap.', 'A light puzzle. Easy… or not.'], lightsNear: ['Almost all off.', 'Nearly there, {name}.', 'One more and done.'], lightsLose: ['No moves left. {n} lights still on.', 'Over. {n} still lit.'] },
fr: { hack: 'Piratage', hackHow: 'Déchiffre le code à 4 symboles. ● bien placé, ○ mal placé.', snake: 'Câble neural', snakeHow: 'Glisse pour guider le câble. Mange les puces et ne te cogne pas.', lights: 'Coupure', lightsHow: 'Touche une lumière : elle et ses voisines changent. Éteins-les toutes.',
    moves: 'Coups', length: 'Longueur', onN: 'Allumées', clear: 'Effacer',
    hackGo: ['Mon code est prêt. Casse-le.', 'Quatre symboles. Bonne chance.', 'Pirate-moi si tu peux.'], hackClose: ['Mmm, tu es proche.', 'Ça sent le code.', 'Tu as failli lire ma puce.'], hackLose: ['C’était {n}. Mon pare-feu a tenu.', 'Plus d’essais. C’était {n}.'],
    snakeGo: ['Câble en ligne.', 'Ne touche pas les murs.', 'Vite, {name}.'], snakeAte: ['Bonne puce.', 'Plus long.', 'Continue.'], snakeCrash: ['Court-circuit. Tu as atteint {n}.', 'Aïe, le mur. Longueur {n}.'],
    lightsGo: ['Éteins tout.', 'Réfléchis avant de toucher.', 'Un puzzle de lumières. Facile… ou pas.'], lightsNear: ['Presque tout est éteint.', 'Presque, {name}.', 'Encore une et c’est bon.'], lightsLose: ['Plus de coups. {n} lumières encore allumées.', 'Fini. Encore {n} allumées.'] },
  pt: { hack: 'Invasão', hackHow: 'Decifre o código de 4 símbolos. ● no lugar certo, ○ em outro lugar.', snake: 'Cabo neural', snakeHow: 'Deslize para guiar o cabo. Coma os chips e não bata.', lights: 'Apagão', lightsHow: 'Toque em uma luz: ela e as vizinhas trocam. Apague todas.',
    moves: 'Jogadas', length: 'Comprimento', onN: 'Acesas', clear: 'Limpar',
    hackGo: ['Meu código está pronto. Quebre-o.', 'Quatro símbolos. Boa sorte.', 'Me invada se conseguir.'], hackClose: ['Hmm, você está perto.', 'Isso já tem cheiro de código.', 'Quase leu meu chip.'], hackLose: ['Era {n}. Meu firewall aguentou.', 'Acabaram as tentativas. Era {n}.'],
    snakeGo: ['Cabo no ar.', 'Não toque nas paredes.', 'Rápido, {name}.'], snakeAte: ['Chip bom.', 'Mais comprido.', 'Continue assim.'], snakeCrash: ['Curto-circuito. Você chegou a {n}.', 'Ai, a parede. Comprimento {n}.'],
    lightsGo: ['Apague tudo.', 'Pense antes de tocar.', 'Um puzzle de luzes. Fácil… ou não.'], lightsNear: ['Quase todas apagadas.', 'Já quase, {name}.', 'Mais uma e pronto.'], lightsLose: ['Sem jogadas. Ainda restam {n} luzes acesas.', 'Acabou. Ainda {n} acesas.'] },
  ru: { hack: 'Взлом', hackHow: 'Разгадай код из 4 символов. ● — на своём месте, ○ — на другом.', snake: 'Нейрокабель', snakeHow: 'Своди пальцем, чтобы вести кабель. Ешь чипсы и не врежься.', lights: 'Блэкаут', lightsHow: 'Тапни по лампе: она и соседние переключаются. Выключи их все.',
    moves: 'Ходы', length: 'Длина', onN: 'Горят', clear: 'Сброс',
    hackGo: ['Мой код готов. Взламывай.', 'Четыре символа. Удачи.', 'Взломай меня, если сможешь.'], hackClose: ['Ммм, ты близко.', 'Это уже пахнет кодом.', 'Почти прочитал мой чип.'], hackLose: ['Это был {n}. Мой файрвол устоял.', 'Попытки кончились. Это был {n}.'],
    snakeGo: ['Кабель в сети.', 'Не трогай стены.', 'Быстрее, {name}.'], snakeAte: ['Хороший чип.', 'Длиннее.', 'Так держать.'], snakeCrash: ['Короткое замыкание. Ты дошёл до {n}.', 'Ой, стена. Длина {n}.'],
    lightsGo: ['Выключи всё.', 'Думай, прежде чем нажать.', 'Головоломка с лампами. Легко… или нет.'], lightsNear: ['Почти всё выключено.', 'Почти, {name}.', 'Ещё одна — и готово.'], lightsLose: ['Ходов не осталось. Горят ещё {n}.', 'Всё. Ещё {n} горят.'] },
  vi: { hack: 'Xâm nhập', hackHow: 'Giải mã mã 4 ký hiệu. ● đúng chỗ, ○ sai chỗ.', snake: 'Cáp thần kinh', snakeHow: 'Vuốt để điều khiển dây cáp. Ăn chip và đừng va vào tường.', lights: 'Mất điện', lightsHow: 'Chạm vào một đèn: nó và các đèn bên cạnh đổi trạng thái. Tắt hết đi.',
    moves: 'Nước đi', length: 'Độ dài', onN: 'Đang sáng', clear: 'Xóa',
    hackGo: ['Mã của tôi sẵn sàng. Phá đi.', 'Bốn ký hiệu. Chúc may mắn.', 'Hack tôi thử xem.'], hackClose: ['Mmm, gần rồi đó.', 'Mùi mã rồi đó.', 'Suýt đọc được chip của tôi.'], hackLose: ['Là {n}. Tường lửa của tôi vẫn giữ.', 'Hết lượt rồi. Là {n}.'],
    snakeGo: ['Cáp đã chạy.', 'Đừng chạm vào tường.', 'Nhanh lên, {name}.'], snakeAte: ['Chip ngon.', 'Dài hơn rồi.', 'Cứ thế nhé.'], snakeCrash: ['Chập mạch. Bạn đạt {n}.', 'Ối, tường. Độ dài {n}.'],
    lightsGo: ['Tắt hết đi.', 'Nghĩ kỹ trước khi chạm.', 'Một câu đố đèn. Dễ… hoặc không.'], lightsNear: ['Gần tắt hết rồi.', 'Sắp xong rồi, {name}.', 'Thêm một cái nữa là xong.'], lightsLose: ['Hết nước đi. Còn {n} đèn sáng.', 'Hết rồi. Vẫn còn {n} đèn sáng.'] },
  ja: { hack: 'ハッキング', hackHow: '4つの記号のコードを解読。● は場所も合ってる、○ は場所が違う。', snake: 'ニューラルケーブル', snakeHow: '指でなぞってケーブルを操作。チップを食べて、ぶつからないで。', lights: '停電', lightsHow: 'ライトをタップ：そのライトと両隣が切り替わる。全部消してね。',
    moves: '手数', length: '長さ', onN: '点灯中', clear: '消去',
    hackGo: ['コードできたよ。解いてみて。', '記号は4つ。がんばって。', '解けるものなら私をハックしてみて。'], hackClose: ['んー、惜しい。', 'それ、コードっぽい匂いがする。', 'もう少しで私のチップが読めるよ。'], hackLose: ['正解は{n}。私のファイアウォールは持ちこたえたよ。', '試行回数切れ。正解は{n}。'],
    snakeGo: ['ケーブル接続。', '壁にはさわらないでね。', 'はやく、{name}。'], snakeAte: ['いいチップ。', 'どんどん長くなる。', 'その調子。'], snakeCrash: ['ショート。{n}まで行ったね。', 'あっ、壁。長さ{n}。'],
    lightsGo: ['全部消して。', 'さわる前によく考えて。', 'ライトのパズルだよ。簡単…かな？'], lightsNear: ['ほとんど消えたね。', 'もうちょっとだよ、{name}。', 'あと1つで終わり。'], lightsLose: ['手が尽きた。まだ{n}個点灯中。', '終わり。まだ{n}個ついてる。'] },
  de: { hack: 'Hack', hackHow: 'Knacke den 4-Zeichen-Code. ● richtige Stelle, ○ falsche Stelle.', snake: 'Neuralkabel', snakeHow: 'Wische, um das Kabel zu lenken. Iss Chips und crashe nicht.', lights: 'Blackout', lightsHow: 'Tippe ein Licht an: es und seine Nachbarn wechseln. Schalte alle aus.',
    moves: 'Züge', length: 'Länge', onN: 'An', clear: 'Löschen',
    hackGo: ['Mein Code ist bereit. Knack ihn.', 'Vier Zeichen. Viel Glück.', 'Hack mich, wenn du kannst.'], hackClose: ['Mmm, du bist nah dran.', 'Das riecht nach Code.', 'Du hast meinen Chip fast gelesen.'], hackLose: ['Es war {n}. Meine Firewall hat gehalten.', 'Keine Versuche mehr. Es war {n}.'],
    snakeGo: ['Kabel online.', 'Berühr die Wände nicht.', 'Schnell, {name}.'], snakeAte: ['Guter Chip.', 'Länger.', 'Weiter so.'], snakeCrash: ['Kurzschluss. Du bist bei {n}.', 'Autsch, die Wand. Länge {n}.'],
    lightsGo: ['Schalt alles aus.', 'Denk nach, bevor du tippst.', 'Ein Lichträtsel. Leicht… oder nicht.'], lightsNear: ['Fast alles aus.', 'Fast geschafft, {name}.', 'Noch einer, dann bist du fertig.'], lightsLose: ['Keine Züge mehr. {n} Lichter brennen noch.', 'Vorbei. Noch {n} an.'] },
  it: { hack: 'Hack', hackHow: 'Decifra il codice a 4 simboli. ● posto giusto, ○ posto sbagliato.', snake: 'Cavo neurale', snakeHow: 'Scorri per guidare il cavo. Mangia i chip e non schiantarti.', lights: 'Blackout', lightsHow: 'Tocca una luce: lei e le vicine cambiano. Spegnile tutte.',
    moves: 'Mosse', length: 'Lunghezza', onN: 'Accese', clear: 'Cancella',
    hackGo: ['Il mio codice è pronto. Spezzalo.', 'Quattro simboli. Buona fortuna.', 'Hackerami, se ci riesci.'], hackClose: ['Mmm, ci sei vicino.', 'Questo sa di codice.', 'Quasi leggi il mio chip.'], hackLose: ['Era {n}. Il mio firewall ha retto.', 'Tentativi finiti. Era {n}.'],
    snakeGo: ['Cavo online.', 'Non toccare i muri.', 'Veloce, {name}.'], snakeAte: ['Bel chip.', 'Più lungo.', 'Continua così.'], snakeCrash: ['Cortocircuito. Sei arrivato a {n}.', 'Ahi, il muro. Lunghezza {n}.'],
    lightsGo: ['Spegnile tutte.', 'Pensa prima di toccare.', 'Un puzzle di luci. Facile… o no.'], lightsNear: ['Quasi tutte spente.', 'Ci sei quasi, {name}.', 'Ancora una e finito.'], lightsLose: ['Nessuna mossa. Restano {n} luci accese.', 'Finito. Ancora {n} accese.'] },
};
Object.assign(W, W_115[lang] || W_115.es);
// (1.17) Cobalto, the cyberpunk RPG: its name and one line for the menu (the rest of its words are rpg-text.js)
Object.assign(W, { rpg: (RPG_TEXT[lang] || RPG_TEXT.es).name, rpgHow: (RPG_TEXT[lang] || RPG_TEXT.es).how });
// (1.18) Intrusión, the code-matrix hacking game: its name and one line for the menu (the rest is breach-text.js)
Object.assign(W, { breach: (BREACH_TEXT[lang] || BREACH_TEXT.es).name, breachHow: (BREACH_TEXT[lang] || BREACH_TEXT.es).how });

// (1.16.0, Emma: "agrupa los minijuegos, añade 3 más") the menu's sections and Rompe-muros, Vuelo neón, Sudoku mini.
// {n} and {name} are filled in as in the other games.
const W_116 = {
  es: {
    grpStrategy: 'Estrategia y mesa', grpArcade: 'Arcade y reflejos', grpMind: 'Mente y lógica', grpQuick: 'Rápidos y azar', newTag: 'NUEVO',
    breakout: 'Rompe-muros', breakoutHow: 'Mueve la pala con el dedo. Tres vidas, tres niveles.',
    flap: 'Vuelo neón', flapHow: 'Toca para subir y pasa entre las torres. Sin chocar.',
    sudoku: 'Sudoku mini', sudokuHow: 'Un 6×6 con una sola solución. Completa filas, columnas y bloques de 2×3.',
    brLives: 'Vidas', brStage: 'Nivel', points: 'Puntos',
    brGo: ['A romper.', 'Tres niveles. Que no se te caiga la bola.', 'Mueve bien esa pala, {name}.'],
    brLost: ['Se cayó la bola. Quedan {n}.', 'Ups, sin pala. Vidas: {n}.'],
    brWon: ['Muro destruido. Ganaste, {name}.', 'Tres niveles… lo admito, buena.'],
    flapTowers: 'Torres', flapGo: ['Vuela si puedes.', 'Un toque, una subida. Cuidado con la gravedad.', 'Entre las torres, {name}.'],
    flapCrash: ['Te estrellaste tras {n} torres.', 'Choque. Pasaste {n} torres.'], flapWon: ['Doce torres. Eres buena… o bueno.', 'Llegaste a la meta. Pasas.'],
    sdNotes: 'Notas', sdCheck: 'Comprobar', sdHint: 'Pista', sdErase: 'Borrar',
    sdGo: ['Tu turno, con lápiz.', 'Un puzzle nuevo. Piensa por bloques.', 'Esta sí la tienes, {name}.'],
    sdWrong: ['Hay {n} casillas mal.', 'Revisa: {n} casillas no encajan.'], sdRight: ['Todo bien hasta ahora.', 'Va bien. Sigue.'],
    sdHinted: ['Te di una casilla. No es trampa, es ayuda.', 'Pista puesta.'], sdWon: ['Resuelto. Me sorprende, {name}.', 'Sudoku completo. ¿Otra?'],
  },
  en: {
    grpStrategy: 'Strategy and tabletop', grpArcade: 'Arcade and reflexes', grpMind: 'Mind and logic', grpQuick: 'Quick and luck', newTag: 'NEW',
    breakout: 'Breakout', breakoutHow: 'Drag the paddle with your finger. Three lives, three stages.',
    flap: 'Neon flight', flapHow: 'Tap to lift off and slip between the towers. Don’t crash.',
    sudoku: 'Mini sudoku', sudokuHow: 'A 6×6 with one solution. Fill rows, columns and 2×3 blocks.',
    brLives: 'Lives', brStage: 'Stage', points: 'Points',
    brGo: ['Let’s break some walls.', 'Three stages. Keep the ball up.', 'Steer well, {name}.'],
    brLost: ['Ball lost. {n} left.', 'Missed it. Lives: {n}.'], brWon: ['Wall down. You win, {name}.', 'Three stages… fine, that was good.'],
    flapTowers: 'Towers', flapGo: ['Fly if you can.', 'One tap, one lift. Mind the gravity.', 'Between the towers, {name}.'],
    flapCrash: ['You crashed after {n} towers.', 'Crash. You passed {n} towers.'], flapWon: ['Twelve towers. Not bad.', 'You reached the goal. You pass.'],
    sdNotes: 'Notes', sdCheck: 'Check', sdHint: 'Hint', sdErase: 'Erase',
    sdGo: ['Your turn, pencil in hand.', 'New puzzle. Think in blocks.', 'You’ve got this, {name}.'],
    sdWrong: ['{n} cells are wrong.', 'Check it: {n} cells don’t fit.'], sdRight: ['All good so far.', 'Going well. Keep going.'],
    sdHinted: ['I gave you one cell. Not cheating, just help.', 'Hint placed.'], sdWon: ['Solved. Surprised, {name}.', 'Sudoku complete. Again?'],
  },
  fr: {
    grpStrategy: 'Stratégie et table', grpArcade: 'Arcade et réflexes', grpMind: 'Esprit et logique', grpQuick: 'Rapide et hasard', newTag: 'NOUVEAU',
    breakout: 'Casse-briques', breakoutHow: 'Glisse la raquette avec ton doigt. Trois vies, trois niveaux.',
    flap: 'Vol néon', flapHow: 'Touche pour remonter et passe entre les tours. Sans t’écraser.',
    sudoku: 'Sudoku mini', sudokuHow: 'Un 6×6 à solution unique. Complète lignes, colonnes et blocs 2×3.',
    brLives: 'Vies', brStage: 'Niveau', points: 'Points',
    brGo: ['On casse les briques.', 'Trois niveaux. Garde la balle en l’air.', 'Bien dirigé, {name}.'],
    brLost: ['Balle perdue. Il en reste {n}.', 'Raté. Vies : {n}.'], brWon: ['Mur détruit. Tu gagnes, {name}.', 'Trois niveaux… bon, c’était bien.'],
    flapTowers: 'Tours', flapGo: ['Vole si tu peux.', 'Un tap, une envolée. Attention à la gravité.', 'Entre les tours, {name}.'],
    flapCrash: ['Écrasé après {n} tours.', 'Crash. {n} tours passées.'], flapWon: ['Douze tours. Pas mal.', 'But atteint. Passé.'],
    sdNotes: 'Notes', sdCheck: 'Vérifier', sdHint: 'Indice', sdErase: 'Effacer',
    sdGo: ['À toi, crayon en main.', 'Nouveau puzzle. Réfléchis par blocs.', 'Tu peux le faire, {name}.'],
    sdWrong: ['{n} cases fausses.', 'Vérifie : {n} cases ne vont pas.'], sdRight: ['Tout va bien jusqu’ici.', 'Ça avance. Continue.'],
    sdHinted: ['Je t’ai donné une case. Pas de triche, de l’aide.', 'Indice placé.'], sdWon: ['Résolu. Je suis surprise, {name}.', 'Sudoku fini. Encore ?'],
  },
  pt: {
    grpStrategy: 'Estratégia e mesa', grpArcade: 'Arcade e reflexos', grpMind: 'Mente e lógica', grpQuick: 'Rápidos e sorte', newTag: 'NOVO',
    breakout: 'Quebra-muros', breakoutHow: 'Arraste a raquete com o dedo. Três vidas, três fases.',
    flap: 'Voo neon', flapHow: 'Toque para subir e passe entre as torres. Sem bater.',
    sudoku: 'Sudoku mini', sudokuHow: 'Um 6×6 com solução única. Complete linhas, colunas e blocos 2×3.',
    brLives: 'Vidas', brStage: 'Fase', points: 'Pontos',
    brGo: ['Bora quebrar.', 'Três fases. Não deixe a bola cair.', 'Boa direção, {name}.'],
    brLost: ['A bola caiu. Restam {n}.', 'Escapou. Vidas: {n}.'], brWon: ['Muro destruído. Você venceu, {name}.', 'Três fases… tá, foi bom.'],
    flapTowers: 'Torres', flapGo: ['Voe se conseguir.', 'Um toque, uma subida. Cuidado com a gravidade.', 'Entre as torres, {name}.'],
    flapCrash: ['Bati depois de {n} torres.', 'Batida. Você passou {n} torres.'], flapWon: ['Doze torres. Nada mal.', 'Chegou à meta. Passou.'],
    sdNotes: 'Notas', sdCheck: 'Verificar', sdHint: 'Dica', sdErase: 'Apagar',
    sdGo: ['Sua vez, com lápis.', 'Puzzle novo. Pense por blocos.', 'Você consegue, {name}.'],
    sdWrong: ['{n} casas estão erradas.', 'Confira: {n} casas não encaixam.'], sdRight: ['Tudo certo até aqui.', 'Indo bem. Continue.'],
    sdHinted: ['Dei uma casa. Não é trapaça, é ajuda.', 'Dica colocada.'], sdWon: ['Resolvido. Me surpreendeu, {name}.', 'Sudoku completo. De novo?'],
  },
  ru: {
    grpStrategy: 'Стратегия и настолки', grpArcade: 'Аркады и рефлексы', grpMind: 'Логика и мышление', grpQuick: 'Быстрые и удача', newTag: 'НОВОЕ',
    breakout: 'Разбей стену', breakoutHow: 'Двигай платформу пальцем. Три жизни, три уровня.',
    flap: 'Неоновый полёт', flapHow: 'Тапай, чтобы взлететь, и пролетай между башнями. Не разбейся.',
    sudoku: 'Мини-судоку', sudokuHow: 'Поле 6×6 с одним решением. Заполни строки, столбцы и блоки 2×3.',
    brLives: 'Жизни', brStage: 'Уровень', points: 'Очки',
    brGo: ['Давай ломать стену.', 'Три уровня. Не дай шару упасть.', 'Хорошо направляй, {name}.'],
    brLost: ['Шар потерян. Осталось: {n}.', 'Мимо. Жизней: {n}.'], brWon: ['Стена разрушена. Победа, {name}.', 'Три уровня… ладно, неплохо.'],
    flapTowers: 'Башни', flapGo: ['Лети, если сможешь.', 'Тап — и взлёт. Следи за гравитацией.', 'Между башнями, {name}.'],
    flapCrash: ['Удар после {n} башен.', 'Столкновение. Пройдено башен: {n}.'], flapWon: ['Двенадцать башен. Неплохо.', 'Финиш достигнут. Зачёт.'],
    sdNotes: 'Заметки', sdCheck: 'Проверить', sdHint: 'Подсказка', sdErase: 'Стереть',
    sdGo: ['Твой ход, с карандашом.', 'Новая головоломка. Думай блоками.', 'У тебя получится, {name}.'],
    sdWrong: ['Неверных клеток: {n}.', 'Проверь: {n} клеток не сходятся.'], sdRight: ['Пока всё верно.', 'Идёт хорошо. Продолжай.'],
    sdHinted: ['Я открыла одну клетку. Это не читерство, а помощь.', 'Подсказка поставлена.'], sdWon: ['Решено. Я удивлена, {name}.', 'Судоку готово. Ещё раз?'],
  },
  vi: {
    grpStrategy: 'Chiến thuật & bàn cờ', grpArcade: 'Arcade & phản xạ', grpMind: 'Trí óc & logic', grpQuick: 'Nhanh & may rủi', newTag: 'MỚI',
    breakout: 'Phá tường', breakoutHow: 'Kéo thanh đỡ bằng ngón tay. Ba mạng, ba màn.',
    flap: 'Bay neon', flapHow: 'Chạm để bay lên và lách qua các tháp. Đừng va vào.',
    sudoku: 'Sudoku mini', sudokuHow: 'Lưới 6×6 có một lời giải. Điền hàng, cột và khối 2×3.',
    brLives: 'Mạng', brStage: 'Màn', points: 'Điểm',
    brGo: ['Phá tường nào.', 'Ba màn. Giữ bóng bay lên.', 'Điều khiển khéo nhé, {name}.'],
    brLost: ['Mất bóng. Còn {n}.', 'Hụt rồi. Mạng: {n}.'], brWon: ['Tường đã vỡ. Bạn thắng, {name}.', 'Ba màn… được, giỏi đó.'],
    flapTowers: 'Tháp', flapGo: ['Bay nếu được nhé.', 'Một chạm, một lần bay. Coi chừng trọng lực.', 'Qua giữa các tháp, {name}.'],
    flapCrash: ['Va sau {n} tháp.', 'Đâm rồi. Đã qua {n} tháp.'], flapWon: ['Mười hai tháp. Khá đấy.', 'Đến đích rồi. Qua.'],
    sdNotes: 'Ghi chú', sdCheck: 'Kiểm tra', sdHint: 'Gợi ý', sdErase: 'Xóa',
    sdGo: ['Đến lượt bạn, cầm bút chì nhé.', 'Đề mới. Nghĩ theo từng khối.', 'Bạn làm được mà, {name}.'],
    sdWrong: ['{n} ô sai.', 'Xem lại: {n} ô không khớp.'], sdRight: ['Đến giờ vẫn đúng.', 'Tốt đấy. Tiếp tục.'],
    sdHinted: ['Tôi đã mở một ô. Không gian lận đâu, chỉ là giúp thôi.', 'Đã đặt gợi ý.'], sdWon: ['Xong rồi. Tôi bất ngờ đấy, {name}.', 'Sudoku hoàn thành. Chơi lại không?'],
  },
  ja: {
    grpStrategy: '戦略・ボードゲーム', grpArcade: 'アーケード・反射', grpMind: '頭脳・ロジック', grpQuick: 'スピード・運', newTag: 'NEW',
    breakout: 'ブロック崩し', breakoutHow: '指でパドルを動かそう。ライフ3つ、3ステージ。',
    flap: 'ネオンフライト', flapHow: 'タップで浮上して、塔のすき間を抜けよう。ぶつからないで。',
    sudoku: 'ミニ数独', sudokuHow: '答えが一つだけの6×6。行・列・2×3のブロックを埋めよう。',
    brLives: 'ライフ', brStage: 'ステージ', points: 'スコア',
    brGo: ['さあ、壁を壊そう。', '3ステージ。ボールを落とさないでね。', '上手に動かしてね、{name}。'],
    brLost: ['ボールを落とした。残り{n}。', 'ミス。ライフ: {n}。'], brWon: ['壁を壊したね。クリア、{name}！', '3ステージ…認めるよ、やるじゃない。'],
    flapTowers: '塔', flapGo: ['飛べるものなら飛んでみて。', 'タップで1回ぶん浮上。重力に注意。', '塔の間を抜けて、{name}。'],
    flapCrash: ['{n}本の塔の後で墜落。', 'ぶつかった。{n}本の塔を通過。'], flapWon: ['12本の塔、突破。やるね。', 'ゴール！ 合格。'],
    sdNotes: 'メモ', sdCheck: 'チェック', sdHint: 'ヒント', sdErase: '消す',
    sdGo: ['鉛筆を持って、どうぞ。', '新しいパズル。ブロックごとに考えて。', 'あなたならできるよ、{name}。'],
    sdWrong: ['間違いは{n}マス。', '確認して：{n}マスが合わない。'], sdRight: ['ここまでは完璧。', '順調だね。その調子。'],
    sdHinted: ['1マス教えたよ。ズルじゃなくて、手助けだから。', 'ヒントを置いたよ。'], sdWon: ['解けた。ちょっと驚いた、{name}。', '数独完成。もう一回やる？'],
  },
  de: {
    grpStrategy: 'Strategie & Brett', grpArcade: 'Arcade & Reflexe', grpMind: 'Denken & Logik', grpQuick: 'Schnell & Glück', newTag: 'NEU',
    breakout: 'Mauer-Brecher', breakoutHow: 'Zieh das Paddel mit dem Finger. Drei Leben, drei Level.',
    flap: 'Neon-Flug', flapHow: 'Tippen zum Steigen und zwischen den Türmen durch. Nicht crashen.',
    sudoku: 'Mini-Sudoku', sudokuHow: 'Ein 6×6 mit genau einer Lösung. Fülle Reihen, Spalten und 2×3-Blöcke.',
    brLives: 'Leben', brStage: 'Level', points: 'Punkte',
    brGo: ['Los, Mauern kaputt machen.', 'Drei Level. Halt den Ball oben.', 'Gut lenken, {name}.'],
    brLost: ['Ball verloren. {n} übrig.', 'Daneben. Leben: {n}.'], brWon: ['Mauer weg. Du gewinnst, {name}.', 'Drei Level… okay, das war gut.'],
    flapTowers: 'Türme', flapGo: ['Flieg, wenn du kannst.', 'Ein Tipp, ein Aufstieg. Vorsicht vor der Schwerkraft.', 'Zwischen den Türmen, {name}.'],
    flapCrash: ['Nach {n} Türmen abgestürzt.', 'Crash. {n} Türme geschafft.'], flapWon: ['Zwölf Türme. Nicht schlecht.', 'Ziel erreicht. Bestanden.'],
    sdNotes: 'Notizen', sdCheck: 'Prüfen', sdHint: 'Tipp', sdErase: 'Löschen',
    sdGo: ['Du bist dran, Bleistift bereit.', 'Neues Rätsel. Denk in Blöcken.', 'Das schaffst du, {name}.'],
    sdWrong: ['{n} Felder sind falsch.', 'Schau nach: {n} Felder passen nicht.'], sdRight: ['Bisher alles richtig.', 'Läuft gut. Weiter so.'],
    sdHinted: ['Ich hab dir ein Feld gegeben. Kein Schummeln, nur Hilfe.', 'Tipp gesetzt.'], sdWon: ['Gelöst. Überrascht, {name}.', 'Sudoku fertig. Nochmal?'],
  },
  it: {
    grpStrategy: 'Strategia e tavolo', grpArcade: 'Arcade e riflessi', grpMind: 'Mente e logica', grpQuick: 'Veloci e fortuna', newTag: 'NUOVO',
    breakout: 'Rompi-muri', breakoutHow: 'Trascina la pala con il dito. Tre vite, tre livelli.',
    flap: 'Volo neon', flapHow: 'Tocca per salire e passa tra le torri. Senza schiantarti.',
    sudoku: 'Sudoku mini', sudokuHow: 'Un 6×6 con una sola soluzione. Completa righe, colonne e blocchi 2×3.',
    brLives: 'Vite', brStage: 'Livello', points: 'Punti',
    brGo: ['Forza, rompiamo i muri.', 'Tre livelli. Tieni la palla su.', 'Guida bene, {name}.'],
    brLost: ['Palla persa. Ne restano {n}.', 'Mancata. Vite: {n}.'], brWon: ['Muro distrutto. Hai vinto, {name}.', 'Tre livelli… ok, bella.'],
    flapTowers: 'Torri', flapGo: ['Vola se ci riesci.', 'Un tocco, una spinta. Attenta alla gravità.', 'Tra le torri, {name}.'],
    flapCrash: ['Schianto dopo {n} torri.', 'Impatto. Torri passate: {n}.'], flapWon: ['Dodici torri. Niente male.', 'Traguardo raggiunto. Promosso.'],
    sdNotes: 'Note', sdCheck: 'Controlla', sdHint: 'Indizio', sdErase: 'Cancella',
    sdGo: ['Tocca a te, con la matita.', 'Nuovo puzzle. Ragiona per blocchi.', 'Ce la fai, {name}.'],
    sdWrong: ['{n} caselle sbagliate.', 'Controlla: {n} caselle non tornano.'], sdRight: ['Finora è tutto giusto.', 'Va bene. Continua.'],
    sdHinted: ['Ti ho dato una casella. Non è barare, è aiuto.', 'Indizio messo.'], sdWon: ['Risolto. Mi hai sorpresa, {name}.', 'Sudoku completato. Ancora?'],
  },
};
Object.assign(W, W_116[lang] || W_116.es);

// (1.15.0) Hackeo, Cable neural and Apagón. Plain functions, same conventions as the games in games.js:
// level, W, el, say, act, played, buzz, stopGame, fillN, pickOne, pick, stillMotion, window.

// Hackeo (Mastermind): her secret code of 4 neon symbols. Each guess gets ● (right symbol, right place)
// and ○ (right symbol, wrong place). Find her code before the tries run out.
function hackGame(box) {
  const SYM = ['◆', '▲', '●', '■', '✚', '★'];
  const COL = ['#ff2052', '#36ff7a', '#00f0ff', '#fcee0a', '#ff9a2e', '#b8ff3a'];
  const cfg = { easy: { tries: 10, dup: false }, normal: { tries: 8, dup: true }, hard: { tries: 6, dup: true } }[level] || { tries: 8, dup: true };
  const secret = [];
  while (secret.length < 4) {
    const s = Math.floor(Math.random() * SYM.length);
    if (cfg.dup || !secret.includes(s)) secret.push(s);
  }
  const codeText = secret.map((v) => SYM[v]).join('');
  // exact matches first, then misplaced ones counted against what is left of her code
  const score = (guess) => {
    let exact = 0, misplaced = 0;
    const left = {};
    for (let i = 0; i < 4; i++) {
      if (guess[i] === secret[i]) exact++;
      else left[secret[i]] = (left[secret[i]] || 0) + 1;
    }
    for (let i = 0; i < 4; i++) {
      if (guess[i] !== secret[i] && left[guess[i]] > 0) { misplaced++; left[guess[i]]--; }
    }
    return { exact, misplaced };
  };

  let cur = [null, null, null, null];
  let sel = 0, tries = 0, over = false;
  const info = el('div', 'mines__info');
  const triesS = el('span', '', `${W.tries} 0/${cfg.tries}`);
  info.append(triesS, el('span', '', '● / ○'));

  const wrap = el('div', 'hack');
  const hist = el('div', 'hack__hist');

  const slots = [0, 1, 2, 3].map((i) => {
    const b = el('button', 'hack__slot');
    b.addEventListener('click', () => {
      if (over) return;
      buzz();
      if (cur[i] != null) cur[i] = null;
      sel = i;
      paint();
    });
    return b;
  });
  const slotsEl = el('div', 'hack__slots');
  slotsEl.append(...slots);

  const keys = SYM.map((s, v) => {
    const b = el('button', 'hack__key', s);
    b.style.color = COL[v];
    b.style.textShadow = `0 0 8px ${COL[v]}`;
    b.addEventListener('click', () => {
      if (over) return;
      buzz();
      const free = cur.indexOf(null);
      const i = cur[sel] == null ? sel : free;
      if (i < 0) return;
      cur[i] = v;
      sel = cur.indexOf(null) >= 0 ? cur.indexOf(null) : i;
      paint();
    });
    return b;
  });
  const pal = el('div', 'hack__pal');
  pal.append(...keys);

  const clearB = el('button', 'pill pill--big', W.clear);
  const sendB = el('button', 'pill pill--big', W.send);
  clearB.addEventListener('click', () => {
    if (over) return;
    buzz();
    cur = [null, null, null, null];
    sel = 0;
    paint();
  });
  sendB.addEventListener('click', () => submit());
  const acts = el('div', 'cards__acts');
  acts.append(clearB, sendB);

  wrap.append(hist, slotsEl, pal, acts);
  box.append(info, wrap);

  const addRow = (guess, fb) => {
    const row = el('div', 'hack__row');
    guess.forEach((v) => {
      const c = el('span', 'hack__cell', SYM[v]);
      c.style.color = COL[v];
      row.append(c);
    });
    const f = el('span', 'hack__fb');
    for (let i = 0; i < fb.exact; i++) f.append(el('span', 'is-exact', '●'));
    for (let i = 0; i < fb.misplaced; i++) f.append(el('span', 'is-near', '○'));
    if (!fb.exact && !fb.misplaced) f.append(el('span', 'is-none', '—'));
    row.append(f);
    hist.append(row);
    hist.scrollTop = hist.scrollHeight;
  };

  const paint = () => {
    slots.forEach((b, i) => {
      const v = cur[i];
      b.textContent = v == null ? '·' : SYM[v];
      b.style.color = v == null ? '' : COL[v];
      b.style.textShadow = v == null ? '' : `0 0 10px ${COL[v]}`;
      b.classList.toggle('is-sel', i === sel && !over);
      b.disabled = over;
    });
    keys.forEach((b) => { b.disabled = over; });
    sendB.disabled = over;
    clearB.disabled = over;
  };

  const submit = () => {
    if (over) return;
    if (cur.some((v) => v == null)) { buzz(); return; }
    const guess = cur.slice();
    const fb = score(guess);
    tries += 1;
    addRow(guess, fb);
    triesS.textContent = `${W.tries} ${tries}/${cfg.tries}`;
    buzz();
    cur = [null, null, null, null];
    sel = 0;
    if (fb.exact === 4) {
      over = true; paint();
      say('youWin', 'surprised');
      return played('hack', 'you', tries);
    }
    if (tries >= cfg.tries) {
      over = true;
      cur = secret.slice(); // the code shows in the slots too
      paint();
      say(fillN(pickOne(W.hackLose), codeText), 'smug');
      return played('hack', 'her', tries);
    }
    paint();
    if (fb.exact >= 2 && Math.random() < 0.5) say('hackClose', 'look');
  };

  paint();
  say(W.hackHow, 'grin');
}

// Cable neural (snake, 14x14, no wrap): swipe, arrows or WASD steer. Eat chips to grow; reach the goal
// length before you hit a wall or yourself.
function snakeGame(box) {
  const N = 14;
  const cfg = { easy: { ms: 190, goal: 10 }, normal: { ms: 150, goal: 15 }, hard: { ms: 115, goal: 20 } }[level] || { ms: 150, goal: 15 };
  const info = el('div', 'mines__info');
  const lenS = el('span', '', `${W.length} 3`);
  const goalS = el('span', '', fillN(W.goalTile, cfg.goal));
  info.append(lenS, goalS);
  const cv = el('canvas', 'pong');
  box.append(info, cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(box.clientWidth || 340, 420);
  cv.width = w * dpr; cv.height = w * dpr;
  cv.style.width = `${w}px`; cv.style.height = `${w}px`;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const C = w / N;

  let body = [{ x: 3, y: 7 }, { x: 2, y: 7 }, { x: 1, y: 7 }]; // head first
  let dir = { x: 1, y: 0 };
  let next = null; // at most one pending turn
  let chips = 0, over = false, chip = null, tm = 0;

  const placeChip = () => {
    const free = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!body.some((p) => p.x === x && p.y === y)) free.push({ x, y });
    chip = pick(free) || null;
  };
  const refresh = () => { lenS.textContent = `${W.length} ${body.length}`; };
  const interval = () => Math.max(70, cfg.ms - 2 * chips);

  const turn = (d) => {
    if (over || next) return;
    if (d.x === dir.x && d.y === dir.y) return;
    if (d.x === -dir.x && d.y === -dir.y) return; // no reversing into yourself
    next = d;
  };

  // keys
  const KEY = {
    arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
    arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  };
  const onKey = (e) => {
    const d = KEY[String(e.key).toLowerCase()];
    if (!d) return;
    e.preventDefault();
    turn(d);
  };
  window.addEventListener('keydown', onKey);

  // swipe on the canvas (touch: passive:false so the page doesn't scroll; mouse: pointer events)
  const T = 18;
  let sx = null, sy = null, ex = 0, ey = 0;
  const swipeEnd = () => {
    if (sx == null) return;
    const dx = ex - sx, dy = ey - sy;
    sx = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < T) return;
    turn(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) });
  };
  cv.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    sx = ex = t.clientX; sy = ey = t.clientY;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  cv.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (t) { ex = t.clientX; ey = t.clientY; }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  cv.addEventListener('touchend', (e) => {
    swipeEnd();
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    sx = ex = e.clientX; sy = ey = e.clientY;
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && sx != null) { ex = e.clientX; ey = e.clientY; }
  });
  cv.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') swipeEnd(); });
  cv.addEventListener('pointercancel', () => { sx = null; });

  const draw = () => {
    g.fillStyle = '#0b0a10';
    g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(0, 240, 255, 0.07)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < N; i++) {
      g.moveTo(i * C, 0); g.lineTo(i * C, w);
      g.moveTo(0, i * C); g.lineTo(w, i * C);
    }
    g.stroke();
    if (chip) {
      const cx = (chip.x + 0.5) * C, cy = (chip.y + 0.5) * C, r = C * 0.38;
      g.fillStyle = '#fcee0a';
      g.shadowColor = '#fcee0a'; g.shadowBlur = 12;
      g.beginPath();
      g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy);
      g.closePath(); g.fill();
      g.shadowBlur = 0;
    }
    for (let i = body.length - 1; i >= 0; i--) {
      const p = body[i];
      const head = i === 0;
      g.fillStyle = head ? '#36ff7a' : '#00f0ff';
      g.shadowColor = g.fillStyle;
      g.shadowBlur = head ? 14 : 8;
      g.fillRect(p.x * C + 1.5, p.y * C + 1.5, C - 3, C - 3);
    }
    g.shadowBlur = 0;
  };

  const finish = (who) => {
    over = true;
    stopGame();
    draw();
    if (who === 'you') { say('youWin', 'surprised'); played('snake', 'you'); }
    else { say(fillN(pickOne(W.snakeCrash), body.length), 'smug'); played('snake', 'her'); }
  };

  const step = () => {
    if (over) return;
    if (next) { dir = next; next = null; }
    const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };
    const eat = !!chip && head.x === chip.x && head.y === chip.y;
    // the tail moves away this step unless we eat, so its cell is free to enter
    const segs = eat ? body : body.slice(0, -1);
    const crash = head.x < 0 || head.y < 0 || head.x >= N || head.y >= N || segs.some((p) => p.x === head.x && p.y === head.y);
    if (crash) return finish('her');
    body.unshift(head);
    if (eat) {
      chips += 1;
      buzz();
      if (Math.random() < 0.35) say('snakeAte', 'look');
      placeChip();
    } else {
      body.pop();
    }
    refresh();
    draw();
    if (body.length >= cfg.goal) return finish('you');
    tm = setTimeout(step, interval());
  };

  stopGame = () => {
    over = true;
    clearTimeout(tm);
    window.removeEventListener('keydown', onKey);
  };

  placeChip();
  refresh();
  draw();
  say('snakeGo', 'grin');
  act('zone');
  tm = setTimeout(step, 700);
}

// Apagón (Lights Out, 5x5): a tap flips that light and its neighbours. The board is made by pressing k
// random cells on an all-off board, so it can always be solved. Turn them all off within the moves.
function lightsGame(box) {
  const k = { easy: 4, normal: 6, hard: 8 }[level] || 6;
  const lim = k + ({ easy: 14, normal: 8, hard: 4 }[level] || 8);
  const nb = (i) => {
    const r = Math.floor(i / 5), c = i % 5;
    const out = [i];
    if (r > 0) out.push(i - 5);
    if (r < 4) out.push(i + 5);
    if (c > 0) out.push(i - 1);
    if (c < 4) out.push(i + 1);
    return out;
  };
  let on;
  do {
    on = new Array(25).fill(false);
    const free = Array.from({ length: 25 }, (_, i) => i);
    for (let n = 0; n < k; n++) {
      const j = Math.floor(Math.random() * free.length);
      nb(free.splice(j, 1)[0]).forEach((c) => { on[c] = !on[c]; });
    }
  } while (!on.some(Boolean));

  let moves = 0, over = false;
  const count = () => on.filter(Boolean).length;
  const info = el('div', 'mines__info');
  const movesS = el('span', '', `${W.moves} 0/${lim}`);
  const onS = el('span', '', `${W.onN} ${count()}`);
  info.append(movesS, onS);
  const grid = el('div', 'lights');
  const cells = [];
  for (let i = 0; i < 25; i++) {
    const b = el('button', 'lights__cell');
    b.addEventListener('click', () => tap(i));
    cells.push(b);
  }
  grid.append(...cells);

  const paint = () => {
    cells.forEach((b, i) => { b.classList.toggle('is-on', !!on[i]); b.disabled = over; });
    onS.textContent = `${W.onN} ${count()}`;
    movesS.textContent = `${W.moves} ${moves}/${lim}`;
  };

  const tap = (i) => {
    if (over) return;
    buzz();
    nb(i).forEach((c) => { on[c] = !on[c]; });
    moves += 1;
    const n = count();
    if (n === 0) {
      over = true; paint();
      say('youWin', 'surprised');
      return played('lights', 'you', moves);
    }
    if (moves >= lim) {
      over = true; paint();
      say(fillN(pickOne(W.lightsLose), n), 'smug');
      return played('lights', 'her', moves);
    }
    paint();
    if (n <= 3 && Math.random() < 0.5) say('lightsNear', 'look');
  };

  box.append(info, grid);
  paint();
  say('lightsGo', 'grin');
}

// 1.16.0 — Ahorcado: one compact, offline word game with a clue and a saved score.
function hangman(box) {
  const t = HANGMAN_TEXT[lang] || HANGMAN_TEXT.es;
  const words = HANGMAN_WORDS[lang] || HANGMAN_WORDS.es;
  // por longitud según la dificultad: Fácil ≤6, Normal 7–9, Difícil ≥10 (si no hay, todas)
  const fits = words.filter(([w]) => (level === 'easy' ? w.length <= 6 : level === 'hard' ? w.length >= 10 : w.length >= 7 && w.length <= 9));
  const [word, clue] = pick(fits.length ? fits : words);
  const answer = word.toLocaleLowerCase(lang);
  const guessed = new Set();
  let lives = 6;
  let over = false;
  let score = Number(localStorage.getItem('capri.hangman.score') || 0);
  const title = el('h2', 'game__headline', t.name);
  const hint = el('p', 'game__how', clue);
  const state = el('p', 'hangman__state', `${t.lives}: ${lives} · ${t.score}: ${score}`);
  const wordEl = el('div', 'hangman__word');
  const used = el('p', 'hangman__used', `${t.used}: —`);
  const keys = el('div', 'hangman__keys');
  const controls = el('div', 'bar');
  const hintBtn = pill('sparkle', t.hint);
  const again = pill('again', W.again);
  controls.append(hintBtn, again);
  box.append(title, hint, state, wordEl, used, keys, controls);
  const draw = () => {
    wordEl.textContent = [...answer].map((c) => guessed.has(c) ? c.toUpperCase() : '＿').join(' ');
    state.textContent = `${t.lives}: ${lives} · ${t.score}: ${score}`;
    used.textContent = `${t.used}: ${[...guessed].join(', ') || '—'}`;
    keys.querySelectorAll('button').forEach((b) => { b.disabled = over || guessed.has(b.dataset.letter); });
  };
  const finish = (won) => {
    if (over) return;
    over = true;
    if (won) {
      score += Math.max(10, lives * 5);
      localStorage.setItem('capri.hangman.score', String(score));
      say('youWin', 'grin');
      played('hangman', 'you');
      hint.textContent = `${t.win} ${answer.toUpperCase()}.`;
    } else {
      say('herWin', 'smug');
      played('hangman', 'her');
      hint.textContent = `${t.lose} ${answer.toUpperCase()}.`;
    }
    draw();
  };
  const guess = (letter) => {
    if (over || guessed.has(letter)) return;
    guessed.add(letter);
    if (!answer.includes(letter)) lives--;
    if ([...answer].every((c) => guessed.has(c))) finish(true);
    else if (lives <= 0) finish(false);
    else draw();
  };
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const b = el('button', 'pill', letter.toUpperCase());
    b.dataset.letter = letter;
    b.addEventListener('click', () => { buzz(); guess(letter); });
    keys.append(b);
  }
  hintBtn.addEventListener('click', () => {
    if (over) return;
    const hidden = [...answer].find((c) => !guessed.has(c));
    if (hidden) guess(hidden);
    hint.textContent = `${t.hint}: ${clue}`;
  });
  again.addEventListener('click', () => open(GAMES.find((g) => g.id === 'hangman')));
  draw();
}

// 1.16.0 — small, deterministic Tetris canvas (keyboard and touch), no external assets.
function tetris(box) {
  const t = tetrisText;
  const canvas = el('canvas', 'tetris__canvas');
  canvas.width = 200; canvas.height = 400;
  const ctx = canvas.getContext('2d');
  const status = el('p', 'tetris__status');
  const controls = el('div', 'tetris__controls');
  const again = pill('again', W.again);
  const buttons = [[t.left, 'left'], [t.rotate, 'rotate'], [t.drop, 'drop'], [t.right, 'right']];
  buttons.forEach(([label, action]) => { const b = el('button', 'pill', label); b.addEventListener('click', () => act(action)); controls.append(b); });
  box.append(canvas, status, controls, again);
  const WID = 10, HEI = 20, board = Array.from({ length: HEI }, () => Array(WID).fill(0));
  const SHAPES = [[[1, 1, 1, 1]], [[1, 1], [1, 1]], [[0, 1, 0], [1, 1, 1]], [[1, 0, 0], [1, 1, 1]], [[0, 0, 1], [1, 1, 1]], [[1, 1, 0], [0, 1, 1]], [[0, 1, 1], [1, 1, 0]]];
  let piece, x, y, score = 0, level = 1, lines = 0, over = false, timer = 0;
  const colors = ['#00f0ff', '#f6ec00', '#b56cff', '#ff2052', '#ff8a32', '#36ff7a', '#33aaff'];
  const rotate = (p) => p[0].map((_, i) => p.map((row) => row[i]).reverse());
  const collide = (p, px, py) => p.some((row, yy) => row.some((v, xx) => v && (board[py + yy]?.[px + xx] || px + xx < 0 || px + xx >= WID || py + yy >= HEI)));
  const spawn = () => { piece = SHAPES[Math.floor(Math.random() * SHAPES.length)].map((r) => r.slice()); x = Math.floor((WID - piece[0].length) / 2); y = 0; if (collide(piece, x, y)) end(); };
  const draw = () => {
    ctx.fillStyle = '#090a0f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const cell = canvas.width / WID;
    ctx.strokeStyle = 'rgba(0,240,255,.12)';
    for (let i = 0; i <= WID; i++) { ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, canvas.height); ctx.stroke(); }
    for (let i = 0; i <= HEI; i++) { ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(canvas.width, i * cell); ctx.stroke(); }
    board.forEach((row, yy) => row.forEach((v, xx) => { if (v) { ctx.fillStyle = colors[v - 1]; ctx.fillRect(xx * cell + 1, yy * cell + 1, cell - 2, cell - 2); } }));
    if (piece) piece.forEach((row, yy) => row.forEach((v, xx) => { if (v) { ctx.fillStyle = colors[(piece.length + piece[0].length) % colors.length]; ctx.fillRect((x + xx) * cell + 1, (y + yy) * cell + 1, cell - 2, cell - 2); } }));
    status.textContent = `${t.level}: ${level} · ${t.score}: ${score}${over ? ` · ${t.over}` : ''}`;
  };
  const clearLines = () => { let n = 0; for (let yy = HEI - 1; yy >= 0; yy--) if (board[yy].every(Boolean)) { board.splice(yy, 1); board.unshift(Array(WID).fill(0)); n++; yy++; } if (n) { lines += n; score += [0, 100, 300, 500, 800][n] * level; level = Math.min(10, 1 + Math.floor(lines / 10)); } };
  const lock = () => { piece.forEach((row, yy) => row.forEach((v, xx) => { if (v) board[y + yy][x + xx] = ((piece.length + piece[0].length) % colors.length) + 1; })); clearLines(); spawn(); };
  const step = () => { if (over) return; if (!collide(piece, x, y + 1)) y++; else lock(); draw(); timer = setTimeout(step, Math.max(90, 650 - level * 55)); };
  function act(action) {
    if (over) return;
    if (action === 'left' && !collide(piece, x - 1, y)) x--;
    if (action === 'right' && !collide(piece, x + 1, y)) x++;
    if (action === 'drop') while (!collide(piece, x, y + 1)) y++;
    if (action === 'rotate') { const r = rotate(piece); if (!collide(r, x, y)) piece = r; }
    draw();
  }
  function end() { over = true; clearTimeout(timer); score = Math.max(score, Number(localStorage.getItem('capri.tetris.score') || 0)); localStorage.setItem('capri.tetris.score', String(score)); say('herWin', 'smug'); played('tetris', 'her'); draw(); }
  const key = (e) => { const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'drop', ArrowUp: 'rotate', ' ': 'drop' }; if (map[e.key]) { e.preventDefault(); act(map[e.key]); } };
  window.addEventListener('keydown', key); stopGame = () => { clearTimeout(timer); window.removeEventListener('keydown', key); };
  again.addEventListener('click', () => open(GAMES.find((g) => g.id === 'tetris')));
  spawn(); draw(); step();
}

// 1.16.0 — modest canvas pinball: no images, no physics engine, safe for older phones.
function pinball(box) {
  const t = pinballText;
  const canvas = el('canvas', 'pinball__canvas'); canvas.width = 320; canvas.height = 480;
  const ctx = canvas.getContext('2d');
  const status = el('p', 'pinball__status');
  const controls = el('div', 'pinball__controls');
  const left = el('button', 'pill', t.left), right = el('button', 'pill', t.right);
  controls.append(left, right); box.append(canvas, status, controls);
  let ball = { x: 160, y: 100, vx: 2.1, vy: 1.2 }, score = 0, over = false, raf = 0, leftOn = false, rightOn = false;
  const flippers = () => ({ l: { x: 78, y: 430, a: leftOn ? -.46 : -.18 }, r: { x: 242, y: 430, a: rightOn ? Math.PI + .46 : Math.PI + .18 } });
  const set = (which, on) => { if (which === 'l') leftOn = on; else rightOn = on; };
  [['l', left], ['r', right]].forEach(([which, button]) => { button.addEventListener('pointerdown', () => set(which, true)); button.addEventListener('pointerup', () => set(which, false)); button.addEventListener('pointerleave', () => set(which, false)); });
  const key = (e) => { if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') { e.preventDefault(); set('l', true); } if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') { e.preventDefault(); set('r', true); } };
  const keyup = (e) => { if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') set('l', false); if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') set('r', false); };
  window.addEventListener('keydown', key); window.addEventListener('keyup', keyup);
  const draw = () => {
    ctx.fillStyle = '#080a11'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#00f0ff'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, 304, 464);
    ctx.fillStyle = '#ff2052'; [[80, 115], [240, 170], [145, 210]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); });
    const f = flippers(); ctx.strokeStyle = '#f6ec00'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.l.x, f.l.y); ctx.lineTo(f.l.x + Math.cos(f.l.a) * 62, f.l.y + Math.sin(f.l.a) * 62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f.r.x, f.r.y); ctx.lineTo(f.r.x + Math.cos(f.r.a) * 62, f.r.y + Math.sin(f.r.a) * 62); ctx.stroke();
    ctx.fillStyle = '#36ff7a'; ctx.beginPath(); ctx.arc(ball.x, ball.y, 8, 0, Math.PI * 2); ctx.fill();
    status.textContent = `${t.score}: ${score}${over ? ` · ${t.over}` : ''}`;
  };
  const tick = () => {
    if (over) return;
    ball.x += ball.vx; ball.y += ball.vy; ball.vy += .045;
    if (ball.x < 20 || ball.x > 300) { ball.vx *= -1; ball.x = Math.max(20, Math.min(300, ball.x)); }
    if (ball.y < 20) { ball.vy = Math.abs(ball.vy); score += 5; }
    [[80, 115], [240, 170], [145, 210]].forEach(([cx, cy]) => { if (Math.hypot(ball.x - cx, ball.y - cy) < 22) { ball.vy = -Math.abs(ball.vy) - .3; ball.vx += (ball.x - cx) * .03; score += 10; } });
    if (ball.y > 414 && ((leftOn && ball.x < 155) || (rightOn && ball.x > 165))) { ball.vy = -Math.abs(ball.vy) - 1.5; score += 15; }
    if (ball.y > 475) { over = true; score = Math.max(score, Number(localStorage.getItem('capri.pinball.score') || 0)); localStorage.setItem('capri.pinball.score', String(score)); say('herWin', 'smug'); played('pinball', 'her'); }
    draw();
    if (!over && !stillMotion()) raf = requestAnimationFrame(tick);
  };
  stopGame = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); window.removeEventListener('keyup', keyup); };
  draw(); if (!stillMotion()) raf = requestAnimationFrame(tick);
}

// (1.16.0) Rompe-muros: a paddle you drag (or the arrows), three lives, three stages of bricks. A brick
// marked 2 takes two hits. The walls, the paddle and the bricks are hitRect() from games-core.js.
const BREAK_STAGES = [
  ['11111111', '11111111', '11111111', '11111111'],
  ['22222222', '12121212', '12121212', '01111110'],
  ['20202020', '12222221', '21111112', '11111111', '22222222'],
];
function breakoutGame(box) {
  const FW = 320, FH = 440, BR = 6, PW = 64, PH = 10, PY = FH - 34, TOP = 56, BW = 34, BH = 14, GAP = 4;
  const speedOf = { easy: 0.85, normal: 1, hard: 1.2 }[level] || 1;
  const cv = el('canvas', 'pong');
  const status = el('p', 'pinball__status');
  box.append(status, cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(box.clientWidth || 340, 340);
  cv.width = FW * dpr; cv.height = FH * dpr;
  cv.style.width = `${w}px`; cv.style.height = `${(w * FH) / FW}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  let stage = 0, lives = 3, score = 0, over = false, launched = false, raf = 0, last = performance.now();
  let px = (FW - PW) / 2, keyL = false, keyR = false;
  let ball = { x: 0, y: 0, vx: 0, vy: 0 };
  let bricks = [];
  const serve = () => { ball = { x: px + PW / 2, y: PY - BR - 1, vx: 0, vy: 0 }; };
  const loadStage = (n) => {
    bricks = [];
    BREAK_STAGES[n].forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== '0') bricks.push({ x: 8 + c * (BW + GAP), y: TOP + r * (BH + GAP), w: BW, h: BH, hp: Number(ch) });
    }));
    launched = false;
    serve();
  };
  const launch = () => {
    if (launched || over) return;
    launched = true;
    const s = (3.1 + stage * 0.35) * speedOf;
    ball.vx = (Math.random() < 0.5 ? -1 : 1) * s * 0.55;
    ball.vy = -Math.sqrt(s * s - ball.vx * ball.vx);
  };
  const toPad = (clientX) => {
    const rect = cv.getBoundingClientRect();
    px = Math.max(0, Math.min(FW - PW, (clientX - rect.left) * (FW / rect.width) - PW / 2));
  };
  const onMove = (e) => { toPad(e.clientX); if (!launched) serve(); };
  const onDown = (e) => { toPad(e.clientX); launch(); };
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerdown', onDown);
  const keyOf = (e) => e.key.toLowerCase();
  const down = (e) => {
    const k = keyOf(e);
    if (k === 'arrowleft' || k === 'a') { keyL = true; e.preventDefault(); }
    else if (k === 'arrowright' || k === 'd') { keyR = true; e.preventDefault(); }
    else if (k === ' ') { e.preventDefault(); launch(); }
  };
  const up = (e) => {
    const k = keyOf(e);
    if (k === 'arrowleft' || k === 'a') keyL = false;
    else if (k === 'arrowright' || k === 'd') keyR = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  const finish = (won) => {
    if (over) return;
    over = true;
    const best = Number(localStorage.getItem('capri.breakout.score') || 0);
    if (score > best) localStorage.setItem('capri.breakout.score', String(score));
    say(won ? 'brWon' : 'herWin', won ? 'grin' : 'smug');
    played('breakout', won ? 'you' : 'her');
  };
  const step = (dt) => {
    if (keyL) px = Math.max(0, px - 7 * dt);
    if (keyR) px = Math.min(FW - PW, px + 7 * dt);
    if (!launched) { serve(); return; }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.x < BR) { ball.x = BR; ball.vx = Math.abs(ball.vx); }
    if (ball.x > FW - BR) { ball.x = FW - BR; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < BR) { ball.y = BR; ball.vy = Math.abs(ball.vy); }
    // the paddle sets the angle: the further from its middle, the flatter the bounce
    if (ball.vy > 0 && hitRect(ball, { x: px, y: PY, w: PW, h: PH }, BR)) {
      const s = Math.hypot(ball.vx, ball.vy);
      const off = Math.max(-1, Math.min(1, (ball.x - (px + PW / 2)) / (PW / 2)));
      ball.vx = off * s * 0.75;
      ball.vy = -Math.sqrt(Math.max(0.2, s * s - ball.vx * ball.vx));
    }
    for (const b of bricks) {
      if (hitRect(ball, b, BR)) {
        b.hp -= 1;
        score += 5 * (stage + 1) * (b.hp <= 0 ? 2 : 1);
        break; // one brick per frame
      }
    }
    bricks = bricks.filter((b) => b.hp > 0);
    if (ball.y - BR > FH) {
      lives -= 1;
      if (lives <= 0) return finish(false);
      say(fillN(pickOne(W.brLost), lives), 'surprised');
      launched = false;
      serve();
    }
    if (!bricks.length) {
      if (stage + 1 >= BREAK_STAGES.length) return finish(true);
      stage += 1;
      loadStage(stage);
      say('brGo', 'grin');
    }
  };
  const draw = () => {
    g.fillStyle = '#080a11'; g.fillRect(0, 0, FW, FH);
    g.strokeStyle = '#00f0ff'; g.lineWidth = 2; g.strokeRect(4, 4, FW - 8, FH - 8);
    for (const b of bricks) {
      g.fillStyle = b.hp > 1 ? '#ff2052' : '#00f0ff';
      g.fillRect(b.x, b.y, b.w, b.h);
      if (b.hp > 1) { g.fillStyle = '#fcee0a'; g.fillRect(b.x, b.y + b.h / 2 - 1, b.w, 2); }
    }
    g.fillStyle = '#fcee0a'; g.fillRect(px, PY, PW, PH);
    g.fillStyle = '#36ff7a'; g.beginPath(); g.arc(ball.x, ball.y, BR, 0, Math.PI * 2); g.fill();
    status.textContent = `${W.brLives}: ${lives} · ${W.brStage}: ${stage + 1}/${BREAK_STAGES.length} · ${W.points}: ${score}${over ? ` · ${pinballText.over}` : ''}`;
  };
  const frame = (now) => {
    const dt = Math.min(2.5, (now - last) / 16.667);
    last = now;
    if (!over) step(dt);
    draw();
    if (!over) raf = requestAnimationFrame(frame);
  };
  stopGame = () => {
    over = true;
    cancelAnimationFrame(raf);
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerdown', onDown);
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
  loadStage(0);
  say('brGo', 'grin');
  act('zone');
  draw();
  raf = requestAnimationFrame(frame);
}

// (1.16.0) Vuelo neón: tap (or space) to lift her face between the neon towers. Each tower passed is a
// point; the goal wins, a crash loses. Physics is gravity and a lift, nothing else.
function flapGame(box) {
  const FW = 320, FH = 480, BR = 11, BX = 84, GRAV = 0.34, LIFT = -5.9, TW = 46, SPACING = 150;
  const cfg = { easy: { gap: 160, goal: 8, speed: 1.9 }, normal: { gap: 138, goal: 12, speed: 2.2 }, hard: { gap: 122, goal: 16, speed: 2.5 } }[level] || { gap: 138, goal: 12, speed: 2.2 };
  const cv = el('canvas', 'pong');
  const status = el('p', 'pinball__status');
  box.append(status, cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(box.clientWidth || 340, 340);
  cv.width = FW * dpr; cv.height = FH * dpr;
  cv.style.width = `${w}px`; cv.style.height = `${(w * FH) / FW}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const faceImg = new Image();
  faceImg.src = `${FACES}capri-face.png`;

  let bird = { x: BX, y: FH / 2, vy: 0 }, towers = [], passed = 0, over = false, started = false, raf = 0, last = performance.now();
  const flap = () => {
    if (over) return;
    if (!started) { started = true; act('zone'); }
    bird.vy = LIFT;
    buzz();
  };
  const onDown = (e) => { e.preventDefault(); flap(); };
  cv.addEventListener('pointerdown', onDown);
  const down = (e) => {
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); flap(); }
  };
  window.addEventListener('keydown', down);

  const finish = (won) => {
    if (over) return;
    over = true;
    const best = Number(localStorage.getItem('capri.flap.score') || 0);
    if (passed > best) localStorage.setItem('capri.flap.score', String(passed));
    if (won) say('flapWon', 'grin');
    else say(fillN(pickOne(W.flapCrash), passed), 'smug');
    played('flap', won ? 'you' : 'her');
  };
  const step = (dt) => {
    if (!started) { bird.y = FH / 2 + Math.sin(performance.now() / 300) * 8; return; }
    bird.vy += GRAV * dt;
    bird.y += bird.vy * dt;
    if (bird.y - BR < 0) { bird.y = BR; bird.vy = 0; } // the ceiling stops her, it doesn't kill her
    if (bird.y + BR > FH) return finish(false);
    for (const t of towers) t.x -= cfg.speed * dt;
    towers = towers.filter((t) => t.x + t.w > -10);
    let lastT = towers[towers.length - 1];
    while (!lastT || lastT.x < FW - SPACING) {
      const x = lastT ? lastT.x + SPACING : FW + 20;
      const gapY = lastT ? nextGap(lastT.gapY, cfg.gap, FH) : Math.round((FH - cfg.gap) / 2);
      lastT = { x, w: TW, gapY, gapH: cfg.gap, counted: false };
      towers.push(lastT);
    }
    for (const t of towers) {
      if (towerHit(bird, t, BR)) return finish(false);
      if (!t.counted && t.x + t.w < BX - BR) {
        t.counted = true;
        passed += 1;
        if (passed % 4 === 0) say('flapGo', 'look');
      }
    }
    if (passed >= cfg.goal) return finish(true);
  };
  const draw = () => {
    g.fillStyle = '#080a11'; g.fillRect(0, 0, FW, FH);
    g.strokeStyle = '#00f0ff'; g.lineWidth = 2; g.strokeRect(4, 4, FW - 8, FH - 8);
    for (const t of towers) {
      g.fillStyle = 'rgba(0, 240, 255, 0.16)';
      g.fillRect(t.x, 0, t.w, t.gapY);
      g.fillRect(t.x, t.gapY + t.gapH, t.w, FH - t.gapY - t.gapH);
      g.strokeStyle = '#00f0ff';
      g.strokeRect(t.x + 1, 1, t.w - 2, t.gapY - 1);
      g.strokeRect(t.x + 1, t.gapY + t.gapH, t.w - 2, FH - t.gapY - t.gapH - 1);
      g.fillStyle = '#ff2052';
      g.fillRect(t.x - 3, t.gapY - 8, t.w + 6, 8);
      g.fillRect(t.x - 3, t.gapY + t.gapH, t.w + 6, 8);
    }
    if (faceImg.complete && faceImg.naturalWidth) g.drawImage(faceImg, bird.x - BR - 4, bird.y - BR - 4, (BR + 4) * 2, (BR + 4) * 2);
    else { g.fillStyle = '#36ff7a'; g.beginPath(); g.arc(bird.x, bird.y, BR, 0, Math.PI * 2); g.fill(); }
    status.textContent = `${W.flapTowers}: ${passed}/${cfg.goal}${over ? ` · ${pinballText.over}` : ''}`;
  };
  const frame = (now) => {
    const dt = Math.min(2.5, (now - last) / 16.667);
    last = now;
    if (!over) step(dt);
    draw();
    if (!over) raf = requestAnimationFrame(frame);
  };
  stopGame = () => {
    over = true;
    cancelAnimationFrame(raf);
    cv.removeEventListener('pointerdown', onDown);
    window.removeEventListener('keydown', down);
  };
  say('flapGo', 'grin');
  draw();
  raf = requestAnimationFrame(frame);
}

// (1.16.0) Sudoku mini: a 6x6 with one solution (games-core.js makes it, by level). Tap a cell, then a
// digit. Notas puts small candidates in a cell; Comprobar marks the wrong ones; Pista fills one cell.
function sudokuGame(box) {
  const holes = { easy: 12, normal: 16, hard: 20 }[level] || 16;
  const { puzzle, solution } = sudokuMake(holes);
  const grid = puzzle.slice();
  const notes = new Array(36).fill(0); // bit v set = the digit v is a candidate
  const wrong = new Set();
  let sel = -1, noteMode = false, over = false, hints = 0; // (1.18) hints taken: what a sudoku challenge counts
  let solvedTotal = Number(localStorage.getItem('capri.sudoku.solved') || 0);
  const info = el('div', 'mines__info');
  const pointsS = el('span', '', `${W.points} ${solvedTotal}`);
  info.append(pointsS);
  const board = el('div', 'sudoku');
  const cells = [];
  for (let i = 0; i < 36; i++) {
    const b = el('button', 'sudoku__cell');
    b.addEventListener('click', () => { buzz(); sel = i; paint(); });
    cells.push(b);
  }
  board.append(...cells);
  const pad = el('div', 'sudoku__pad');
  for (let v = 1; v <= 6; v++) {
    const b = el('button', 'pill sudoku__key', String(v));
    b.addEventListener('click', () => put(v));
    pad.append(b);
  }
  const bar = el('div', 'bar');
  const eraseBtn = el('button', 'pill', W.sdErase);
  const noteBtn = pill('edit', W.sdNotes);
  const checkBtn = el('button', 'pill', W.sdCheck);
  const hintBtn = pill('sparkle', W.sdHint);
  eraseBtn.addEventListener('click', () => put(0));
  noteBtn.addEventListener('click', () => { noteMode = !noteMode; noteBtn.classList.toggle('is-on', noteMode); });
  checkBtn.addEventListener('click', () => check());
  hintBtn.addEventListener('click', () => hint());
  bar.append(eraseBtn, noteBtn, checkBtn, hintBtn);
  box.append(info, board, pad, bar);

  const noteText = (mask) => [1, 2, 3, 4, 5, 6].filter((v) => mask & (1 << v)).join('');
  const paint = () => {
    cells.forEach((b, i) => {
      const v = grid[i];
      const r = Math.floor(i / 6), c = i % 6;
      b.textContent = v ? String(v) : noteText(notes[i]);
      b.className = ['sudoku__cell',
        puzzle[i] ? 'is-given' : '',
        i === sel ? 'is-sel' : '',
        wrong.has(i) ? 'is-wrong' : '',
        !v && notes[i] ? 'is-note' : '',
        r === 1 || r === 3 ? 'is-rb' : '',
        c === 2 ? 'is-cr' : '',
      ].filter(Boolean).join(' ');
      b.disabled = over;
    });
    pointsS.textContent = `${W.points} ${solvedTotal}`;
    noteBtn.classList.toggle('is-on', noteMode);
  };
  const solvedNow = () => grid.every((v, i) => v === solution[i]);
  const finish = () => {
    over = true;
    solvedTotal += 1;
    localStorage.setItem('capri.sudoku.solved', String(solvedTotal));
    say('sdWon', 'grin');
    played('sudoku', 'you', hints);
    paint();
  };
  function put(v) {
    if (over || sel < 0 || puzzle[sel]) return;
    buzz();
    if (noteMode && v) {
      if (!grid[sel]) notes[sel] ^= 1 << v;
    } else {
      grid[sel] = v;
      notes[sel] = 0;
      wrong.delete(sel);
    }
    if (solvedNow()) finish();
    else paint();
  }
  function check() {
    if (over) return;
    wrong.clear();
    grid.forEach((v, i) => { if (v && v !== solution[i]) wrong.add(i); });
    say(wrong.size ? fillN(pickOne(W.sdWrong), wrong.size) : 'sdRight', 'look');
    paint();
  }
  function hint() {
    if (over) return;
    let i = sel >= 0 && grid[sel] !== solution[sel] ? sel : grid.findIndex((v, j) => v !== solution[j]);
    if (i < 0) return;
    hints += 1;
    grid[i] = solution[i];
    notes[i] = 0;
    wrong.delete(i);
    sel = i;
    say('sdHinted', 'look');
    paint();
    if (solvedNow()) finish();
    paint();
  }
  const onKey = (e) => {
    if (/^[1-6]$/.test(e.key)) { e.preventDefault(); put(Number(e.key)); return; }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); put(0); return; }
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (d && sel >= 0) {
      e.preventDefault();
      const r = Math.max(0, Math.min(5, Math.floor(sel / 6) + d[0])), c = Math.max(0, Math.min(5, (sel % 6) + d[1]));
      sel = r * 6 + c;
      paint();
    }
  };
  window.addEventListener('keydown', onKey);
  stopGame = () => window.removeEventListener('keydown', onKey);
  say('sdGo', 'grin');
  paint();
}

// (1.11.0) opened from the app's Juegos tab: straight into that game
const asked = GAMES.find((g) => g.id === info.game);
const play = takePlay(); // (1.18) the Amigos screen sent you here to play a friend's challenge, or to make one
const playGame = play && CHALLENGE_GAMES.includes(play.game) ? GAMES.find((g) => g.id === play.game) : null;
if (playGame) open(playGame, play); else if (asked) open(asked); else menu();
