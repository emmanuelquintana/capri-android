import { bothArms } from './arms.js';
// (1.13.0) The community store of her skins, in her Vestuario screen (closet.html): outfits people
// drew for her, approved by Emma, from the website (/api/skins). The list only shows small previews,
// loaded as you scroll to them; a skin's whole picture is downloaded only when you add it (by the
// app: Skins.kt checks it and keeps it), and then it's one more outfit in her wardrobe (wardrobe.js,
// "De la comunidad"). Each one says who drew it and whether with AI or by hand, and has hearts: one
// per installation (an id made up for that, not the phone's). Sorted by newest or by most hearts.
//
// Kotlin (ClosetActivity) gives, on `window.CapriCloset`: skins() the ones on this phone, skinAdd(entry)
// (answered by window.__capriSkinDone(id, error)), skinDrop(id), device(), test() (a beta: also the
// store's test skins).
import { textIn } from './wardrobe.js';
import './icons.js'; // line icons (the heart, the arrow out, the pen, the sparkle, the check)
// (1.15.0, Emma: «que también puedan generar efectos… su sección en la tienda») the second tab: the effects the community
// made (/api/effects). Same store, same way: a recipe (never code) drawn here, moving, with its credits and hearts. Added
// it's kept as a recipe (Kotlin: fxAdd, fxList, fxDrop) and it's in her wardrobe under «De la comunidad».
import { makeFx, drawSample as drawRecipe } from './fx-community.js';

const SITE = 'https://capri-web-sdkn.vercel.app';

