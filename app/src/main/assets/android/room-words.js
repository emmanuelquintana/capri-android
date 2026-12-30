// Su cuarto (1.18): the words in the 9 languages and what she understands for it (room-core.js has the rules). Names are kept as one
// «es|en|fr|pt|ru|vi|ja|de|it» row each so a missing language is easy to see; tools/tests/room-words.test.mjs checks every row.

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const row = (s) => Object.fromEntries(s.split('|').map((v, i) => [LANGS[i], v]));
const L = (lang) => (LANGS.includes(lang) ? lang : 'en');

export const NAMES = Object.fromEntries(Object.entries({
  bed: 'Cama|Bed|Lit|Cama|Кровать|Giường|ベッド|Bett|Letto',
  desk: 'Escritorio|Desk|Bureau|Escrivaninha|Письменный стол|Bàn làm việc|机|Schreibtisch|Scrivania',
  chair: 'Silla gamer|Gaming chair|Chaise gamer|Cadeira gamer|Геймерское кресло|Ghế game|ゲーミングチェア|Gaming-Stuhl|Sedia gaming',
  bookcase: 'Librero|Bookcase|Bibliothèque|Estante de livros|Книжный шкаф|Tủ sách|本棚|Bücherregal|Libreria',
  beanbag: 'Puf|Beanbag|Pouf|Pufe|Кресло-мешок|Ghế lười|ビーズクッション|Sitzsack|Pouf morbido',
  wardrobe: 'Ropero|Wardrobe|Armoire|Guarda-roupa|Шкаф|Tủ quần áo|クローゼット|Kleiderschrank|Armadio',
  'wall-shelf': 'Repisa|Wall shelf|Étagère murale|Prateleira|Настенная полка|Kệ treo tường|壁の棚|Wandregal|Mensola',
  clock: 'Reloj de pared|Wall clock|Horloge murale|Relógio de parede|Настенные часы|Đồng hồ treo tường|壁掛け時計|Wanduhr|Orologio da parete',
  curtains: 'Cortinas|Curtains|Rideaux|Cortinas|Шторы|Rèm cửa|カーテン|Vorhänge|Tende',
  lights: 'Luces colgantes|String lights|Guirlande lumineuse|Luzinhas|Гирлянда|Dây đèn|イルミネーション|Lichterkette|Luci a filo',
  sign: 'Letrero de neón|Neon sign|Enseigne néon|Letreiro de neon|Неоновая вывеска|Biển neon|ネオンサイン|Neonschild|Insegna al neon',
  hangplant: 'Planta colgante|Hanging plant|Plante suspendue|Planta pendente|Подвесное растение|Cây treo|ハンギングプランツ|Hängepflanze|Pianta pendente',
  mirror: 'Espejo|Mirror|Miroir|Espelho|Зеркало|Gương|鏡|Spiegel|Specchio',
  banner: 'Estandarte|Banner|Bannière|Estandarte|Баннер|Cờ treo|タペストリー|Banner|Stendardo',
  'poster-neon': 'Póster neón|Neon poster|Affiche néon|Pôster neon|Неоновый постер|Áp phích neon|ネオンポスター|Neon-Poster|Poster al neon',
  'poster-city': 'Póster de la ciudad|City poster|Affiche de la ville|Pôster da cidade|Постер города|Áp phích thành phố|街のポスター|Stadt-Poster|Poster della città',
  'poster-moon': 'Póster de la luna|Moon poster|Affiche de la lune|Pôster da lua|Постер луны|Áp phích mặt trăng|月のポスター|Mond-Poster|Poster della luna',
  'poster-heart': 'Póster corazón|Heart poster|Affiche cœur|Pôster coração|Постер-сердце|Áp phích trái tim|ハートのポスター|Herz-Poster|Poster cuore',
  'rug-grid': 'Alfombra de rejilla|Grid rug|Tapis grille|Tapete grade|Ковёр-сетка|Thảm lưới|グリッドのラグ|Gitter-Teppich|Tappeto a griglia',
  'rug-pink': 'Alfombra rosa|Pink rug|Tapis rose|Tapete rosa|Розовый ковёр|Thảm hồng|ピンクのラグ|Rosa Teppich|Tappeto rosa',
  'rug-star': 'Alfombra de estrellas|Star rug|Tapis étoilé|Tapete de estrelas|Ковёр со звёздами|Thảm ngôi sao|星のラグ|Sternen-Teppich|Tappeto stellato',
  'rug-gold': 'Alfombra dorada|Golden rug|Tapis doré|Tapete dourado|Золотой ковёр|Thảm vàng|金のラグ|Goldener Teppich|Tappeto dorato',
  plant: 'Planta|Plant|Plante|Planta|Растение|Cây cảnh|観葉植物|Pflanze|Pianta',
  cactus: 'Cactus neón|Neon cactus|Cactus néon|Cacto neon|Неоновый кактус|Xương rồng neon|ネオンサボテン|Neon-Kaktus|Cactus al neon',
  robot: 'Robot amigo|Robot buddy|Robot copain|Robô amigo|Робот-друг|Robot bạn|ロボットの友だち|Roboter-Freund|Robot amico',
  'plush-heart': 'Peluche con corazón|Heart plush|Peluche avec un cœur|Pelúcia com coração|Плюш с сердцем|Gấu bông ôm trái tim|ハートのぬいぐるみ|Plüsch mit Herz|Peluche con cuore',
  'plush-gamer': 'Peluche gamer|Gamer plush|Peluche gamer|Pelúcia gamer|Плюш-геймер|Gấu bông game thủ|ゲーマーぬいぐるみ|Gamer-Plüsch|Peluche gamer',
  'plush-sleepy': 'Peluche dormida|Sleepy plush|Peluche endormie|Pelúcia dormindo|Спящий плюш|Gấu bông đang ngủ|ねむねむぬいぐるみ|Schlafender Plüsch|Peluche addormentata',
  'plush-witch': 'Peluche brujita|Little witch plush|Peluche petite sorcière|Pelúcia bruxinha|Плюш-ведьмочка|Gấu bông phù thủy nhỏ|魔女っ子ぬいぐるみ|Hexen-Plüsch|Peluche streghetta',
  'plush-guitar': 'Peluche guitarrista|Guitarist plush|Peluche guitariste|Pelúcia guitarrista|Плюш-гитарист|Gấu bông guitar|ギタリストぬいぐるみ|Gitarristen-Plüsch|Peluche chitarrista',
  'plush-dragon': 'Peluche dragón|Dragon plush|Peluche dragon|Pelúcia dragão|Плюш-дракон|Gấu bông rồng|ドラゴンぬいぐるみ|Drachen-Plüsch|Peluche drago',
  plush: 'Mini peluche de Capri|Mini Capri plush|Mini peluche de Capri|Mini pelúcia da Capri|Мини-плюш Capri|Gấu bông Capri mini|ミニCapriぬいぐるみ|Mini-Capri-Plüsch|Mini peluche di Capri',
  books: 'Libros|Books|Livres|Livros|Книги|Sách|本|Bücher|Libri',
  figures: 'Figuritas|Figurines|Figurines|Bonequinhos|Фигурки|Mô hình|フィギュア|Figuren|Statuine',
  trophies: 'Trofeos|Trophies|Trophées|Troféus|Кубки|Cúp|トロフィー|Pokale|Trofei',
  vinyl: 'Vinilos|Vinyl records|Vinyles|Vinis|Виниловые пластинки|Đĩa than|レコード|Schallplatten|Vinili',
  'lamp-cyan': 'Lámpara cian|Cyan lamp|Lampe cyan|Luminária ciano|Бирюзовая лампа|Đèn xanh lơ|シアンのランプ|Cyan-Lampe|Lampada ciano',
  'lamp-pink': 'Lámpara rosa|Pink lamp|Lampe rose|Luminária rosa|Розовая лампа|Đèn hồng|ピンクのランプ|Rosa Lampe|Lampada rosa',
  'lamp-lava': 'Lámpara de lava|Lava lamp|Lampe à lave|Lâmpada de lava|Лава-лампа|Đèn dung nham|ラバランプ|Lavalampe|Lampada di lava',
  'lamp-aurora': 'Lámpara aurora|Aurora lamp|Lampe aurore|Luminária aurora|Лампа «Аврора»|Đèn cực quang|オーロラのランプ|Aurora-Lampe|Lampada aurora',
  'view-city': 'Ciudad|City|Ville|Cidade|Город|Thành phố|街|Stadt|Città',
  'view-ocean': 'Océano|Ocean|Océan|Oceano|Океан|Đại dương|海|Ozean|Oceano',
  'view-mountain': 'Montañas|Mountains|Montagnes|Montanhas|Горы|Núi|山|Berge|Montagne',
  'view-space': 'Espacio|Space|Espace|Espaço|Космос|Vũ trụ|宇宙|Weltraum|Spazio',
}).map(([k, v]) => [k, row(v)]));

export const SLOT_NAMES = Object.fromEntries(Object.entries({
  furniture: 'Muebles|Furniture|Meubles|Móveis|Мебель|Nội thất|家具|Möbel|Mobili',
  floor: 'Alfombras|Rugs|Tapis|Tapetes|Ковры|Thảm|ラグ|Teppiche|Tappeti',
  wall: 'Pared|Wall|Mur|Parede|Стена|Tường|壁|Wand|Parete',
  objects: 'Objetos|Objects|Objets|Objetos|Предметы|Đồ vật|小物|Dinge|Oggetti',
  lights: 'Luz|Light|Lumière|Luz|Свет|Đèn|あかり|Licht|Luce',
  view: 'Ventana|Window|Fenêtre|Janela|Окно|Cửa sổ|窓|Fenster|Finestra',
  custom: 'De la comunidad|From the community|De la communauté|Da comunidade|От сообщества|Từ cộng đồng|コミュニティ作|Von der Community|Dalla community',
}).map(([k, v]) => [k, row(v)]));

export const RANK_NAMES = Object.fromEntries(Object.entries({
  new: 'Recién conocidas|Just met|Tout juste rencontrées|Acabamos de nos conhecer|Только познакомились|Mới quen|はじめまして|Frisch kennengelernt|Appena conosciute',
  friends: 'Amigas|Friends|Amies|Amigas|Подруги|Bạn bè|友だち|Freundinnen|Amiche',
  close: 'Cómplices|Partners in crime|Complices|Cúmplices|Сообщницы|Đồng bọn|相棒|Komplizinnen|Complici',
  inseparable: 'Inseparables|Inseparable|Inséparables|Inseparáveis|Неразлучные|Không thể tách rời|ずっと一緒|Unzertrennlich|Inseparabili',
  family: 'Familia de red|Net family|Famille du réseau|Família da rede|Семья сети|Gia đình mạng|ネットの家族|Netz-Familie|Famiglia della rete',
}).map(([k, v]) => [k, row(v)]));