const WORDS = {
  es: { refresh: 'Actualizar mis skins', refreshed: 'Skins actualizadas', submit: 'Subir mi skin', search: 'Buscar por nombre o autor', open: 'Tienda comunitaria', title: 'Tienda comunitaria', close: 'Cerrar', top: 'Más votadas', new: 'Más recientes', note: 'Skins hechas por la comunidad. Solo se descarga la que añades.', by: 'por', ia: 'Hecha con IA', mano: 'Dibujada a mano', add: 'Añadir', adding: 'Bajando…', wear: 'Ponérsela', worn: 'Puesta', drop: 'Quitar', empty: 'Aún no hay skins. ¡Pronto!', error: 'No se pudo abrir la tienda. Revisa tu conexión.', retry: 'Reintentar', failed: 'No se pudo bajar. Prueba otra vez.', hearts: 'corazones', mine: 'En tu vestuario', send: '¿Dibujaste una? Mándala en el Discord de Capri.', all: 'Todas', added: 'Añadida a su vestuario', heartsOff: 'Los corazones no están disponibles ahorita. Inténtalo más tarde.', heartFail: 'No se pudo guardar tu corazón.', noneHere: 'No hay skins en esta categoría todavía.', details: 'Ver', back: 'Volver', count: 'skins', pull: 'Desliza para recargar', release: 'Suelta para recargar', reloading: 'Recargando…' },
  en: { refresh: 'Refresh my skins', refreshed: 'Skins refreshed', submit: 'Submit my skin', search: 'Search by name or author', open: 'Community store', title: 'Community store', close: 'Close', top: 'Most loved', new: 'Newest', note: 'Skins made by the community. Only the one you add is downloaded.', by: 'by', ia: 'Made with AI', mano: 'Hand-drawn', add: 'Add', adding: 'Downloading…', wear: 'Put it on', worn: 'Wearing', drop: 'Remove', empty: 'No skins yet. Soon!', error: 'Couldn’t open the store. Check your connection.', retry: 'Try again', failed: 'Couldn’t download it. Try again.', hearts: 'hearts', mine: 'In your wardrobe', send: 'Drew one? Send it on Capri’s Discord.', all: 'All', added: 'Added to her wardrobe', heartsOff: 'Hearts aren’t available right now. Try again later.', heartFail: 'Couldn’t save your heart.', noneHere: 'No skins in this category yet.', details: 'View', back: 'Back', count: 'skins', pull: 'Pull to reload', release: 'Release to reload', reloading: 'Reloading…' },
  fr: { refresh: 'Actualiser mes skins', refreshed: 'Skins actualisées', submit: 'Envoyer ma skin', search: 'Chercher par nom ou auteur', open: 'Boutique communautaire', title: 'Boutique communautaire', close: 'Fermer', top: 'Les plus aimées', new: 'Les plus récentes', note: 'Des skins faites par la communauté. Seule celle que tu ajoutes est téléchargée.', by: 'par', ia: 'Faite avec l’IA', mano: 'Dessinée à la main', add: 'Ajouter', adding: 'Téléchargement…', wear: 'La lui mettre', worn: 'Portée', drop: 'Retirer', empty: 'Pas encore de skins. Bientôt !', error: 'Impossible d’ouvrir la boutique. Vérifie ta connexion.', retry: 'Réessayer', failed: 'Téléchargement impossible. Réessaie.', hearts: 'cœurs', mine: 'Dans ta garde-robe', send: 'Tu en as dessiné une ? Envoie-la sur le Discord de Capri.', all: 'Toutes', added: 'Ajoutée à sa garde-robe', heartsOff: 'Les cœurs ne sont pas disponibles pour l’instant. Réessaie plus tard.', heartFail: 'Impossible d’enregistrer ton cœur.', noneHere: 'Pas encore de skins dans cette catégorie.', details: 'Voir', back: 'Retour', count: 'skins', pull: 'Tire pour recharger', release: 'Relâche pour recharger', reloading: 'Rechargement…' },
  pt: { refresh: 'Atualizar minhas skins', refreshed: 'Skins atualizadas', submit: 'Enviar minha skin', search: 'Buscar por nome ou autor', open: 'Loja da comunidade', title: 'Loja da comunidade', close: 'Fechar', top: 'Mais votadas', new: 'Mais recentes', note: 'Skins feitas pela comunidade. Só a que você adiciona é baixada.', by: 'por', ia: 'Feita com IA', mano: 'Desenhada à mão', add: 'Adicionar', adding: 'Baixando…', wear: 'Vestir', worn: 'Vestida', drop: 'Remover', empty: 'Ainda não há skins. Em breve!', error: 'Não deu para abrir a loja. Confira sua conexão.', retry: 'Tentar de novo', failed: 'Não deu para baixar. Tente de novo.', hearts: 'corações', mine: 'No seu guarda-roupa', send: 'Desenhou uma? Mande no Discord da Capri.', all: 'Todas', added: 'Adicionada ao guarda-roupa dela', heartsOff: 'Os corações não estão disponíveis agora. Tente mais tarde.', heartFail: 'Não deu para salvar seu coração.', noneHere: 'Ainda não há skins nesta categoria.', details: 'Ver', back: 'Voltar', count: 'skins', pull: 'Puxe para recarregar', release: 'Solte para recarregar', reloading: 'Recarregando…' },
  ru: { refresh: 'Обновить мои скины', refreshed: 'Скины обновлены', submit: 'Отправить свой скин', search: 'Поиск по названию или автору', open: 'Магазин сообщества', title: 'Магазин сообщества', close: 'Закрыть', top: 'Самые любимые', new: 'Новые', note: 'Скины от сообщества. Скачивается только тот, что ты добавишь.', by: 'автор', ia: 'Сделано с ИИ', mano: 'Нарисовано от руки', add: 'Добавить', adding: 'Скачиваю…', wear: 'Надеть', worn: 'Надето', drop: 'Удалить', empty: 'Скинов пока нет. Скоро!', error: 'Не удалось открыть магазин. Проверь подключение.', retry: 'Ещё раз', failed: 'Не удалось скачать. Попробуй ещё раз.', hearts: 'сердец', mine: 'В твоём гардеробе', send: 'Нарисовал(а) скин? Отправь его в Discord Капри.', all: 'Все', added: 'Добавлено в её гардероб', heartsOff: 'Сердца сейчас недоступны. Попробуй позже.', heartFail: 'Не удалось сохранить сердце.', noneHere: 'В этой категории пока нет скинов.', details: 'Открыть', back: 'Назад', count: 'скинов', pull: 'Потяни, чтобы обновить', release: 'Отпусти, чтобы обновить', reloading: 'Обновляю…' },
  vi: { refresh: 'Làm mới skin của tôi', refreshed: 'Đã làm mới skin', submit: 'Gửi skin của tôi', search: 'Tìm theo tên hoặc tác giả', open: 'Cửa hàng cộng đồng', title: 'Cửa hàng cộng đồng', close: 'Đóng', top: 'Được yêu thích nhất', new: 'Mới nhất', note: 'Skin do cộng đồng làm. Chỉ tải skin bạn thêm.', by: 'bởi', ia: 'Làm bằng AI', mano: 'Vẽ tay', add: 'Thêm', adding: 'Đang tải…', wear: 'Mặc cho cô ấy', worn: 'Đang mặc', drop: 'Gỡ', empty: 'Chưa có skin nào. Sắp có!', error: 'Không mở được cửa hàng. Kiểm tra kết nối.', retry: 'Thử lại', failed: 'Không tải được. Thử lại nhé.', hearts: 'tim', mine: 'Trong tủ đồ của bạn', send: 'Bạn vẽ một skin? Gửi lên Discord của Capri.', all: 'Tất cả', added: 'Đã thêm vào tủ đồ', heartsOff: 'Hiện chưa thả tim được. Thử lại sau nhé.', heartFail: 'Không lưu được tim của bạn.', noneHere: 'Chưa có skin trong mục này.', details: 'Xem', back: 'Quay lại', count: 'skin', pull: 'Kéo xuống để tải lại', release: 'Thả ra để tải lại', reloading: 'Đang tải lại…' },
  ja: { refresh: 'マイスキンを更新', refreshed: 'スキンを更新しました', submit: 'スキンを投稿する', search: '名前や作者で検索', open: 'コミュニティストア', title: 'コミュニティストア', close: '閉じる', top: '人気順', new: '新着順', note: 'コミュニティが作ったスキン。追加したものだけダウンロードされます。', by: '作:', ia: 'AIで作成', mano: '手描き', add: '追加', adding: 'ダウンロード中…', wear: '着せる', worn: '着用中', drop: '削除', empty: 'まだスキンはありません。お楽しみに！', error: 'ストアを開けませんでした。接続を確認してね。', retry: '再試行', failed: 'ダウンロードできませんでした。もう一度試してね。', hearts: 'ハート', mine: 'ワードローブにあり', send: '描いた？ CapriのDiscordで送ってね。', all: 'すべて', added: 'ワードローブに追加しました', heartsOff: '今はハートを使えません。あとで試してね。', heartFail: 'ハートを保存できませんでした。', noneHere: 'このカテゴリにはまだスキンがありません。', details: '見る', back: '戻る', count: '件', pull: '引っ張って再読み込み', release: '離して再読み込み', reloading: '再読み込み中…' },
  de: { refresh: 'Meine Skins aktualisieren', refreshed: 'Skins aktualisiert', submit: 'Meinen Skin einsenden', search: 'Nach Name oder Autor suchen', open: 'Community-Shop', title: 'Community-Shop', close: 'Schließen', top: 'Beliebteste', new: 'Neueste', note: 'Skins aus der Community. Nur der, den du hinzufügst, wird geladen.', by: 'von', ia: 'Mit KI gemacht', mano: 'Handgezeichnet', add: 'Hinzufügen', adding: 'Wird geladen…', wear: 'Anziehen', worn: 'Getragen', drop: 'Entfernen', empty: 'Noch keine Skins. Bald!', error: 'Der Shop ließ sich nicht öffnen. Prüf deine Verbindung.', retry: 'Nochmal', failed: 'Download fehlgeschlagen. Versuch es nochmal.', hearts: 'Herzen', mine: 'In deinem Kleiderschrank', send: 'Einen gezeichnet? Schick ihn auf Capris Discord.', all: 'Alle', added: 'Zu ihrem Kleiderschrank hinzugefügt', heartsOff: 'Herzen sind gerade nicht verfügbar. Versuch es später.', heartFail: 'Dein Herz konnte nicht gespeichert werden.', noneHere: 'Noch keine Skins in dieser Kategorie.', details: 'Ansehen', back: 'Zurück', count: 'Skins', pull: 'Zum Neuladen ziehen', release: 'Loslassen zum Neuladen', reloading: 'Wird neu geladen…' },
  it: { refresh: 'Aggiorna le mie skin', refreshed: 'Skin aggiornate', submit: 'Invia la mia skin', search: 'Cerca per nome o autore', open: 'Negozio della community', title: 'Negozio della community', close: 'Chiudi', top: 'Più votate', new: 'Più recenti', note: 'Skin fatte dalla community. Si scarica solo quella che aggiungi.', by: 'di', ia: 'Fatta con l’IA', mano: 'Disegnata a mano', add: 'Aggiungi', adding: 'Scarico…', wear: 'Mettigliela', worn: 'Indossata', drop: 'Rimuovi', empty: 'Ancora nessuna skin. Presto!', error: 'Impossibile aprire il negozio. Controlla la connessione.', retry: 'Riprova', failed: 'Download non riuscito. Riprova.', hearts: 'cuori', mine: 'Nel tuo guardaroba', send: 'Ne hai disegnata una? Mandala sul Discord di Capri.', all: 'Tutte', added: 'Aggiunta al suo guardaroba', heartsOff: 'I cuori non sono disponibili ora. Riprova più tardi.', heartFail: 'Impossibile salvare il tuo cuore.', noneHere: 'Ancora nessuna skin in questa categoria.', details: 'Vedi', back: 'Indietro', count: 'skin', pull: 'Trascina per ricaricare', release: 'Rilascia per ricaricare', reloading: 'Ricaricamento…' },
};