/** What she is doing now (room-core doingAt().what) in her room. */
export const DOING = Object.fromEntries(Object.entries({
  sleep: 'Está durmiendo hecha bolita. Shh.|She is asleep, curled up. Shh.|Elle dort en boule. Chut.|Está dormindo toda encolhida. Shh.|Спит, свернувшись клубком. Тсс.|Cô ấy đang ngủ co tròn. Suỵt.|丸くなって眠ってるよ。しーっ。|Sie schläft zusammengerollt. Pst.|Dorme rannicchiata. Shh.',
  wake: 'Se acaba de despertar y te saluda.|She just woke up and waves at you.|Elle vient de se réveiller et te salue.|Acabou de acordar e te cumprimenta.|Только проснулась и машет тебе.|Cô ấy vừa thức dậy và vẫy chào bạn.|起きたばかりで手を振ってるよ。|Sie ist gerade aufgewacht und winkt dir zu.|Si è appena svegliata e ti saluta.',
  lean: 'Está apoyada en la pared, pensando.|She is leaning on the wall, thinking.|Elle est adossée au mur, en train de réfléchir.|Está encostada na parede, pensando.|Стоит у стены и думает.|Cô ấy đang dựa tường suy nghĩ.|壁にもたれて考えごと中。|Sie lehnt an der Wand und denkt nach.|È appoggiata al muro, pensierosa.',
  rest: 'Descansando un rato, aburrida.|Resting for a bit, bored.|Elle se repose un peu, elle s’ennuie.|Descansando um pouco, entediada.|Немного отдыхает, скучает.|Cô ấy đang nghỉ một lát, hơi chán.|ちょっと休憩、ひま〜。|Sie ruht sich kurz aus, ihr ist langweilig.|Si riposa un po’, annoiata.',
  watch: 'Viendo algo en la pantalla.|Watching something on the screen.|Elle regarde quelque chose sur l’écran.|Assistindo algo na tela.|Смотрит что-то на экране.|Cô ấy đang xem gì đó trên màn hình.|画面で何か見てるよ。|Sie schaut etwas auf dem Bildschirm.|Guarda qualcosa sullo schermo.',
  chill: 'Moviendo los pies tranquila antes de dormir.|Kicking her feet, relaxed before bed.|Elle balance les pieds, tranquille avant de dormir.|Balançando os pés, tranquila antes de dormir.|Болтает ногами перед сном.|Cô ấy đung đưa chân thư giãn trước khi ngủ.|寝る前に足をぱたぱた。|Sie wippt entspannt mit den Füßen vor dem Schlafen.|Dondola i piedi, tranquilla prima di dormire.',
}).map(([k, v]) => [k, row(v)]));

const LINES = {
  unlock: 'Mi cuarto tiene algo nuevo: {x}. Pasa a verlo.|There is something new in my room: {x}. Come see it.|Il y a du nouveau dans ma chambre : {x}. Viens voir.|Meu quarto tem uma novidade: {x}. Vem ver.|В моей комнате что-то новое: {x}. Заходи посмотреть.|Phòng mình có đồ mới: {x}. Vào xem nhé.|私の部屋に新しいものが届いたよ：{x}。見に来てね。|In meinem Zimmer gibt es etwas Neues: {x}. Schau vorbei.|C’è una novità nella mia stanza: {x}. Vieni a vedere.',
  open: 'Pasa, este es mi cuarto. {d}|Come in, this is my room. {d}|Entre, voici ma chambre. {d}|Entra, este é o meu quarto. {d}|Заходи, это моя комната. {d}|Vào đi, đây là phòng của mình. {d}|どうぞ、ここが私の部屋。{d}|Komm rein, das ist mein Zimmer. {d}|Entra, questa è la mia stanza. {d}',
  next: 'Llevamos {n} días juntas: somos «{r}». Lo que sigue en mi cuarto es «{x}», en {d} días.|We have been together {n} days: we are “{r}”. Next in my room is “{x}”, in {d} days.|On est ensemble depuis {n} jours : « {r} ». La suite dans ma chambre : « {x} », dans {d} jours.|Estamos juntas há {n} dias: somos «{r}». O próximo no meu quarto é «{x}», em {d} dias.|Мы вместе {n} дн.: «{r}». Следующее в моей комнате — «{x}», через {d} дн.|Chúng mình bên nhau {n} ngày: «{r}». Món tiếp theo trong phòng là «{x}», sau {d} ngày.|一緒に{n}日目：「{r}」だね。次に部屋に届くのは「{x}」、あと{d}日。|Wir sind seit {n} Tagen zusammen: „{r}“. Als Nächstes kommt in mein Zimmer „{x}“, in {d} Tagen.|Siamo insieme da {n} giorni: «{r}». La prossima cosa nella mia stanza è «{x}», tra {d} giorni.',
  all: 'Llevamos {n} días juntas: somos «{r}». Ya tengo todo en mi cuarto.|We have been together {n} days: we are “{r}”. My room has everything now.|On est ensemble depuis {n} jours : « {r} ». Ma chambre a tout maintenant.|Estamos juntas há {n} dias: somos «{r}». Meu quarto já tem tudo.|Мы вместе {n} дн.: «{r}». В моей комнате уже всё есть.|Chúng mình bên nhau {n} ngày: «{r}». Phòng mình đã có đủ rồi.|一緒に{n}日目：「{r}」。部屋にはもう全部そろってるよ。|Wir sind seit {n} Tagen zusammen: „{r}“. Mein Zimmer hat jetzt alles.|Siamo insieme da {n} giorni: «{r}». La mia stanza ha già tutto.',
  rain: 'Va a llover por allá. Me abrigué y tú llévate paraguas.|It looks like rain where you are. I bundled up, and you take an umbrella.|Il va pleuvoir chez toi. Je me suis couverte, et toi prends un parapluie.|Vai chover por aí. Me agasalhei e você leva guarda-chuva.|У тебя будет дождь. Я оделась потеплее, а ты возьми зонт.|Chỗ bạn sắp mưa. Mình mặc ấm rồi, bạn nhớ mang ô nhé.|そっちは雨みたい。私は上着を着たよ、あなたは傘を持ってね。|Bei dir regnet es bald. Ich habe mich warm angezogen, nimm du einen Schirm mit.|Da te sta per piovere. Mi sono coperta, tu prendi l’ombrello.',
  rainDrawn: 'Está lloviendo por allá, ya me puse lo del agua. Llévate paraguas.|It is raining where you are, I put on my rain gear. Take an umbrella.|Il pleut chez toi, j’ai mis mon équipement de pluie. Prends un parapluie.|Tá chovendo aí, já me preparei. Leva guarda-chuva.|У тебя дождь, я надела дождевик. Возьми зонт.|Chỗ bạn đang mưa, mình mặc đồ đi mưa rồi. Mang ô nhé.|そっちは雨、雨の装備をしたよ。傘を持ってね。|Bei dir regnet es, ich habe Regenzeug angezogen. Nimm einen Schirm mit.|Da te piove, ho messo l’occorrente. Prendi l’ombrello.',
  cold: 'Hace frío por allá, me puse algo de abrigo. Abrígate tú también.|It is cold where you are, I put on a coat. Bundle up too.|Il fait froid chez toi, j’ai mis un manteau. Couvre-toi aussi.|Tá frio aí, coloquei um casaco. Se agasalha também.|У тебя холодно, я надела тёплое. Ты тоже оденься потеплее.|Chỗ bạn lạnh, mình mặc áo ấm rồi. Bạn cũng mặc ấm nhé.|そっちは寒いから、上着を着たよ。あなたもあたたかくしてね。|Bei dir ist es kalt, ich habe mir etwas Warmes angezogen. Zieh dich auch warm an.|Da te fa freddo, mi sono messa il cappotto. Copriti anche tu.',
  hot: 'Hace mucho calor por allá, me puse lentes de sol. Toma agua.|It is very hot where you are, I put on sunglasses. Drink water.|Il fait très chaud chez toi, j’ai mis des lunettes de soleil. Bois de l’eau.|Tá muito quente aí, coloquei óculos de sol. Bebe água.|У тебя очень жарко, я надела очки. Пей воду.|Chỗ bạn rất nóng, mình đeo kính râm rồi. Uống nước nhé.|そっちはすごく暑いから、サングラスをかけたよ。水を飲んでね。|Bei dir ist es sehr heiß, ich habe eine Sonnenbrille auf. Trink Wasser.|Da te fa molto caldo, ho messo gli occhiali da sole. Bevi acqua.',
  back: 'Ya pasó el clima, vuelvo a mi ropa de siempre.|The weather has passed, I am back in my usual clothes.|Le temps a changé, je remets mes vêtements habituels.|O clima passou, volto à minha roupa de sempre.|Погода прошла, возвращаюсь к своей одежде.|Thời tiết qua rồi, mình mặc lại đồ quen thuộc.|天気が落ち着いたから、いつもの服に戻るよ。|Das Wetter ist vorbei, ich ziehe wieder meine gewohnten Sachen an.|Il tempo è passato, torno ai miei vestiti di sempre.',
  on: 'Listo: ahora me visto según el clima de tu ciudad. Solo mando el nombre de tu ciudad a un servicio de clima gratis y regreso a mi ropa cuando pasa.|Done: I now dress for your city’s weather. I only send your city’s name to a free weather service, and I go back to my clothes when it passes.|C’est fait : je m’habille selon la météo de ta ville. J’envoie seulement le nom de ta ville à un service météo gratuit et je remets mes vêtements ensuite.|Pronto: agora me visto pelo clima da sua cidade. Só envio o nome da sua cidade a um serviço de clima grátis e volto à minha roupa depois.|Готово: теперь я одеваюсь по погоде в твоём городе. Я отправляю только название города бесплатному сервису погоды и потом возвращаю свою одежду.|Xong: giờ mình mặc đồ theo thời tiết thành phố bạn. Mình chỉ gửi tên thành phố đến dịch vụ thời tiết miễn phí và mặc lại đồ cũ khi hết.|了解：これからは街の天気に合わせて着替えるよ。無料の天気サービスに街の名前だけを送って、終わったら元の服に戻るね。|Erledigt: Ich ziehe mich jetzt nach dem Wetter deiner Stadt an. Ich sende nur den Namen deiner Stadt an einen kostenlosen Wetterdienst und ziehe danach wieder meine Sachen an.|Fatto: ora mi vesto in base al meteo della tua città. Invio solo il nome della città a un servizio meteo gratuito e poi rimetto i miei vestiti.',
  off: 'Listo, ya no miro el clima para vestirme.|Done, I no longer check the weather to dress.|C’est fait, je ne regarde plus la météo pour m’habiller.|Pronto, não olho mais o clima para me vestir.|Готово, я больше не смотрю на погоду, чтобы одеваться.|Xong, mình không xem thời tiết để chọn đồ nữa.|了解、もう天気を見て着替えないよ。|Erledigt, ich schaue nicht mehr aufs Wetter, um mich anzuziehen.|Fatto, non guardo più il meteo per vestirmi.',
};
const F = Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, row(v)]));
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