// (1.15.0) the words that are the effects' own (the rest, as her skins', are WORDS above)
const FXW = {
  es: { tabSkins: 'Skins', tabFx: 'Efectos', note: 'Efectos hechos por la comunidad: se mueven alrededor de Capri. Solo se guarda el que añades.', create: 'Crear mi efecto', empty: 'Aún no hay efectos. ¡Pronto!', noneHere: 'No hay efectos en esta categoría todavía.', error: 'No se pudo abrir la tienda de efectos. Revisa tu conexión.', added: 'Añadido a su vestuario' },
  en: { tabSkins: 'Skins', tabFx: 'Effects', note: 'Effects made by the community: they move around Capri. Only the one you add is kept.', create: 'Create my effect', empty: 'No effects yet. Soon!', noneHere: 'No effects in this category yet.', error: 'Couldn’t open the effects store. Check your connection.', added: 'Added to her wardrobe' },
  fr: { tabSkins: 'Skins', tabFx: 'Effets', note: 'Effets faits par la communauté : ils bougent autour de Capri. Seul celui que tu ajoutes est gardé.', create: 'Créer mon effet', empty: 'Pas encore d’effets. Bientôt !', noneHere: 'Pas encore d’effets dans cette catégorie.', error: 'Impossible d’ouvrir la boutique d’effets. Vérifie ta connexion.', added: 'Ajouté à sa garde-robe' },
  pt: { tabSkins: 'Skins', tabFx: 'Efeitos', note: 'Efeitos feitos pela comunidade: eles se movem em volta da Capri. Só o que você adiciona fica salvo.', create: 'Criar meu efeito', empty: 'Ainda não há efeitos. Em breve!', noneHere: 'Ainda não há efeitos nesta categoria.', error: 'Não deu para abrir a loja de efeitos. Confira sua conexão.', added: 'Adicionado ao guarda-roupa dela' },
  ru: { tabSkins: 'Скины', tabFx: 'Эффекты', note: 'Эффекты от сообщества: они двигаются вокруг Capri. Сохраняется только тот, что ты добавишь.', create: 'Создать свой эффект', empty: 'Эффектов пока нет. Скоро!', noneHere: 'В этой категории пока нет эффектов.', error: 'Не удалось открыть магазин эффектов. Проверь подключение.', added: 'Добавлено в её гардероб' },
  vi: { tabSkins: 'Skin', tabFx: 'Hiệu ứng', note: 'Hiệu ứng do cộng đồng làm: chúng chuyển động quanh Capri. Chỉ giữ hiệu ứng bạn thêm.', create: 'Tạo hiệu ứng của tôi', empty: 'Chưa có hiệu ứng nào. Sắp có!', noneHere: 'Chưa có hiệu ứng nào trong mục này.', error: 'Không mở được cửa hàng hiệu ứng. Kiểm tra kết nối của bạn.', added: 'Đã thêm vào tủ đồ của cô ấy' },
  ja: { tabSkins: 'スキン', tabFx: 'エフェクト', note: 'コミュニティが作ったエフェクト。Capriの周りで動きます。追加したものだけ保存されます。', create: '自分のエフェクトを作る', empty: 'まだエフェクトはありません。近日公開！', noneHere: 'このカテゴリーにはまだエフェクトがありません。', error: 'エフェクトストアを開けませんでした。接続を確認してください。', added: '彼女のワードローブに追加しました' },
  de: { tabSkins: 'Skins', tabFx: 'Effekte', note: 'Effekte aus der Community: Sie bewegen sich um Capri. Nur der, den du hinzufügst, wird behalten.', create: 'Meinen Effekt erstellen', empty: 'Noch keine Effekte. Bald!', noneHere: 'In dieser Kategorie gibt es noch keine Effekte.', error: 'Der Effekte-Shop ließ sich nicht öffnen. Prüf deine Verbindung.', added: 'Zu ihrem Kleiderschrank hinzugefügt' },
  it: { tabSkins: 'Skin', tabFx: 'Effetti', note: 'Effetti fatti dalla community: si muovono intorno a Capri. Resta solo quello che aggiungi.', create: 'Crea il mio effetto', empty: 'Ancora nessun effetto. Presto!', noneHere: 'Ancora nessun effetto in questa categoria.', error: 'Impossibile aprire il negozio di effetti. Controlla la connessione.', added: 'Aggiunto al suo guardaroba' },
};