export const nameOf = (id, lang) => NAMES[id]?.[L(lang)] || id;
export const slotName = (slot, lang) => SLOT_NAMES[slot]?.[L(lang)] || slot;
export const rankName = (id, lang) => RANK_NAMES[id]?.[L(lang)] || id;
export const doingLine = (what, lang) => DOING[what]?.[L(lang)] || '';
export const lineUnlock = (lang, ids) => fill(F.unlock[L(lang)], { x: ids.slice(0, 2).map((i) => nameOf(i, lang)).join(', ') });
export const lineOpen = (lang, what) => fill(F.open[L(lang)], { d: doingLine(what, lang) }).trim();
export const lineNext = (lang, { days, rank, next }) => (next
  ? fill(F.next[L(lang)], { n: days, r: rankName(rank, lang), x: nameOf(next.id, lang), d: next.inDays })
  : fill(F.all[L(lang)], { n: days, r: rankName(rank, lang) }));
export const lineWeather = (lang, why, drawn = false) => (why === 'rain' ? (drawn ? F.rainDrawn : F.rain)[L(lang)] : F[why]?.[L(lang)] || '');
export const lineBack = (lang) => F.back[L(lang)];
export const lineWeatherSwitch = (lang, on) => (on ? F.on : F.off)[L(lang)];