// (1.17) the third tab: animations the community drew (a strip of cels each). Added, they join the ones she does in their situation.
const ANW = {
  es: { tabAn: 'Animaciones', note: 'Animaciones dibujadas por la comunidad: se suman a las que Capri ya hace en esa situación. Solo se descarga la que añades.', create: 'Crear mi animación', empty: 'Aún no hay animaciones. ¡Pronto!', noneHere: 'No hay animaciones para esta situación todavía.', error: 'No se pudo abrir la tienda de animaciones. Revisa tu conexión.', added: 'Añadida: Capri la hará sola' },
  en: { tabAn: 'Animations', note: 'Animations drawn by the community: they join the ones Capri already does in that situation. Only the one you add is downloaded.', create: 'Make my animation', empty: 'No animations yet. Soon!', noneHere: 'No animations for this situation yet.', error: 'Couldn’t open the animations store. Check your connection.', added: 'Added: Capri will do it on her own' },
  pt: { tabAn: 'Animações', note: 'Animações desenhadas pela comunidade: somam-se às que a Capri já faz nessa situação. Só baixa a que você adiciona.', create: 'Criar minha animação', empty: 'Ainda não há animações. Em breve!', noneHere: 'Ainda não há animações para essa situação.', error: 'Não deu para abrir a loja de animações. Confira sua conexão.', added: 'Adicionada: a Capri vai fazê-la sozinha' },
  fr: { tabAn: 'Animations', note: 'Animations dessinées par la communauté : elles s’ajoutent à celles que Capri fait déjà dans cette situation. Seule celle que tu ajoutes est téléchargée.', create: 'Créer mon animation', empty: 'Pas encore d’animations. Bientôt !', noneHere: 'Pas encore d’animations pour cette situation.', error: 'Impossible d’ouvrir la boutique d’animations. Vérifie ta connexion.', added: 'Ajoutée : Capri la fera toute seule' },
  ru: { tabAn: 'Анимации', note: 'Анимации, нарисованные сообществом: они дополняют те, что Capri уже делает в этой ситуации. Скачивается только та, которую ты добавляешь.', create: 'Создать мою анимацию', empty: 'Пока нет анимаций. Скоро!', noneHere: 'Для этой ситуации анимаций пока нет.', error: 'Не удалось открыть магазин анимаций. Проверь соединение.', added: 'Добавлено: Capri сделает это сама' },
  vi: { tabAn: 'Hoạt ảnh', note: 'Hoạt ảnh do cộng đồng vẽ: chúng được thêm vào những gì Capri vốn đã làm trong tình huống đó. Chỉ tải về cái bạn thêm.', create: 'Tạo hoạt ảnh của tôi', empty: 'Chưa có hoạt ảnh nào. Sắp có!', noneHere: 'Chưa có hoạt ảnh cho tình huống này.', error: 'Không mở được cửa hàng hoạt ảnh. Kiểm tra kết nối của bạn.', added: 'Đã thêm: Capri sẽ tự làm' },
  ja: { tabAn: 'アニメーション', note: 'コミュニティが描いたアニメーション。その場面でCapriがすでにやっている動きに加わります。追加したものだけダウンロードされます。', create: '自分のアニメーションを作る', empty: 'まだアニメーションはありません。もうすぐ！', noneHere: 'この場面のアニメーションはまだありません。', error: 'アニメーションストアを開けませんでした。接続を確認してください。', added: '追加しました：Capriが自分でやります' },
  de: { tabAn: 'Animationen', note: 'Von der Community gezeichnete Animationen: Sie kommen zu denen dazu, die Capri in dieser Situation schon macht. Nur die, die du hinzufügst, wird heruntergeladen.', create: 'Meine Animation erstellen', empty: 'Noch keine Animationen. Bald!', noneHere: 'Für diese Situation gibt es noch keine Animationen.', error: 'Der Animationsstore ließ sich nicht öffnen. Prüfe deine Verbindung.', added: 'Hinzugefügt: Capri macht es von selbst' },
  it: { tabAn: 'Animazioni', note: 'Animazioni disegnate dalla community: si aggiungono a quelle che Capri fa già in quella situazione. Si scarica solo quella che aggiungi.', create: 'Crea la mia animazione', empty: 'Ancora nessuna animazione. Presto!', noneHere: 'Ancora nessuna animazione per questa situazione.', error: 'Impossibile aprire il negozio di animazioni. Controlla la connessione.', added: 'Aggiunta: Capri la farà da sola' },
};
// the situations (slots) the strips are for, in her filter chips (other languages: the English ones)
const SLOTW = {
  es: { dance: 'Bailar', party: 'Fiesta', guitar: 'Guitarra', wave: 'Saludar', laugh: 'Reír', love: 'Enamorada', shy: 'Pena', angry: 'Enojo', selfie: 'Selfie', stretch: 'Estirarse', yawn: 'Bostezar', think: 'Pensar', talk: 'Hablar', listen: 'Escuchar', hack: 'Hackear', float: 'Flotar', command: 'Dar órdenes', 'tap-glass': 'Tocar la pantalla', ok: 'Listo', 'game-cheer': 'Celebrar', walk: 'Caminar', run: 'Correr', cry: 'Llorar', eat: 'Comer', music: 'Música', 'gamer-play': 'Jugar', sleep: 'Dormir', phone: 'En su teléfono', keyboard: 'En tu teclado' },
  en: { dance: 'Dance', party: 'Party', guitar: 'Guitar', wave: 'Wave', laugh: 'Laugh', love: 'In love', shy: 'Shy', angry: 'Angry', selfie: 'Selfie', stretch: 'Stretch', yawn: 'Yawn', think: 'Think', talk: 'Talk', listen: 'Listen', hack: 'Hack', float: 'Float', command: 'Give orders', 'tap-glass': 'Tap the screen', ok: 'Done', 'game-cheer': 'Cheer', walk: 'Walk', run: 'Run', cry: 'Cry', eat: 'Eat', music: 'Music', 'gamer-play': 'Play', sleep: 'Sleep', phone: 'On her phone', keyboard: 'On your keyboard' },
};