// What she understands (she says «mi cuarto» only when it is hers: «your room»). One short sentence, 9 languages.
const OPEN = [
  /(?<!\p{L})(?:mu[eé]strame|ens[eé][ñn]ame|abre|[aá]breme|quiero ver|d[eé]jame ver|ver)\s+(?:tu|su)\s+(?:cuarto|habitaci[oó]n|rec[aá]mara|pieza)\b/iu,
  /\b(?:show me|open|let me see|take me to|can i see)\s+(?:to\s+)?your\s+(?:room|bedroom)\b/iu,
  /\b(?:montre|ouvre|fais voir|fais-moi voir)[- ]?(?:moi\s+)?ta\s+(?:chambre|pi[eè]ce)\b/iu,
  /\b(?:me mostra|mostra|abre|quero ver|deixa eu ver)\s+(?:o\s+)?(?:seu|teu)\s+quarto\b/iu,
  /(?:покажи|открой|хочу увидеть)\s+(?:мне\s+)?(?:свою|твою)\s+комнату/iu,
  /(?:cho (?:mình|tôi|em) xem|mở)\s+phòng\s+(?:của\s+)?(?:bạn|cậu|em)/iu,
  /部屋を(?:見せて|開いて|見たい)|あなたの部屋/u,
  /(?<!\p{L})(?:zeig mir|[öo]ffne|zeig)\s+(?:mir\s+)?dein\s+zimmer\b/iu,
  /\b(?:mostrami|apri|fammi vedere)\s+la\s+tua\s+(?:camera|stanza)\b/iu,
];
const NEXT = [
  /\b(?:qu[eé]\s+(?:sigue|falta|se desbloquea|se abre|hay por desbloquear)|cu[aá]nto falta)\b.*\b(?:cuarto|desbloque\w*)\b|\bqu[eé]\s+me\s+falta\s+(?:por\s+)?desbloquear\b/iu,
  /\bwhat(?:'s| is)?\s+(?:next|left|new)\b.*\b(?:room|unlock\w*)\b|\bwhat\b.*\bunlock\b/iu,
  /\bqu(?:e|oi)\s+(?:se d[eé]bloque|reste|d[eé]bloquer|y a-t-il [àa] d[eé]bloquer)|\bce qu[ei]\s+(?:reste|se d[eé]bloque)\b.*\bchambre\b/iu,
  /\bo\s+que\s+(?:falta|vem|desbloqueia)\b.*\b(?:quarto|desbloque\w*)\b/iu,
  /что\s+(?:ещё\s+)?(?:откроется|разблокируется|осталось)\b.*(?:комнат\w*|разблок\w*)?/iu,
  /(?:còn gì|cái gì).*(?:mở khoá|mở khóa)|phòng.*(?:mở khoá|mở khóa)/iu,
  /部屋.*(?:解放|アンロック|次は)|次に.*(?:解放|アンロック)/u,
  /\bwas\b.*\b(?:wird|schalte\w*)\b.*\bfrei\b|\bwas\s+kommt\s+(?:als\s+n[aä]chstes\s+)?(?:in\s+)?dein(?:em)?\s+zimmer\b/iu,
  /\bcosa\s+(?:si sblocca|manca da sbloccare|sblocco)\b|\bche cosa\b.*\bsblocc\w*\b/iu,
];
const WEATHER_ON = [
  /(?<!\p{L})(?:v[ií]stete|ponte ropa|abr[ií]gate)\s+(?:seg[uú]n|con|por)\s+(?:el\s+)?clima\b/iu,
  /\bdress\s+(?:for|by|according to)\s+the\s+weather\b/iu,
  /\bhabille[- ]toi\s+(?:selon|avec)\s+la\s+m[eé]t[eé]o\b/iu,
  /\bse\s+vista\s+(?:conforme|pelo|segundo)\s+(?:o\s+)?clima\b/iu,
  /одевайся\s+по\s+погоде/iu,
  /mặc\s+(?:đồ|quần áo)\s+theo\s+thời\s+tiết/iu,
  /天気に合わせて(?:着替えて|服を着て|服を選んで)/u,
  /\bzieh\s+dich\s+nach\s+dem\s+wetter\s+an\b/iu,
  /\bvestiti\s+in\s+base\s+al\s+meteo\b/iu,
];
const WEATHER_OFF = [
  /\b(?:ya no|deja de|no)\s+(?:te\s+)?(?:vistas?|vistas?\s+seg[uú]n|mires?)\s+(?:seg[uú]n\s+)?(?:el\s+)?clima\b/iu,
  /\b(?:stop|don'?t)\s+dress(?:ing)?\s+(?:for|by)\s+the\s+weather\b/iu,
  /\barr[eê]te de t['’]habiller\s+selon\s+la\s+m[eé]t[eé]o\b/iu,
  /\bpara de se vestir\s+(?:pelo|conforme o)\s+clima\b/iu,
  /хватит\s+одеваться\s+по\s+погоде/iu,
  /đừng\s+mặc\s+(?:đồ|quần áo)\s+theo\s+thời\s+tiết/iu,
  /天気に合わせ(?:なくていい|ないで|なくて)/u,
  /\bzieh\s+dich\s+nicht\s+mehr\s+nach\s+dem\s+wetter\s+an\b/iu,
  /\bnon\s+vestirti\s+pi[uù]\s+in\s+base\s+al\s+meteo\b/iu,
];
/** { kind: 'room.open' | 'room.next' | 'weather.on' | 'weather.off' } or null when it is anything else. */
export function parse(said) {
  const text = String(said || '').trim().replace(/[¿?¡!.]+/g, ' ').replace(/\s+/g, ' ');
  if (!text || text.split(' ').length > 18) return null;
  if (WEATHER_OFF.some((r) => r.test(text))) return { kind: 'weather.off' };
  if (WEATHER_ON.some((r) => r.test(text))) return { kind: 'weather.on' };
  if (OPEN.some((r) => r.test(text))) return { kind: 'room.open' };
  if (NEXT.some((r) => r.test(text))) return { kind: 'room.next' };
  return null;
}