export function store({ bridge, closet, lang }) {
  const w = WORDS[lang] || WORDS.en;
  const fxw = FXW[lang] || FXW.en;
  const anw = ANW[lang] || ANW.en;
  const slotName = (id) => (SLOTW[lang] || SLOTW.en)[id] || SLOTW.en[id] || id;
  let tab = 'skins'; // 'skins', 'fx' (the effects) or 'an' (the animations)
  const tx = (k) => (tab === 'fx' && k in fxw ? fxw[k] : tab === 'an' && k in anw ? anw[k] : w[k]); // the words for the tab she's on
  const API = { skins: 'skins', fx: 'effects', an: 'anims' }; // each tab's endpoint, and the key its list comes in
  // the ones on this phone: her skins, or her effects
  const mine = () => {
    try { return JSON.parse((tab === 'fx' ? bridge?.fxList?.() : tab === 'an' ? bridge?.animList?.() : bridge?.skins()) || '[]') || []; } catch { return []; }
  };
  const device = (() => { try { return bridge?.device() || ''; } catch { return ''; } })();
  const test = (() => { try { return !!bridge?.test(); } catch { return false; } })();
  // (1.13.0b, Emma: "los filtros no sirven… necesitamos mejorar la experiencia") the list comes once; the order
  // and the category are chosen here, at once, with no wait
  let sort = 'new';
  let category = '';
  let query = ''; // the search box: part of a name or an author
  let skins = null; // the store's list (null: not yet / failed)
  let cats = [];
  let votes = true;
  let open1 = null; // the skin open in the detail sheet
  const busy = new Set(); // being downloaded
  const failed = new Set();
  const data = { skins: null, fx: null, an: null }; // each tab's list, kept while you switch (list, cats, votes)
  const waitingFx = new Map(); // the app's answers for an effect being kept
  const waitingAn = new Map(); // ... and for an animation

  // the button that opens it, at the top of her sheet's bar
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.id = 'store-open';
  opener.replaceChildren(CapriIcons.el('heart', 16), ` ${w.open}`);
  opener.addEventListener('click', open);

  const panel = document.createElement('section');
  panel.className = 'store';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', w.title);
  panel.innerHTML = `
    <header class="store__head"><span class="store__title"></span><button type="button" class="store__close"></button></header>
    <nav class="store__sort store__tabs" role="tablist"><button type="button" role="tab" data-tab="skins"></button><button type="button" role="tab" data-tab="fx"></button><button type="button" role="tab" data-tab="an"></button></nav>
    <p class="store__note"></p>
    <button type="button" class="store__submit"></button>
    <button type="button" class="store__submit store__refresh"></button>
    <nav class="store__sort" role="tablist"><button type="button" role="tab" data-sort="new"></button><button type="button" role="tab" data-sort="top"></button></nav>
    <input type="search" class="store__search" autocomplete="off" maxlength="40">
    <nav class="store__cats" aria-label="categories"></nav>
    <div class="store__pull" aria-hidden="true"><div class="store__pull-in"><div class="store__pull-face"><span class="store__bolt"><svg viewBox="0 0 24 24"><path class="store__bolt-off" d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg><svg class="store__bolt-on" viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></span><span class="store__pull-txt"></span><i class="store__scan"></i></div></div></div>
    <div class="store__list" aria-live="polite"></div>
    <div class="store__sheet" hidden><div class="store__shade"></div><article class="store__detail" role="dialog"></article></div>
    <p class="store__toast" role="status" hidden></p>`;
  panel.querySelector('.store__title').textContent = `// ${w.title}`;
  const closeBtn = panel.querySelector('.store__close');
  closeBtn.textContent = w.close;
  closeBtn.addEventListener('click', close);
  panel.querySelector('.store__note').textContent = w.note;
  // (1.13.0) sending a skin is a form on her website (it reaches Emma's panel; she only approves)
  const submit = panel.querySelector('.store__submit');
  submit.replaceChildren(`${w.submit} `, CapriIcons.el('external', 14));
  submit.addEventListener('click', () => {
    const l = ['es', 'en', 'pt', 'fr'].includes(lang) ? lang : 'en';
    try { bridge?.openUrl?.(`${SITE}/${tab === 'fx' ? 'efectos' : tab === 'an' ? 'animaciones' : 'skins'}/subir?lang=${l}`); } catch {}
  });
  // (1.15.0) the two tabs
  for (const b of panel.querySelectorAll('[data-tab]')) {
    b.textContent = b.dataset.tab === 'fx' ? fxw.tabFx : b.dataset.tab === 'an' ? anw.tabAn : fxw.tabSkins;
    b.addEventListener('click', () => setTab(b.dataset.tab));
  }
  for (const b of panel.querySelectorAll('[data-sort]')) {
    b.textContent = w[b.dataset.sort];
    b.addEventListener('click', () => { sort = b.dataset.sort; render(); list.scrollTop = 0; });
  }
  const searchEl = panel.querySelector('.store__search');
  searchEl.placeholder = w.search;
  searchEl.addEventListener('input', () => { query = searchEl.value; render(); });
  const catsEl = panel.querySelector('.store__cats');
  const list = panel.querySelector('.store__list');
  const sheet = panel.querySelector('.store__sheet');
  const detail = panel.querySelector('.store__detail');
  const toastEl = panel.querySelector('.store__toast');
  // (1.13.11) «Actualizar mis skins»: her phone downloads again every skin it has (an old drawing kept from before is gone)
  const refreshBtn = panel.querySelector('.store__refresh');
  refreshBtn.textContent = w.refresh;
  refreshBtn.addEventListener('click', () => {
    try { bridge?.skinsRefresh?.(); } catch {}
    toast(w.refresh + '…');
  });
  window.__capriSkinsRefreshed = () => { toast(w.refreshed); };
  sheet.querySelector('.store__shade').addEventListener('click', closeDetail);
  document.body.append(panel);
  paintTabs();

  let toastTimer = 0;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }

  function open() {
    panel.hidden = false;
    document.body.classList.add('is-shopping');
    animate(true);
    if (!skins) load();
    else render();
  }
  function close() {
    closeDetail();
    panel.hidden = true;
    animate(false);
    document.body.classList.remove('is-shopping');
    closet?.open?.(); // (her sheet again, with what you added or put on her)
  }

  let asked = 0;
  async function load() {
    const t = tab;
    const n = ++asked;
    list.replaceChildren(message('…'));
    try {
      const q = new URLSearchParams({ sort: 'new', lang, device });
      if (test) q.set('test', '1');
      const r = await fetch(`${SITE}/api/${API[t]}?${q}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`http ${r.status}`);
      const body = await r.json();
      const got = {
        list: Array.isArray(body[API[t]]) ? body[API[t]] : [],
        // (the animations are filtered by the situation they're for)
        cats: t === 'an' ? (Array.isArray(body.slots) ? body.slots.map((x) => ({ id: x.id, name: slotName(x.id), count: x.count })) : []) : Array.isArray(body.categories) ? body.categories : [],
        votes: body.votes !== false,
      };
      data[t] = got; // (kept, even if she has gone to the other tab meanwhile)
      if (n !== asked) return;
      skins = got.list;
      cats = got.cats;
      votes = got.votes;
      if (category && !cats.some((c) => c.id === category)) category = '';
      render();
      resync();
    } catch (e) {
      if (n !== asked) return;
      bridge?.log?.(`store: ${e}`);
      skins = null;
      const m = message(tx('error'));
      m.append(document.createElement('br'), button(w.retry, load));
      list.replaceChildren(m);
    }
  }
  // (1.15.0) the tab she picks: its list, kept while she's in the other one; the search and the category start again
  function setTab(t) {
    if (t === tab) return;
    tab = t;
    category = '';
    query = '';
    searchEl.value = '';
    closeDetail();
    asked++; // (a list still coming for the other tab is not shown)
    const d = data[tab];
    skins = d?.list ?? null;
    cats = d?.cats ?? [];
    votes = d?.votes ?? true;
    paintTabs();
    if (skins) render();
    else load();
  }
  // the words and buttons that depend on the tab
  function paintTabs() {
    for (const b of panel.querySelectorAll('[data-tab]')) {
      b.classList.toggle('is-on', b.dataset.tab === tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    }
    const fx = tab === 'fx';
    panel.querySelector('.store__note').textContent = fx ? fxw.note : tab === 'an' ? anw.note : w.note;
    submit.replaceChildren(`${fx ? fxw.create : tab === 'an' ? anw.create : w.submit} `, CapriIcons.el('external', 14));
    refreshBtn.hidden = tab !== 'skins'; // (refreshing is for her skins)
  }
  // (1.15.0) the effects are moved on screen only while the store is open, and only the ones in view
  function animate(on) {
    clearInterval(ticker);
    ticker = on && !reduced() ? setInterval(drawFx, 100) : 0;
  }
  // (1.13.1) a skin she already has whose «1 mano / 2 manos» was changed since: its entry is saved again (quietly)
  function resync() {
    if (tab !== 'skins') return;
    for (const e of mine()) {
      const s = skins?.find((x) => x.id === e.id);
      if (s && ((s.own2 === true) !== (e.own2 === true) || (s.sha256 && s.sha256 !== e.sha256))) { // (1.13.11) or its drawing was replaced since (the digest is kept now)
         try { bridge.skinAdd(JSON.stringify(s)); } catch {} }
    }
  }
  // (1.13.1) pull down at the top of the list: it loads again
  // (1.16, Emma: «que en la tienda se baje el contenido cuando deslizo para recargar… más juice») now the list follows the
  // finger (with resistance), a bolt charges in a plate above it, and past 72 px a release reloads this tab with the same
  // load() as before, then the list springs back and the new cards glitch in. Only starts at the very top and only for a
  // drag down, so normal scrolling and taps are left alone.
  {
    const still = () => reduced() || document.documentElement.dataset.motion === 'off'; // (1.16) her animations off / ultra ligero too
    const GO = 72; // px of pull (on screen) that counts as a release
    const MAX = 120; // the list never moves further than this
    const K = 0.45; // resistance: the list moves 45% of the finger
    const pull = panel.querySelector('.store__pull');
    const plate = pull.querySelector('.store__pull-in');
    const bolt = pull.querySelector('.store__bolt-on');
    const txt = pull.querySelector('.store__pull-txt');
    let x0 = 0, y0 = -1, dist = 0, on = false, armed = false, reloading = false, timer = 0, glitchTimer = 0;

    // the list and the plate follow the finger (transform only), the bolt is charged by the clip-path from below.
    // With «reducir movimiento» nothing moves: the text and the bolt still show, and the reload runs.
    const paint = (v) => {
      dist = v;
      if (!still()) {
        list.style.transform = v ? `translateY(${v}px)` : '';
        plate.style.transform = `translateY(${v - GO}px)`;
      }
      bolt.style.clipPath = `inset(${(1 - Math.min(1, v / GO)) * 100}% 0 0 0)`;
    };
    // the spring back (or the hold, while it reloads): a transition, then the classes go
    const spring = (to) => {
      list.classList.add('is-spring');
      plate.classList.add('is-spring');
      paint(to);
      clearTimeout(timer);
      timer = setTimeout(() => {
        list.classList.remove('is-spring');
        plate.classList.remove('is-spring');
        if (!to) pull.classList.remove('is-on', 'is-loading');
      }, 380);
    };
    // the freshly drawn cards come in one after the other (the first ten)
    const glitch = () => {
      if (still() || document.documentElement.dataset.lite) return; // (modo ligero: no stagger)
      const cards = list.querySelectorAll('.store__card');
      for (let i = 0; i < cards.length && i < 10; i++) cards[i].style.setProperty('--i', i);
      list.classList.add('is-glitch-in');
      clearTimeout(glitchTimer);
      glitchTimer = setTimeout(() => list.classList.remove('is-glitch-in'), 700);
    };
    const onStart = (ev) => {
      if (reloading || ev.touches.length > 1 || list.scrollTop > 0) return;
      x0 = ev.touches[0].clientX;
      y0 = ev.touches[0].clientY;
      on = false;
      armed = false;
      // (a move listener that can stop the page from bouncing: only for a touch that starts at the top)
      list.addEventListener('touchmove', onMove, { passive: false });
    };
    function onMove(ev) {
      if (y0 < 0) return;
      const dy = ev.touches[0].clientY - y0;
      const dx = ev.touches[0].clientX - x0;
      if (!on) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return; // a small move: still a tap or a scroll
        if (dy <= 0 || Math.abs(dx) > dy || list.scrollTop > 0) { y0 = -1; return; } // up, sideways or scrolled: not ours
        on = true;
        clearTimeout(timer);
        list.classList.remove('is-spring');
        plate.classList.remove('is-spring');
        pull.style.top = `${list.offsetTop}px`;
        pull.classList.add('is-on');
        txt.textContent = w.pull;
      }
      if (ev.cancelable) ev.preventDefault(); // (we are pulling: the page must not bounce under it)
      const v = Math.min(MAX, Math.max(0, dy) * K);
      paint(v);
      const now = v >= GO;
      if (now !== armed) {
        armed = now;
        if (now) navigator.vibrate?.(12); // (the bolt is charged: a short buzz, where the phone has one)
        txt.textContent = now ? w.release : w.pull;
      }
    }
    async function onEnd(ev) {
      list.removeEventListener('touchmove', onMove);
      y0 = -1;
      if (!on) return;
      const go = ev.type === 'touchend' && dist >= GO && !reloading;
      on = false;
      armed = false;
      if (!go) return spring(0); // below the line (or cancelled): back to the top
      reloading = true;
      navigator.vibrate?.(12); // (on release too)
      pull.classList.add('is-loading');
      txt.textContent = w.reloading;
      spring(GO); // (the list waits where the bolt is charged)
      skins = null; // (as before: the tab's list is drawn again, from the server)
      try { await load(); } catch (e) { bridge?.log?.(`store pull: ${e}`); }
      reloading = false;
      spring(0);
      glitch();
    }
    list.addEventListener('touchstart', onStart, { passive: true });
    list.addEventListener('touchend', onEnd, { passive: true });
    list.addEventListener('touchcancel', onEnd, { passive: true });
  }
  function message(text) {
    const p = document.createElement('p');
    p.className = 'store__msg';
    p.textContent = text;
    return p;
  }

  const shown = () => {
    const q = query.trim().toLowerCase();
    const out = skins.filter((s) => (!category || (tab === 'an' ? s.slot : (s.category || 'otros')) === category)
      && (!q || `${s.name} ${s.author}`.toLowerCase().includes(q)));
    return out.sort((a, b) => (sort === 'top'
      ? (b.hearts || 0) - (a.hearts || 0) || String(b.added).localeCompare(String(a.added))
      : String(b.added).localeCompare(String(a.added)) || (b.hearts || 0) - (a.hearts || 0)));
  };

  function render() {
    for (const b of panel.querySelectorAll('[data-sort]')) {
      b.classList.toggle('is-on', b.dataset.sort === sort);
      b.setAttribute('aria-selected', String(b.dataset.sort === sort));
    }
    if (!skins) return;
    // the categories: "All" and the ones that have skins
    catsEl.replaceChildren(...[{ id: '', name: w.all, count: skins.length }, ...cats].map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'store__chip';
      b.classList.toggle('is-on', category === c.id);
      b.textContent = c.name;
      const n = document.createElement('small');
      n.textContent = c.count;
      b.append(n);
      b.addEventListener('click', () => { category = c.id; render(); list.scrollTop = 0; });
      return b;
    }));
    catsEl.hidden = cats.length < 2; // (one category alone is no filter)
    if (!skins.length) return list.replaceChildren(message(tx('empty')));
    const items = shown();
    if (!items.length) return list.replaceChildren(message(tx('noneHere')));
    const have = new Set(mine().map((e) => e.id));
    const wearing = wornNow();
    list.replaceChildren(...items.map((s) => card(s, have.has(s.id), wearing === `c-${s.id}`)));
    if (open1) showDetail(open1);
  }

  // the tag: a pen for a skin drawn by hand, a sparkle for one made with AI (a line icon, then its word)
  const howText = (s) => [CapriIcons.el(s.method === 'mano' ? 'edit' : 'sparkle', 12), ` ${s.method === 'mano' ? w.mano : w.ia}`];
  // what she has on now, in the tab's own terms: her outfit, or her effect
  const wornNow = () => (tab === 'fx' ? closet?.look?.().fx : tab === 'an' ? null : closet?.look?.().outfit);
  const catName = (s) => (tab === 'an' ? slotName(s.slot) : cats.find((c) => c.id === (s.category || 'otros'))?.name || '');

  function heartButton(s, big = false) {
    const heart = document.createElement('button');
    heart.type = 'button';
    heart.className = big ? 'store__heart is-big' : 'store__heart';
    const paint = () => {
      heart.classList.toggle('is-on', !!s.mine);
      heart.classList.toggle('is-off', !votes);
      heart.replaceChildren(CapriIcons.el('heart', 14, { fill: !!s.mine }), ` ${s.hearts || 0}`);
      heart.setAttribute('aria-label', `${s.hearts || 0} ${w.hearts}`);
      heart.setAttribute('aria-pressed', String(!!s.mine));
    };
    paint();
    heart.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      if (!votes || !device) return toast(w.heartsOff);
      if (heart.disabled) return;
      const on = !s.mine;
      s.mine = on; // (at once; set right by the answer)
      s.hearts = Math.max(0, (s.hearts || 0) + (on ? 1 : -1));
      paint();
      heart.classList.remove('is-pop');
      void heart.offsetWidth;
      if (on) heart.classList.add('is-pop');
      heart.disabled = true;
      try {
        const r = await fetch(`${SITE}/api/skins/heart`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, device, on }) });
        if (!r.ok) throw new Error(`http ${r.status}`);
        const out = await r.json();
        s.hearts = out.hearts;
        s.mine = out.mine;
      } catch (e) {
        bridge?.log?.(`store heart: ${e}`);
        s.mine = !on;
        s.hearts = Math.max(0, (s.hearts || 0) + (on ? -1 : 1));
        toast(w.heartFail);
      }
      heart.disabled = false;
      render(); // (its place in "most loved", and its count everywhere)
    });
    return heart;
  }

  function actions(s, added, worn) {
    const row = document.createElement('div');
    row.className = 'store__actions';
    if (busy.has(s.id)) row.append(button(w.adding, null, true, 'is-main'));
    else if (!added) row.append(button(w.add, () => add(s), false, 'is-main'));
    else {
      if (tab === 'an') row.append(withIcon(button(w.mine, null, true), 'check')); // (she does it on her own: nothing to put on)
      else row.append(worn ? withIcon(button(w.worn, null, true), 'check') : button(w.wear, () => wear(s), false, 'is-main'));
      row.append(button(w.drop, () => drop(s)));
    }
    return row;
  }

  // (1.13.1) The phone can't read pixels of a picture from another site, so the canvas can't draw her other arm
  // for a store picture that does not carry it: a second copy of the picture, mirrored and cut to the arm, goes behind it.
  function figure(pic, big) {
    const fig = document.createElement('div');
    fig.className = `store__fig${big ? ' is-big' : ''}`;
    fig.append(pic);
    return fig;
  }
  function otherArm(pic) {
    const fig = pic.parentElement;
    if (!fig || fig.querySelector('.store__arm')) return;
    const arm = document.createElement('img');
    arm.className = 'store__arm';
    arm.alt = '';
    arm.src = pic.src;
    fig.insertBefore(arm, pic);
  }

  // (1.15.0) an effect's picture: its own recipe, drawn as it moves. Only the ones in view are drawn, ten times a second;
  // with «reducir movimiento» it's one still picture
  const reduced = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const views = new Map(); // canvas → { fx, st, on }
  const seen = new IntersectionObserver((ents) => {
    for (const e of ents) { const v = views.get(e.target) || strips.get(e.target); if (v) v.on = e.isIntersecting; }
  });
  let ticker = 0;
  function drawFx() {
    for (const [c, v] of strips) {
      if (!c.isConnected) { strips.delete(c); seen.unobserve(c); continue; }
      if (v.on && v.img.complete && v.img.naturalWidth) v.paint();
    }
    for (const [c, v] of views) {
      if (!c.isConnected) { views.delete(c); seen.unobserve(c); continue; } // (a picture that's gone)
      if (!v.on) continue;
      const g = c.getContext('2d');
      v.fx.step(v.st, 0.1, c.width, c.height);
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      v.fx.draw(g, v.st, c.width, c.height);
      g.restore();
    }
  }
  function fxCanvas(s, big) {
    const c = document.createElement('canvas');
    c.className = big ? 'store__fxbig' : 'store__fxpic';
    c.width = 240;
    c.height = big ? 240 : 330;
    c.setAttribute('aria-hidden', 'true');
    if (reduced()) { drawRecipe(c, s.spec); return c; }
    const fx = makeFx(s.spec);
    const st = fx.init(c.width, c.height);
    for (let i = 0; i < 12; i++) fx.step(st, 0.09, c.width, c.height);
    views.set(c, { fx, st, on: true });
    seen.observe(c);
    return c;
  }

  // (1.17) an animation's picture: its strip, cel by cel, at its own speed (the same ten-a-second ticker as the effects; still with «reducir movimiento»)
  const strips = new Map(); // canvas → { img, s, on }
  function anCanvas(s, big) {
    const c = document.createElement('canvas');
    c.className = big ? 'store__fxbig' : 'store__fxpic';
    c.width = s.w;
    c.height = s.h;
    c.setAttribute('aria-hidden', 'true');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = s.image;
    const v = { img, s, on: true };
    const paint = () => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); const k = reduced() ? 0 : Math.floor((Date.now() / 1000) * Math.min(10, s.fps)) % s.n; g.drawImage(img, k * s.w, 0, s.w, s.h, 0, 0, s.w, s.h); };
    img.onload = paint;
    v.paint = paint;
    strips.set(c, v);
    seen.observe(c);
    return c;
  }
  function card(s, added, worn) {
    const el = document.createElement('article');
    el.className = 'store__card';
    el.classList.toggle('is-mine', added);
    el.tabIndex = 0;
    const pic = document.createElement('img');
    pic.className = 'store__pic';
    pic.alt = '';
    pic.width = 120;
    pic.height = 210;
    pic.loading = 'lazy'; // (only the ones you scroll to)
    pic.decoding = 'async';
    pic.crossOrigin = 'anonymous';
    pic.addEventListener('error', () => {
      if (pic.crossOrigin) { const original = pic.src; pic.removeAttribute('crossorigin'); pic.src = original; }
    });
    pic.addEventListener('load', () => {
      if (pic.dataset.complete === '1') return;
      try {
        const image = bothArms(pic);
        if (image !== pic && image.toDataURL) {
          pic.dataset.complete = '1';
          pic.src = image.toDataURL('image/png');
        }
      } catch { if (!s.own2) otherArm(pic); }
    });
    if (tab === 'skins') pic.src = s.preview;
    const frame = document.createElement('div');
    frame.className = 'store__frame';
    frame.append(tab === 'fx' ? fxCanvas(s, false) : tab === 'an' ? anCanvas(s, false) : figure(pic, false));
    if (added) {
      const tag = document.createElement('span');
      tag.className = 'store__tag';
      tag.replaceChildren(CapriIcons.el('check', 14), ...(worn ? [` ${w.worn}`] : []));
      frame.append(tag);
    }
    const name = document.createElement('h3');
    name.className = 'store__name';
    name.textContent = textIn(s.name, lang) || s.id;
    const by = document.createElement('p');
    by.className = 'store__by';
    by.textContent = `${w.by} ${s.author || '?'}`;
    const how = document.createElement('span');
    how.className = `store__how is-${s.method === 'mano' ? 'mano' : 'ia'}`;
    how.replaceChildren(...howText(s));
    const foot = document.createElement('div');
    foot.className = 'store__foot';
    foot.append(...(tab === 'skins' ? [how] : []), heartButton(s)); // (an effect has no «1 mano / 2 manos»)
    const kind = document.createElement('p');
    kind.className = 'store__kind';
    kind.textContent = catName(s);
    el.append(frame, name, by, ...(kind.textContent ? [kind] : []), foot, actions(s, added, worn));
    el.addEventListener('click', (ev) => { if (!ev.target.closest('button')) showDetail(s); });
    return el;
  }

  // a skin, big: its preview, who drew it and how, its hearts and what you can do with it
  function showDetail(s) {
    open1 = s;
    const have = new Set(mine().map((e) => e.id));
    const added = have.has(s.id);
    const worn = wornNow() === `c-${s.id}`;
    const pic = document.createElement('img');
    pic.className = 'store__big';
    pic.alt = '';
    pic.crossOrigin = 'anonymous';
    pic.addEventListener('error', () => {
      if (pic.crossOrigin) { const original = pic.src; pic.removeAttribute('crossorigin'); pic.src = original; }
    });
    pic.addEventListener('load', () => {
      if (pic.dataset.complete === '1') return;
      try {
        const image = bothArms(pic);
        if (image !== pic && image.toDataURL) {
          pic.dataset.complete = '1';
          pic.src = image.toDataURL('image/png');
        }
      } catch { if (!s.own2) otherArm(pic); }
    });
    if (tab === 'skins') pic.src = s.preview;
    const info = document.createElement('div');
    info.className = 'store__info';
    const name = document.createElement('h3');
    name.className = 'store__name is-big';
    name.textContent = textIn(s.name, lang) || s.id;
    const by = document.createElement('p');
    by.className = 'store__by';
    by.textContent = `${w.by} ${s.author || '?'}`;
    const tags = document.createElement('div');
    tags.className = 'store__tags';
    const how = document.createElement('span');
    how.className = `store__how is-${s.method === 'mano' ? 'mano' : 'ia'}`;
    how.replaceChildren(...howText(s));
    if (tab === 'skins') tags.append(how);
    if (catName(s)) {
      const c = document.createElement('span');
      c.className = 'store__how is-cat';
      c.textContent = catName(s);
      tags.append(c);
    }
    info.append(name, by, tags);
    if (s.desc) {
      const d = document.createElement('p');
      d.className = 'store__desc';
      d.textContent = textIn(s.desc, lang);
      info.append(d);
    }
    if (failed.has(s.id)) {
      const f = document.createElement('p');
      f.className = 'store__fail';
      f.textContent = w.failed;
      info.append(f);
    }
    const row = actions(s, added, worn);
    row.prepend(heartButton(s, true));
    info.append(row);
    const back = button(`‹ ${w.back}`, closeDetail, false, 'store__back');
    detail.replaceChildren(back, tab === 'fx' ? fxCanvas(s, true) : tab === 'an' ? anCanvas(s, true) : figure(pic, true), info);
    sheet.hidden = false;
  }
  function closeDetail() {
    open1 = null;
    sheet.hidden = true;
  }

  function withIcon(b, name) {
    b.prepend(CapriIcons.el(name, 14), ' ');
    return b;
  }
  function button(label, click, disabled = false, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `store__btn ${cls}`.trim();
    b.textContent = label;
    b.disabled = disabled;
    if (click) b.addEventListener('click', (ev) => { ev.stopPropagation(); click(); });
    return b;
  }

  // the app downloads it (and checks it); it answers here
  const waiting = new Map();
  window.__capriSkinDone = (id, error) => {
    waiting.get(id)?.(error || null);
    waiting.delete(id);
  };
  // (1.15.0) the same for an effect
  window.__capriFxDone = (id, error) => {
    waitingFx.get(id)?.(error || null);
    waitingFx.delete(id);
  };
  window.__capriAnimDone = (id, error) => {
    waitingAn.get(id)?.(error || null);
    waitingAn.delete(id);
  };
  async function add(s) {
    const fx = tab === 'fx';
    const an = tab === 'an';
    busy.add(s.id);
    failed.delete(s.id);
    render();
    const error = await new Promise((resolve) => {
      (an ? waitingAn : fx ? waitingFx : waiting).set(s.id, resolve);
      try { if (an) bridge.animAdd(JSON.stringify(s)); else if (fx) bridge.fxAdd(JSON.stringify(s)); else bridge.skinAdd(JSON.stringify(s)); } catch (e) { resolve(String(e)); }
    });
    busy.delete(s.id);
    if (error) {
      bridge?.log?.(`store add ${s.id}: ${error}`);
      failed.add(s.id);
      toast(w.failed);
    } else {
      await closet?.refresh?.(); // (the wardrobe reads its list again)
      toast(`✓ ${tx('added')}`);
    }
    render();
  }
  function wear(s) {
    closet?.wear(tab === 'fx' ? { fx: `c-${s.id}` } : { outfit: `c-${s.id}` });
    render();
  }
  async function drop(s) {
    try { if (tab === 'an') bridge.animDrop(s.id); else if (tab === 'fx') bridge.fxDrop(s.id); else bridge.skinDrop(s.id); } catch {}
    await closet?.refresh?.();
    render();
  }

  // Android's back: the detail first, then the store
  const back = () => {
    if (!sheet.hidden) return closeDetail(), true;
    if (!panel.hidden) return close(), true;
    return false;
  };
  return { opener, open, close, back, get isOpen() { return !panel.hidden; } };
}
