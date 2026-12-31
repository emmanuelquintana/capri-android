import { musicLink } from './music-link.js';
import './icons.js'; // line icons for the buttons (icons.js)
// Shared by Android's music page and the desktop panel. The host owns the library and playback.
export const GUIDE = {
  es: ['Cómo conectar Spotify', '1. Entra al panel de Spotify for Developers y crea una app.', '2. En Redirect URIs agrega esta dirección y guarda los cambios.', '3. Copia el Client ID de tu app, pégalo abajo y autoriza a Capri.', 'Abrir panel de Spotify', 'Copiar dirección', 'Copiada', 'Tu cuenta necesita Spotify Premium. En modo de desarrollo, agrega las cuentas de prueba en Users and Access. Abre Spotify en el dispositivo donde quieres escuchar.'],
  en: ['How to connect Spotify', '1. Open the Spotify for Developers dashboard and create an app.', '2. Add this address under Redirect URIs and save.', '3. Copy your app’s Client ID, paste it below and authorize Capri.', 'Open Spotify dashboard', 'Copy address', 'Copied', 'You need Spotify Premium. In development mode, add test accounts under Users and Access. Open Spotify on your playback device.'],
  fr: ['Connecter Spotify', '1. Crée une application dans le tableau de bord Spotify for Developers.', '2. Ajoute cette adresse dans Redirect URIs et enregistre.', '3. Copie le Client ID, colle-le ci-dessous et autorise Capri.', 'Ouvrir le tableau de bord', 'Copier l’adresse', 'Copiée', 'Il faut Spotify Premium. En mode développement, ajoute les comptes de test dans Users and Access. Ouvre Spotify sur ton appareil.'],
  pt: ['Como conectar o Spotify', '1. Abra o painel Spotify for Developers e crie um app.', '2. Adicione este endereço em Redirect URIs e salve.', '3. Copie o Client ID do app, cole abaixo e autorize a Capri.', 'Abrir painel do Spotify', 'Copiar endereço', 'Copiado', 'É necessário Spotify Premium. No modo de desenvolvimento, adicione as contas de teste em Users and Access. Abra o Spotify no dispositivo de reprodução.'],
  ru: ['Как подключить Spotify', '1. Открой панель Spotify for Developers и создай приложение.', '2. Добавь этот адрес в Redirect URIs и сохрани.', '3. Скопируй Client ID, вставь ниже и разреши доступ Capri.', 'Открыть панель Spotify', 'Копировать адрес', 'Скопировано', 'Нужен Spotify Premium. В режиме разработки добавь тестовые аккаунты в Users and Access. Открой Spotify на устройстве воспроизведения.'],
  vi: ['Kết nối Spotify', '1. Mở bảng Spotify for Developers và tạo ứng dụng.', '2. Thêm địa chỉ này vào Redirect URIs và lưu.', '3. Sao chép Client ID, dán bên dưới và cấp quyền cho Capri.', 'Mở bảng Spotify', 'Sao chép địa chỉ', 'Đã sao chép', 'Cần Spotify Premium. Trong chế độ phát triển, thêm tài khoản thử nghiệm ở Users and Access. Mở Spotify trên thiết bị phát.'],
  ja: ['Spotify の接続方法', '1. Spotify for Developers のダッシュボードでアプリを作成します。', '2. Redirect URIs にこのアドレスを追加して保存します。', '3. Client ID をコピーして下に貼り付け、Capri を認証します。', 'Spotify ダッシュボードを開く', 'アドレスをコピー', 'コピーしました', 'Spotify Premium が必要です。開発モードでは Users and Access にテスト用アカウントを追加し、再生デバイスで Spotify を開いてください。'],
  de: ['Spotify verbinden', '1. Öffne das Spotify-for-Developers-Dashboard und erstelle eine App.', '2. Füge diese Adresse unter Redirect URIs hinzu und speichere.', '3. Kopiere die Client-ID, füge sie unten ein und autorisiere Capri.', 'Spotify-Dashboard öffnen', 'Adresse kopieren', 'Kopiert', 'Spotify Premium ist erforderlich. Füge im Entwicklungsmodus Testkonten unter Users and Access hinzu. Öffne Spotify auf dem Wiedergabegerät.'],
  it: ['Come collegare Spotify', '1. Apri la dashboard Spotify for Developers e crea un’app.', '2. Aggiungi questo indirizzo in Redirect URIs e salva.', '3. Copia il Client ID, incollalo qui sotto e autorizza Capri.', 'Apri dashboard Spotify', 'Copia indirizzo', 'Copiato', 'Serve Spotify Premium. In modalità sviluppo aggiungi gli account di prova in Users and Access. Apri Spotify sul dispositivo di riproduzione.'],
};
const KEYS = ['title', 'local', 'add', 'find', 'search', 'previous', 'rewind', 'pause', 'resume', 'next', 'stop',
  'remove', 'empty', 'none', 'connect', 'disconnect', 'client', 'authorize', 'spotifyHow', 'other', 'settings', 'noSettings',
  'playing', 'error', 'premium', 'device', 'rate', 'external'];
const WORDS = {
  es: ['Música', 'Música local', 'Añadir archivos', 'Canción o artista', 'Buscar', 'Anterior', '−10 s', 'Pausa', 'Continuar', 'Siguiente', 'Detener',
    'Quitar de la lista', 'Añade tus archivos de música para empezar.', 'No encontré canciones.', 'Conectar Spotify', 'Desconectar', 'Spotify Client ID',
    'Autoriza la conexión en tu navegador y vuelve a Capri.', 'Usa una cuenta Premium y un dispositivo Spotify Connect activo.', 'Buscar en otros servicios',
    'Buscar en ajustes', 'No hay ajustes que coincidan.', 'Sonando', 'No se pudo completar la acción.', 'Spotify requiere Premium y una cuenta autorizada para esta app.',
    'Abre Spotify y reproduce algo en el dispositivo que quieres controlar.', 'Spotify limitó las peticiones. Inténtalo en un momento.', 'Abrir'],
  en: ['Music', 'Local music', 'Add files', 'Song or artist', 'Search', 'Previous', '−10 s', 'Pause', 'Resume', 'Next', 'Stop',
    'Remove from library', 'Add your music files to get started.', 'No matching tracks.', 'Connect Spotify', 'Disconnect', 'Spotify Client ID',
    'Authorize in your browser and return to Capri.', 'Use a Premium account and an active Spotify Connect device.', 'Search other services',
    'Search settings', 'No matching settings.', 'Now playing', 'Could not complete the action.', 'Spotify requires Premium and an account authorized for this app.',
    'Open Spotify and play something on the device you want to control.', 'Spotify limited requests. Try again in a moment.', 'Open'],
  fr: ['Musique', 'Musique locale', 'Ajouter des fichiers', 'Titre ou artiste', 'Chercher', 'Précédent', '−10 s', 'Pause', 'Reprendre', 'Suivant', 'Arrêter',
    'Retirer de la liste', 'Ajoute tes fichiers musicaux.', 'Aucun morceau trouvé.', 'Connecter Spotify', 'Déconnecter', 'Identifiant client Spotify',
    'Autorise la connexion dans ton navigateur puis reviens à Capri.', 'Utilise un compte Premium et un appareil Spotify Connect actif.', 'Chercher sur d’autres services',
    'Rechercher dans les réglages', 'Aucun réglage correspondant.', 'En cours', 'Action impossible.', 'Spotify requiert Premium et un compte autorisé pour cette application.',
    'Ouvre Spotify et lance la lecture sur l’appareil à contrôler.', 'Spotify limite les requêtes. Réessaie dans un instant.', 'Ouvrir'],
  pt: ['Música', 'Música local', 'Adicionar arquivos', 'Música ou artista', 'Buscar', 'Anterior', '−10 s', 'Pausar', 'Continuar', 'Próxima', 'Parar',
    'Remover da lista', 'Adicione seus arquivos de música.', 'Nenhuma faixa encontrada.', 'Conectar Spotify', 'Desconectar', 'ID do cliente Spotify',
    'Autorize no navegador e volte para a Capri.', 'Use uma conta Premium e um dispositivo Spotify Connect ativo.', 'Buscar em outros serviços',
    'Buscar nos ajustes', 'Nenhum ajuste encontrado.', 'Tocando', 'Não foi possível concluir a ação.', 'O Spotify exige Premium e uma conta autorizada no app.',
    'Abra o Spotify e toque algo no dispositivo que quer controlar.', 'O Spotify limitou as solicitações. Tente logo mais.', 'Abrir'],
  ru: ['Музыка', 'Локальная музыка', 'Добавить файлы', 'Песня или исполнитель', 'Найти', 'Предыдущий', '−10 с', 'Пауза', 'Продолжить', 'Следующий', 'Стоп',
    'Убрать из списка', 'Добавь музыкальные файлы.', 'Треки не найдены.', 'Подключить Spotify', 'Отключить', 'Client ID Spotify',
    'Подтверди вход в браузере и вернись в Capri.', 'Нужен Premium и активное устройство Spotify Connect.', 'Поиск в других сервисах',
    'Поиск в настройках', 'Настройки не найдены.', 'Сейчас играет', 'Не удалось выполнить действие.', 'Spotify требует Premium и разрешённый для приложения аккаунт.',
    'Открой Spotify и запусти музыку на нужном устройстве.', 'Spotify ограничил запросы. Повтори через минуту.', 'Открыть'],
  vi: ['Nhạc', 'Nhạc cục bộ', 'Thêm tệp', 'Bài hát hoặc nghệ sĩ', 'Tìm', 'Bài trước', '−10 giây', 'Tạm dừng', 'Tiếp tục', 'Bài sau', 'Dừng',
    'Xóa khỏi danh sách', 'Thêm tệp nhạc để bắt đầu.', 'Không tìm thấy bài hát.', 'Kết nối Spotify', 'Ngắt kết nối', 'Client ID Spotify',
    'Xác thực trong trình duyệt rồi quay lại Capri.', 'Dùng Premium và một thiết bị Spotify Connect đang hoạt động.', 'Tìm trong dịch vụ khác',
    'Tìm cài đặt', 'Không có cài đặt phù hợp.', 'Đang phát', 'Không thể hoàn tất thao tác.', 'Spotify yêu cầu Premium và tài khoản được cấp phép cho ứng dụng.',
    'Mở Spotify và phát nhạc trên thiết bị muốn điều khiển.', 'Spotify đã giới hạn yêu cầu. Thử lại sau.', 'Mở'],
  ja: ['音楽', 'ローカル音楽', 'ファイルを追加', '曲名またはアーティスト', '検索', '前へ', '−10 秒', '一時停止', '再開', '次へ', '停止',
    'リストから削除', '音楽ファイルを追加してください。', '曲が見つかりません。', 'Spotify に接続', '接続を解除', 'Spotify Client ID',
    'ブラウザーで認証して Capri に戻ってください。', 'Premium とアクティブな Spotify Connect デバイスが必要です。', '他のサービスで検索',
    '設定を検索', '一致する設定がありません。', '再生中', '操作を完了できませんでした。', 'Premium とこのアプリで許可されたアカウントが必要です。',
    'Spotify を開き、操作したいデバイスで音楽を再生してください。', 'Spotify のリクエスト制限に達しました。少し待って再試行してください。', '開く'],
  de: ['Musik', 'Lokale Musik', 'Dateien hinzufügen', 'Titel oder Interpret', 'Suchen', 'Zurück', '−10 s', 'Pause', 'Fortsetzen', 'Weiter', 'Stopp',
    'Aus der Bibliothek entfernen', 'Füge Musikdateien hinzu.', 'Keine Titel gefunden.', 'Spotify verbinden', 'Verbindung trennen', 'Spotify Client-ID',
    'Bestätige die Verbindung im Browser und kehre zu Capri zurück.', 'Du brauchst Premium und ein aktives Spotify-Connect-Gerät.', 'In anderen Diensten suchen',
    'Einstellungen suchen', 'Keine passenden Einstellungen.', 'Läuft gerade', 'Die Aktion konnte nicht abgeschlossen werden.', 'Spotify erfordert Premium und ein für die App freigegebenes Konto.',
    'Öffne Spotify und starte die Wiedergabe auf dem gewünschten Gerät.', 'Spotify hat Anfragen begrenzt. Versuche es gleich erneut.', 'Öffnen'],
  it: ['Musica', 'Musica locale', 'Aggiungi file', 'Brano o artista', 'Cerca', 'Precedente', '−10 s', 'Pausa', 'Riprendi', 'Successivo', 'Ferma',
    'Rimuovi dalla libreria', 'Aggiungi i tuoi file musicali.', 'Nessun brano trovato.', 'Collega Spotify', 'Scollega', 'ID client Spotify',
    'Autorizza nel browser e torna a Capri.', 'Servono un account Premium e un dispositivo Spotify Connect attivo.', 'Cerca in altri servizi',
    'Cerca nelle impostazioni', 'Nessuna impostazione corrispondente.', 'In riproduzione', 'Impossibile completare l’azione.', 'Spotify richiede Premium e un account autorizzato per questa app.',
    'Apri Spotify e avvia la riproduzione sul dispositivo che vuoi controllare.', 'Spotify ha limitato le richieste. Riprova tra poco.', 'Apri'],
};
const BUTTONS = {
  es: ['Aceptar', 'Cancelar'], en: ['OK', 'Cancel'], fr: ['OK', 'Annuler'], pt: ['OK', 'Cancelar'], ru: ['ОК', 'Отмена'],
  vi: ['OK', 'Hủy'], ja: ['OK', 'キャンセル'], de: ['OK', 'Abbrechen'], it: ['OK', 'Annulla'],
};
const EXTRA = {
 "devicesTitle": {"es": "Reproducir en…", "en": "Play on…", "fr": "Lire sur…", "pt": "Reproduzir em…", "ru": "Играть на…", "vi": "Phát trên…", "ja": "再生するデバイス", "de": "Abspielen auf …", "it": "Riproduci su…"},
 "thisDevice": {"es": "Este dispositivo", "en": "This device", "fr": "Cet appareil", "pt": "Este aparelho", "ru": "Это устройство", "vi": "Thiết bị này", "ja": "この端末", "de": "Dieses Gerät", "it": "Questo dispositivo"},
 "noDevices": {"es": "No veo dispositivos. Abre Spotify en uno y vuelve a intentar.", "en": "No devices found. Open Spotify on one and try again.", "fr": "Aucun appareil. Ouvre Spotify sur l’un d’eux et réessaie.", "pt": "Nenhum aparelho. Abra o Spotify em um e tente de novo.", "ru": "Устройств нет. Открой Spotify на одном и попробуй снова.", "vi": "Không thấy thiết bị. Mở Spotify trên một thiết bị rồi thử lại.", "ja": "デバイスが見つかりません。Spotifyを開いてもう一度お試しください。", "de": "Keine Geräte gefunden. Öffne Spotify auf einem und versuche es erneut.", "it": "Nessun dispositivo. Apri Spotify su uno e riprova."},
 "playAll": {"es": "Reproducir", "en": "Play", "fr": "Lire", "pt": "Reproduzir", "ru": "Играть", "vi": "Phát", "ja": "再生", "de": "Abspielen", "it": "Riproduci"},
 "back": {"es": "Volver", "en": "Back", "fr": "Retour", "pt": "Voltar", "ru": "Назад", "vi": "Quay lại", "ja": "戻る", "de": "Zurück", "it": "Indietro"},
 "songs": {"es": "canciones", "en": "songs", "fr": "titres", "pt": "músicas", "ru": "треков", "vi": "bài", "ja": "曲", "de": "Titel", "it": "brani"},
 "yours": {"es": "Tus listas", "en": "Your playlists", "fr": "Tes listes", "pt": "Suas playlists", "ru": "Твои плейлисты", "vi": "Danh sách của bạn", "ja": "あなたのリスト", "de": "Deine Listen", "it": "Le tue liste"},
 "results": {"es": "Resultados", "en": "Results", "fr": "Résultats", "pt": "Resultados", "ru": "Результаты", "vi": "Kết quả", "ja": "検索結果", "de": "Ergebnisse", "it": "Risultati"},
 "herPlaying": {"es": ["♪ Esta me gusta mucho.", "Sube el volumen, anda.", "Contigo suena mejor.", "¿Bailamos?"], "en": ["♪ I really like this one.", "Turn it up, come on.", "It sounds better with you.", "Shall we dance?"], "fr": ["♪ Celle-ci, je l’adore.", "Monte le son, allez.", "Ça sonne mieux avec toi.", "On danse ?"], "pt": ["♪ Essa eu adoro.", "Aumenta o volume, vai.", "Soa melhor com você.", "Vamos dançar?"], "ru": ["♪ Мне очень нравится эта.", "Сделай погромче.", "С тобой звучит лучше.", "Потанцуем?"], "vi": ["♪ Mình rất thích bài này.", "Mở to lên nào.", "Có bạn nghe hay hơn.", "Nhảy không?"], "ja": ["♪ これ、大好き。", "もっと音量上げて。", "一緒だともっといい曲。", "踊ろうか?"], "de": ["♪ Das mag ich richtig gern.", "Dreh lauter, na los.", "Mit dir klingt es besser.", "Tanzen wir?"], "it": ["♪ Questa mi piace tanto.", "Alza il volume, dai.", "Con te suona meglio.", "Balliamo?"]},
 "herPaused": {"es": ["Pausa… aquí sigo.", "¿Seguimos cuando quieras?", "Qué silencio."], "en": ["Paused… I’m right here.", "Shall we go on whenever you like?", "So quiet."], "fr": ["Pause… je suis là.", "On continue quand tu veux ?", "Quel silence."], "pt": ["Pausa… estou aqui.", "Seguimos quando quiser?", "Que silêncio."], "ru": ["Пауза… я рядом.", "Продолжим, когда захочешь?", "Как тихо."], "vi": ["Tạm dừng… mình vẫn ở đây.", "Tiếp tục khi bạn muốn nhé?", "Yên ắng quá."], "ja": ["一時停止…ここにいるよ。", "いつでも続けようね。", "静かだね。"], "de": ["Pause… ich bin hier.", "Weiter, wenn du willst?", "So still."], "it": ["In pausa… sono qui.", "Continuiamo quando vuoi?", "Che silenzio."]},
 "setup": {
  "es": "Configurar Spotify",
  "en": "Set up Spotify",
  "fr": "Configurer Spotify",
  "pt": "Configurar o Spotify",
  "ru": "Настроить Spotify",
  "vi": "Thiết lập Spotify",
  "ja": "Spotify を設定",
  "de": "Spotify einrichten",
  "it": "Configura Spotify"
 },
 "setupHow": {
  "es": "Conecta tu cuenta en Ajustes › Reproductor para ver tus listas y tus canciones.",
  "en": "Connect your account in Settings › Player to see your playlists and songs.",
  "fr": "Connecte ton compte dans Réglages › Lecteur pour voir tes listes et tes morceaux.",
  "pt": "Conecte sua conta em Ajustes › Player para ver suas playlists e músicas.",
  "ru": "Подключи аккаунт в Настройки › Плеер, чтобы увидеть плейлисты и треки.",
  "vi": "Kết nối tài khoản trong Cài đặt › Trình phát để xem danh sách và bài hát.",
  "ja": "設定 › プレーヤーでアカウントを接続すると、プレイリストと曲が表示されます。",
  "de": "Verbinde dein Konto unter Einstellungen › Player, um Playlists und Titel zu sehen.",
  "it": "Collega il tuo account in Impostazioni › Lettore per vedere playlist e brani."
 },
 "lists": {
  "es": "Tus listas",
  "en": "Your playlists",
  "fr": "Tes listes",
  "pt": "Suas playlists",
  "ru": "Твои плейлисты",
  "vi": "Danh sách của bạn",
  "ja": "プレイリスト",
  "de": "Deine Playlists",
  "it": "Le tue playlist"
 },
 "library": {
  "es": "Tus canciones",
  "en": "Your songs",
  "fr": "Tes morceaux",
  "pt": "Suas músicas",
  "ru": "Твои треки",
  "vi": "Bài hát của bạn",
  "ja": "お気に入りの曲",
  "de": "Deine Titel",
  "it": "I tuoi brani"
 },
 "relink": {
  "es": "Vuelve a conectar Spotify en Ajustes › Reproductor para ver tus listas.",
  "en": "Reconnect Spotify in Settings › Player to see your playlists.",
  "fr": "Reconnecte Spotify dans Réglages › Lecteur pour voir tes listes.",
  "pt": "Reconecte o Spotify em Ajustes › Player para ver suas playlists.",
  "ru": "Подключи Spotify заново в Настройки › Плеер, чтобы увидеть плейлисты.",
  "vi": "Kết nối lại Spotify trong Cài đặt › Trình phát để xem danh sách.",
  "ja": "設定 › プレーヤーで Spotify を再接続すると、プレイリストが表示されます。",
  "de": "Verbinde Spotify unter Einstellungen › Player erneut, um Playlists zu sehen.",
  "it": "Ricollega Spotify in Impostazioni › Lettore per vedere le playlist."
 },
 "noLists": {
  "es": "No hay listas todavía.",
  "en": "No playlists yet.",
  "fr": "Pas encore de listes.",
  "pt": "Ainda não há playlists.",
  "ru": "Плейлистов пока нет.",
  "vi": "Chưa có danh sách.",
  "ja": "プレイリストはまだありません。",
  "de": "Noch keine Playlists.",
  "it": "Nessuna playlist per ora."
 },
 "scope": {
  "es": "Spotify necesita un permiso nuevo: vuelve a conectar en Ajustes › Reproductor.",
  "en": "Spotify needs a new permission: reconnect in Settings › Player.",
  "fr": "Spotify demande une nouvelle autorisation : reconnecte-toi dans Réglages › Lecteur.",
  "pt": "O Spotify precisa de uma nova permissão: reconecte em Ajustes › Player.",
  "ru": "Spotify нужно новое разрешение: подключись заново в Настройки › Плеер.",
  "vi": "Spotify cần quyền mới: kết nối lại trong Cài đặt › Trình phát.",
  "ja": "Spotify に新しい権限が必要です。設定 › プレーヤーで再接続してください。",
  "de": "Spotify braucht eine neue Berechtigung: verbinde dich unter Einstellungen › Player neu.",
  "it": "Spotify richiede un nuovo permesso: ricollega in Impostazioni › Lettore."
 },
 "setupFor": {"es": "Configurar {name}", "en": "Set up {name}", "fr": "Configurer {name}", "pt": "Configurar {name}", "ru": "Настроить {name}", "vi": "Thiết lập {name}", "ja": "{name} を設定", "de": "{name} einrichten", "it": "Configura {name}"},
 "openSettingsBtn": {"es": "Abrir ajustes", "en": "Open settings", "fr": "Ouvrir les réglages", "pt": "Abrir ajustes", "ru": "Открыть настройки", "vi": "Mở cài đặt", "ja": "設定を開く", "de": "Einstellungen öffnen", "it": "Apri impostazioni"},
 "codeLabel": {"es": "Introduce este código en la página:", "en": "Enter this code on the page:", "fr": "Saisis ce code sur la page :", "pt": "Digite este código na página:", "ru": "Введи этот код на странице:", "vi": "Nhập mã này trên trang:", "ja": "ページでこのコードを入力:", "de": "Gib diesen Code auf der Seite ein:", "it": "Inserisci questo codice nella pagina:"},
 "installFor": {"es": "Instala {name} para reproducir", "en": "Install {name} to play", "fr": "Installe {name} pour lire", "pt": "Instale o {name} para tocar", "ru": "Установи {name}, чтобы играть", "vi": "Cài {name} để phát", "ja": "再生するには {name} をインストールしてください", "de": "Installiere {name}, um abzuspielen", "it": "Installa {name} per riprodurre"},
 "allowSee": {"es": "Permite que Capri vea lo que suena", "en": "Allow Capri to see what plays", "fr": "Autorise Capri à voir ce qui joue", "pt": "Permita que a Capri veja o que toca", "ru": "Разреши Capri видеть, что играет", "vi": "Cho phép Capri xem nội dung đang phát", "ja": "Capri が再生中の曲を見られるようにします", "de": "Capri erlauben, zu sehen, was läuft", "it": "Consenti a Capri di vedere cosa suona"},
 "allowBtn": {"es": "Permitir", "en": "Allow", "fr": "Autoriser", "pt": "Permitir", "ru": "Разрешить", "vi": "Cho phép", "ja": "許可", "de": "Erlauben", "it": "Consenti"},
 "searchOpened": {"es": "Búsqueda abierta en {name}", "en": "Search opened in {name}", "fr": "Recherche ouverte dans {name}", "pt": "Busca aberta no {name}", "ru": "Поиск открыт в {name}", "vi": "Đã mở tìm kiếm trong {name}", "ja": "{name} で検索を開きました", "de": "Suche in {name} geöffnet", "it": "Ricerca aperta in {name}"},
 "playHint": {"es": "Reproduce algo en {name} y aparecerá aquí", "en": "Play something in {name} and it appears here", "fr": "Lance un titre dans {name} et il apparaîtra ici", "pt": "Toque algo no {name} e aparece aqui", "ru": "Включи что-нибудь в {name}, и это появится здесь", "vi": "Phát gì đó trong {name} và nó sẽ hiện ở đây", "ja": "{name} で何か再生すると、ここに表示されます", "de": "Spiele etwas in {name} ab, dann erscheint es hier", "it": "Riproduci qualcosa in {name} e apparirà qui"},
 "savedTitle": {"es": "Guardadas en Capri", "en": "Saved in Capri", "fr": "Enregistrées dans Capri", "pt": "Salvas na Capri", "ru": "Сохранено в Capri", "vi": "Đã lưu trong Capri", "ja": "Capri に保存済み", "de": "In Capri gespeichert", "it": "Salvate in Capri"},
 "saveTrack": {"es": "Guardar en Capri", "en": "Save in Capri", "fr": "Enregistrer dans Capri", "pt": "Salvar na Capri", "ru": "Сохранить в Capri", "vi": "Lưu vào Capri", "ja": "Capri に保存", "de": "In Capri speichern", "it": "Salva in Capri"},
 "unsaveTrack": {"es": "Quitar de Capri", "en": "Remove from Capri", "fr": "Retirer de Capri", "pt": "Remover da Capri", "ru": "Убрать из Capri", "vi": "Xóa khỏi Capri", "ja": "Capri から削除", "de": "Aus Capri entfernen", "it": "Rimuovi da Capri"}
};
export const musicWords = (lang) => ({
  ...Object.fromEntries(KEYS.map((key, i) => [key, (WORDS[lang] || WORDS.en)[i]])),
  ...Object.fromEntries(Object.entries(EXTRA).map(([key, text]) => [key, text[lang] || text.en])),
});
export const searchKey = (text) => String(text || '').normalize('NFD').toLowerCase()
  .replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const searchTerms = (text) => {
  const words = searchKey(text).split(' ').filter(Boolean);
  const meaningful = words.filter((word) => !['de', 'by', 'por', 'par', 'von', 'di', 'cua'].includes(word));
  return meaningful.length ? meaningful : words;
};
const create = (tag, text = '', cls = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const clock = (ms) => {
  const sec = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

// the streaming services, in the order of their chips (Spotify has its own ops; the others go through svc-*)
const SERVICE_NAME = { spotify: 'Spotify', tidal: 'Tidal', ytmusic: 'YouTube Music', applemusic: 'Apple Music', amazon: 'Amazon Music' };
const SERVICE_CHIPS = ['spotify', 'tidal', 'ytmusic', 'applemusic', 'amazon'];
export function mountMusic(root, { call, lang, source: initial = 'local', query = '', onSettings }) {
  let source = initial === 'local' || SERVICE_NAME[initial] ? initial : 'local';
  let items = [];
  let collections = { favorites: [], playlists: [] };
  let selectedList = '';
  let streamLists = [];
  let streamList = '';
  const collectionText = {
    es: ['Me gusta', 'Todas', 'Nueva lista', 'Nombre de la lista', 'Renombrar', 'Eliminar lista', 'Añadir a lista', 'Quitar de lista'],
    en: ['Liked', 'All', 'New playlist', 'Playlist name', 'Rename', 'Delete playlist', 'Add to playlist', 'Remove from playlist'],
    fr: ['Favoris', 'Tout', 'Nouvelle liste', 'Nom de la liste', 'Renommer', 'Supprimer la liste', 'Ajouter à la liste', 'Retirer de la liste'],
    pt: ['Curtidas', 'Todas', 'Nova playlist', 'Nome da playlist', 'Renomear', 'Excluir playlist', 'Adicionar à playlist', 'Remover da playlist'],
    de: ['Gefällt mir', 'Alle', 'Neue Playlist', 'Name der Playlist', 'Umbenennen', 'Playlist löschen', 'Zur Playlist hinzufügen', 'Aus Playlist entfernen'],
    it: ['Preferiti', 'Tutti', 'Nuova playlist', 'Nome della playlist', 'Rinomina', 'Elimina playlist', 'Aggiungi alla playlist', 'Rimuovi dalla playlist'],
    ru: ['Нравится', 'Все', 'Новый плейлист', 'Название плейлиста', 'Переименовать', 'Удалить плейлист', 'Добавить в плейлист', 'Убрать из плейлиста'],
    vi: ['Yêu thích', 'Tất cả', 'Danh sách mới', 'Tên danh sách', 'Đổi tên', 'Xóa danh sách', 'Thêm vào danh sách', 'Xóa khỏi danh sách'],
    ja: ['お気に入り', 'すべて', '新しいプレイリスト', 'プレイリスト名', '名前を変更', 'リストを削除', 'リストに追加', 'リストから削除'],
  }[lang] || ['Liked', 'All', 'New playlist', 'Playlist name', 'Rename', 'Delete playlist', 'Add to playlist', 'Remove from playlist'];
  let svcInfo = { connected: false }; // the status of the service you picked (Spotify's, or svc-status's)
  let state = {};
  let stamp = 0; // when `state.position` was true, to keep the line moving between answers
  let ask = 0;
  let busy = false;
  let hasSearched = false;
  const streaming = () => source !== 'local';
  const isSpotify = () => source === 'spotify';
  const svcName = () => SERVICE_NAME[source] || '';
  // tidal and ytmusic have lists; applemusic has only "Saved in Capri"; amazon has none
  const hasLists = () => source === 'spotify' || source === 'tidal' || source === 'ytmusic';
  // Apple Music and Amazon Music need no setup: they are ready once their app is installed
  const serviceReady = () => (source === 'applemusic' || source === 'amazon') ? svcInfo.installed !== false : Boolean(svcInfo.connected);
  // Spotify keeps its own ops; the other services are svc-<op> with their id in `service`
  const svc = (op, args = {}) => (isSpotify() ? call('spotify-' + op, args) : call('svc-' + op, { service: source, ...args }));
  // 1.14.0: local ordering and playback mode are persisted per installation.
  const ORDER_TEXT = {
    es: ['Ordenar', 'Nombre', 'Fecha', 'Artista', 'Ascendente', 'Descendente', 'Aleatorio', 'Repetir: nada', 'Repetir canción', 'Repetir lista'],
    en: ['Sort', 'Name', 'Date', 'Artist', 'Ascending', 'Descending', 'Shuffle', 'Repeat: off', 'Repeat song', 'Repeat list'],
    fr: ['Trier', 'Nom', 'Date', 'Artiste', 'Croissant', 'Décroissant', 'Aléatoire', 'Répéter : rien', 'Répéter le titre', 'Répéter la liste'],
    pt: ['Ordenar', 'Nome', 'Data', 'Artista', 'Crescente', 'Decrescente', 'Aleatório', 'Repetir: nada', 'Repetir música', 'Repetir lista'],
    ru: ['Сортировка', 'Название', 'Дата', 'Исполнитель', 'По возрастанию', 'По убыванию', 'Перемешать', 'Повтор: нет', 'Повтор трека', 'Повтор списка'],
    vi: ['Sắp xếp', 'Tên', 'Ngày', 'Nghệ sĩ', 'Tăng dần', 'Giảm dần', 'Trộn', 'Lặp: tắt', 'Lặp bài', 'Lặp danh sách'],
    ja: ['並べ替え', '名前', '日付', 'アーティスト', '昇順', '降順', 'シャッフル', 'リピートなし', '1曲リピート', 'リストをリピート'],
    de: ['Sortieren', 'Name', 'Datum', 'Interpret', 'Aufsteigend', 'Absteigend', 'Zufällig', 'Wiederholen: aus', 'Titel wiederholen', 'Liste wiederholen'],
    it: ['Ordina', 'Nome', 'Data', 'Artista', 'Crescente', 'Decrescente', 'Casuale', 'Ripeti: niente', 'Ripeti brano', 'Ripeti lista'],
  }[lang] || ['Sort', 'Name', 'Date', 'Artist', 'Ascending', 'Descending', 'Shuffle', 'Repeat: off', 'Repeat song', 'Repeat list'];
  let order = { sort: 'name', direction: 'asc', shuffle: false, repeat: 'none' };
  try { order = { ...order, ...(JSON.parse(localStorage.getItem('capri-music-order') || '{}') || {}) }; } catch { /* no storage */ }
  const saveOrder = () => { try { localStorage.setItem('capri-music-order', JSON.stringify(order)); } catch { /* no storage */ } };
  const orderItems = (sourceItems) => {
    const out = [...sourceItems];
    const key = (item) => order.sort === 'date' ? String(item.added || item.date || item.createdAt || '') : order.sort === 'artist' ? String(item.artist || '') : String(item.title || '');
    out.sort((a, b) => key(a).localeCompare(key(b), undefined, { numeric: true, sensitivity: 'base' }) * (order.direction === 'desc' ? -1 : 1));
    return out;
  };
  const PAGE = 60; // (1.13.3) the songs drawn at a time; «+» draws 60 more (before, only the first 60 of a big library showed)
  let shown = PAGE;
  let shownKey = '';
  let alive = true;
  let polling = false;
  const t = musicWords(lang);
  const named = (key, name) => String(t[key] || '').replace('{name}', name);
  const [okText, cancelText] = BUTTONS[lang] || BUTTONS.en;
  const panel = create('div', '', 'music-pane');

  // ---------- her, up top: her face in a neon frame, the label, and what's going on ----------
  const header = create('div', '', 'music-header');
  const face = create('div', '', 'music-face');
  const faceImg = create('img');
  faceImg.alt = '';
  faceImg.src = new URL('../capri/assets/capri/capri-face.png', import.meta.url).href;
  face.append(faceImg);
  const bars = create('div', '', 'music-bars');
  bars.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i += 1) bars.append(create('i'));
  const heading = create('div', '', 'music-heading');
  const title = create('h2', t.title, 'title');
  const live = create('p', '', 'music-live');
  heading.append(title, live);
  const searchToggle = create('button', '', 'music-search-toggle');
  searchToggle.innerHTML = CapriIcons.svg('search', 18);
  searchToggle.type = 'button';
  searchToggle.setAttribute('aria-label', t.search);
  searchToggle.setAttribute('aria-expanded', 'false');
  searchToggle.setAttribute('aria-controls', 'music-search-form');
  header.append(face, heading, bars, searchToggle);

  let view = 'home'; // home: the grid of lists · list: one list's songs · now: the big player
  const modes = create('div', '', 'music-row music-modes');
  const grid = create('div', '', 'music-grid');
  const playHint = create('p', '', 'music-status music-hint');
  playHint.hidden = true;
  const deviceBtn = create('button', '', 'music-device');
  deviceBtn.type = 'button';
  deviceBtn.hidden = true;
  let deviceName = '';
  const listHead = create('div', '', 'music-listhead');
  listHead.hidden = true;
  const setup = create('div', '', 'music-card music-setup');
  const form = create('form', '', 'music-row music-search');
  form.id = 'music-search-form';
  form.hidden = !query;
  const field = create('input');
  field.type = 'search';
  field.maxLength = 200;
  field.placeholder = t.find;
  field.setAttribute('aria-label', t.find);
  field.value = query;
  const status = create('p', '', 'music-status');
  status.setAttribute('role', 'status');
  const list = create('ul', '', 'music-tracks');
  const collectionsBar = create('div', '', 'music-row music-collections');
  const nowWrap = create('div', '', 'music-echo');
  nowWrap.hidden = true;
  const now = create('div', '', 'music-card music-now');
  nowWrap.append(now);
  const current = create('strong');
  const timeline = create('input');
  timeline.type = 'range';
  timeline.min = '0';
  timeline.step = '1000';
  timeline.setAttribute('aria-label', t.playing);
  const times = create('span');
  const controlBox = create('div', '', 'music-row');
  const MINUTE_TEXT = {
    es: 'Ir al minuto (m:ss)', en: 'Go to minute (m:ss)', fr: 'Aller à la minute (m:ss)', pt: 'Ir ao minuto (m:ss)',
    ru: 'Перейти к минуте (м:сс)', vi: 'Tới phút (m:ss)', ja: '指定の時刻 (m:ss)', de: 'Zu Minute (m:ss)', it: 'Vai al minuto (m:ss)',
  };
  const parseMinute = (value) => {
    const raw = String(value || '').trim();
    const parts = raw.split(':');
    if (parts.length > 2 || parts.some((part) => !/^\d+$/.test(part))) return null;
    const seconds = parts.length === 2 ? Number(parts[0]) * 60 + Number(parts[1]) : Number(parts[0]) * 60;
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
  };
  const button = (label, action, cls = '', icon = '') => {
    const el = create('button', label, `music-btn ${cls}`.trim());
    if (icon) el.prepend(CapriIcons.el(icon, 16), label ? ' ' : '');
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  };
  const orderBar = create('div', '', 'music-row music-order');
  orderBar.hidden = true;
  const orderSelect = document.createElement('select');
  orderSelect.setAttribute('aria-label', ORDER_TEXT[0]);
  [['name', ORDER_TEXT[1]], ['date', ORDER_TEXT[2]], ['artist', ORDER_TEXT[3]]].forEach(([value, label]) => orderSelect.append(new Option(label, value)));
  const direction = button('', () => { order.direction = order.direction === 'asc' ? 'desc' : 'asc'; direction.innerHTML = CapriIcons.svg(order.direction === 'asc' ? 'up' : 'down', 16); saveOrder(); renderList(); });
  direction.title = ORDER_TEXT[4] + ' / ' + ORDER_TEXT[5];
  const shuffle = button('', () => { order.shuffle = !order.shuffle; shuffle.classList.toggle('is-on', order.shuffle); saveOrder(); requeue(); });
  shuffle.title = ORDER_TEXT[6];
  const repeat = button('', () => { order.repeat = order.repeat === 'none' ? 'all' : order.repeat === 'all' ? 'one' : 'none'; repeat.innerHTML = CapriIcons.svg('repeat', 16) + (order.repeat === 'one' ? '1' : ''); repeat.title = ORDER_TEXT[order.repeat === 'none' ? 7 : order.repeat === 'one' ? 8 : 9]; repeat.classList.toggle('is-on', order.repeat !== 'none'); saveOrder(); requeue(); });
  repeat.title = ORDER_TEXT[7];
  repeat.classList.toggle('is-on', order.repeat !== 'none');
  orderSelect.value = order.sort;
  orderSelect.addEventListener('change', () => { order.sort = orderSelect.value; saveOrder(); renderList(); });
  direction.innerHTML = CapriIcons.svg(order.direction === 'asc' ? 'up' : 'down', 16); shuffle.innerHTML = CapriIcons.svg('shuffle', 16); shuffle.classList.toggle('is-on', order.shuffle); repeat.innerHTML = CapriIcons.svg('repeat', 16) + (order.repeat === 'one' ? '1' : ''); repeat.title = ORDER_TEXT[order.repeat === 'none' ? 7 : order.repeat === 'one' ? 8 : 9];
  orderBar.append(orderSelect, direction, shuffle, repeat);
  const notify = (error) => {
    const detail = typeof error === 'string' ? error : error?.message;
    status.textContent = error ? (t[detail] || (detail && String(detail).length < 40 ? `${t.error} (${detail})` : t.error)) : '';
  };
  const run = async (fn) => {
    if (busy) return;
    busy = true;
    notify();
    try { await fn(); } catch (e) { notify(e || 'error'); } finally { busy = false; }
  };

  const choose = (value) => run(async () => {
    if (value === source) return;
    source = value;
    state = {};
    items = [];
    hasSearched = false;
    streamList = '';
    streamLists = [];
    svcInfo = { connected: false };
    selectedList = '';
    view = 'home';
    await call('source', { source });
    await refresh();
    if (field.value && streaming() && serviceReady()) await search();
  });
  // the chip row: Local and the streaming services, scrolled sideways; the one you're on is aria-pressed
  const chipButtons = new Map();
  const chips = create('div', '', 'music-row music-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', t.title);
  for (const id of ['local', ...SERVICE_CHIPS]) {
    const chip = button(id === 'local' ? t.local : SERVICE_NAME[id], () => choose(id), 'music-chip');
    chip.setAttribute('aria-pressed', String(id === source));
    chipButtons.set(id, chip);
    chips.append(chip);
  }
  const picker = button('+ ' + t.add, () => run(async () => { await call('pick'); await refreshLibrary(); }));
  picker.classList.add('music-add');
  const folderText = { es: 'Elegir carpeta', en: 'Choose folder', fr: 'Choisir un dossier', pt: 'Escolher pasta', ru: 'Выбрать папку', vi: 'Chọn thư mục', ja: 'フォルダーを選ぶ', de: 'Ordner wählen', it: 'Scegli cartella' }[lang] || 'Choose folder';
  const folder = button(folderText, () => run(async () => { await call('folder'); await refreshLibrary(); }));
  folder.prepend(CapriIcons.el('folder', 16), ' ');
  folder.classList.add('music-add');
  const videoText = { es: 'Añadir vídeos', en: 'Add videos', fr: 'Ajouter des vidéos', pt: 'Adicionar vídeos', ru: 'Добавить видео', vi: 'Thêm video', ja: '動画を追加', de: 'Videos hinzufügen', it: 'Aggiungi video' }[lang] || 'Add videos';
  const videoPicker = button(videoText, () => run(async () => { await call('pick'); await refreshLibrary(); }));
  videoPicker.prepend(CapriIcons.el('clapper', 16), ' ');
  videoPicker.classList.add('music-add');
  searchToggle.setAttribute('aria-expanded', String(!form.hidden));
  searchToggle.addEventListener('click', () => {
    form.hidden = !form.hidden;
    searchToggle.setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) field.focus();
    else { field.value = ''; if (source === 'local') { if (view === 'list' && !selectedList) renderList(); } else if (hasSearched) { hasSearched = false; items = []; drawCollections(); showView('home'); } }
  });
  const searchButton = button(t.search, () => {});
  searchButton.type = 'submit';
  modes.append(picker, folder, videoPicker);
  form.append(field, searchButton);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (streaming()) run(async () => { streamList = ''; drawCollections(); await search(); });
  });
  field.addEventListener('input', () => { if (source !== 'local') return; if (field.value.trim() && view === 'home') openLocal('', collectionText[1]); renderList(); });

  // not set up yet: the way to Ajustes › Reproductor (the setup isn't here: this screen is only the player)
  const openSettings = () => { if (onSettings) onSettings(); else call('settings').catch(() => {}); };
  // what the card says for the service you picked: connect it, install its app, or allow Capri to see what plays
  const drawSetup = () => {
    setup.replaceChildren();
    if (!streaming()) { setup.hidden = true; return; }
    const name = svcName();
    if (source === 'applemusic' || source === 'amazon') {
      if (svcInfo.installed === false) setup.append(create('p', named('installFor', name)));
      else if (svcInfo.access === false) setup.append(create('p', t.allowSee), button(t.allowBtn, () => run(async () => { await call('svc-listener', {}); await refreshState(true); }), 'music-primary'));
    } else if (!svcInfo.connected) {
      if (svcInfo.pending && svcInfo.code) {
        setup.append(create('p', t.codeLabel), create('strong', svcInfo.code, 'music-code'));
        if (/^https:\/\//.test(svcInfo.url || '')) {
          const link = create('a', svcInfo.url, 'music-link');
          link.href = svcInfo.url;
          link.target = '_blank';
          link.rel = 'noopener';
          setup.append(link);
        }
      } else {
        setup.append(create('p', named('setupFor', name)), create('p', t.setupHow), button(t.openSettingsBtn, openSettings, 'music-primary'));
      }
    }
    setup.hidden = !setup.children.length;
  };
  // a title that names the same song, for services that don't say which id is playing
  const titleMatches = (key) => streaming() && !isSpotify() && Boolean(key) && key === searchKey(state.title);

  // ---------- the player: time, then the controls ----------
  const controls = [
    ['previous', 'prev', '', t.previous], ['rewind', null, t.rewind, t.rewind], ['pause', 'pause', '', t.pause],
    ['play', 'play', '', t.resume], ['next', 'next', '', t.next], ['stop', 'stop', '', t.stop],
  ].map(([action, icon, label, description]) => {
    const el = button(label, () => command(action), '', icon || '');
    el.title = description;
    el.setAttribute('aria-label', description);
    controlBox.append(el);
    return { action, el };
  });
  timeline.addEventListener('change', () => command('seek', Number(timeline.value)));
  const jump = button('', async () => {
    const raw = await askUser(MINUTE_TEXT[lang] || MINUTE_TEXT.en, '');
    const ms = parseMinute(raw);
    if (ms == null || (state.duration && ms > state.duration)) { notify('minute'); return; }
    command('seek', ms);
  }, 'music-squeeze');
  jump.innerHTML = CapriIcons.svg('jump', 16);
  jump.setAttribute('aria-label', MINUTE_TEXT[lang] || MINUTE_TEXT.en);
  controlBox.append(jump);
  current.addEventListener('click', () => showView('now'));
  current.title = 'now';
  now.append(current, timeline, times, controlBox);

  // (1.13.0, Emma: la barra más pequeña y que se pueda mover) a handle: drag it to move the bar, ⇕ makes it compact.
  const BAR_TEXT = {
    es: ['Mover la barra', 'Barra compacta', 'Volver a su sitio'], en: ['Move the bar', 'Compact bar', 'Back to its place'],
    fr: ['Déplacer la barre', 'Barre compacte', 'Remettre à sa place'], pt: ['Mover a barra', 'Barra compacta', 'Voltar ao lugar'],
    ru: ['Переместить панель', 'Компактная панель', 'На место'], vi: ['Di chuyển thanh', 'Thanh gọn', 'Về chỗ cũ'],
    ja: ['バーを動かす', 'コンパクト表示', '元の位置に戻す'], de: ['Leiste verschieben', 'Kompakte Leiste', 'Zurück an den Platz'],
    it: ['Sposta la barra', 'Barra compatta', 'Rimetti al suo posto'],
  }[lang] || ['Move the bar', 'Compact bar', 'Back to its place'];
  let barSaved = {};
  try { barSaved = JSON.parse(localStorage.getItem('capri-music-bar') || '{}') || {}; } catch { barSaved = {}; }
  let barX = Number(barSaved.x) || 0;
  let barY = Number(barSaved.y) || 0;
  const barSave = () => { try { localStorage.setItem('capri-music-bar', JSON.stringify({ x: barX, y: barY, compact: now.classList.contains('is-compact') })); } catch { /* no storage */ } };
  const barPlace = () => {
    nowWrap.style.transform = barX || barY ? `translate(${barX}px, ${barY}px)` : '';
    reset.hidden = !(barX || barY);
  };
  const grip = create('div', '', 'music-grip');
  const handle = create('button', '⠿', 'music-btn music-handle');
  handle.type = 'button';
  handle.title = handle.ariaLabel = BAR_TEXT[0];
  const squeeze = button('', () => { now.classList.toggle('is-compact'); barSave(); }, 'music-squeeze');
  squeeze.innerHTML = CapriIcons.svg('squeeze', 16);
  squeeze.title = squeeze.ariaLabel = BAR_TEXT[1];
  const reset = button('', () => { barX = 0; barY = 0; barPlace(); barSave(); }, 'music-squeeze');
  reset.innerHTML = CapriIcons.svg('reset', 16);
  reset.title = reset.ariaLabel = BAR_TEXT[2];
  grip.append(handle, squeeze, reset);
  now.prepend(grip);
  now.classList.add('is-compact'); // always the slim bar: the big player is its own page
  let drag = null;
  handle.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX - barX, y: event.clientY - barY };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const room = nowWrap.getBoundingClientRect();
    const dx = Math.max(-room.left + barX, Math.min(innerWidth - room.right + barX, event.clientX - drag.x));
    const dy = Math.max(-room.top + barY, Math.min(innerHeight - room.bottom + barY, event.clientY - drag.y));
    barX = Math.round(dx); barY = Math.round(dy);
    barPlace();
  });
  const barDone = () => { if (drag) { drag = null; barSave(); } };
  handle.addEventListener('pointerup', barDone);
  handle.addEventListener('pointercancel', barDone);
  barPlace();



  // ---------- Spotify Connect: which device it plays on ----------
  const drawDevice = () => {
    deviceBtn.hidden = !(isSpotify() && svcInfo.connected) || view === 'now';
    deviceBtn.replaceChildren(CapriIcons.el('device', 16), ` ${deviceName || t.thisDevice} `, CapriIcons.el('chev-down', 14));
    if (typeof deviceFull !== 'undefined') deviceFull.replaceChildren(CapriIcons.el('device', 16), ` ${deviceName || t.thisDevice} `, CapriIcons.el('chev-down', 14));
  };
  const loadDevices = async () => {
    const rows = await call('spotify-devices').catch(() => []);
    const list = Array.isArray(rows) ? rows : [];
    const now = list.find((d) => d.chosen) || list.find((d) => d.active);
    deviceName = now ? now.name : '';
    drawDevice();
    return list;
  };
  const openDevices = () => run(async () => {
    const rows = await loadDevices();
    const dialog = create('div', '', 'spotify-modal');
    const box = create('div', '', 'spotify-modal-card music-ask');
    box.append(create('p', t.devicesTitle, 'music-ask-text'));
    if (!rows.length) box.append(create('p', t.noDevices));
    for (const d of rows) {
      const row = button(`${d.chosen ? '✓ ' : ''}${d.mine ? t.thisDevice + ' · ' : ''}${d.name}${d.active ? '  ●' : ''}`, () => run(async () => {
        dialog.remove();
        await call('spotify-transfer', { id: d.mine ? '' : d.id });
        deviceName = d.name;
        drawDevice();
        setTimeout(() => refreshState(true).catch(() => {}), 700);
      }));
      row.classList.add('music-device-row');
      box.append(row);
    }
    box.append(button(cancelText, () => dialog.remove()));
    dialog.append(box);
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.remove(); });
    panel.append(dialog);
  });
  deviceBtn.addEventListener('click', openDevices);
  const deviceFull = create('button', '', 'music-device');
  deviceFull.type = 'button';
  deviceFull.addEventListener('click', openDevices);

  // ---------- the big player: cover, controls, and her next to it ----------
  const full = create('div', '', 'music-full');
  full.hidden = true;
  const fullTop = create('div', '', 'music-full-top');
  const fullBack = button('', () => showView(prevView), 'music-back-btn');
  fullBack.innerHTML = CapriIcons.svg('chev-down', 20);
  fullBack.setAttribute('aria-label', t.back);
  fullTop.append(fullBack, create('span', '// ' + t.playing.toUpperCase(), 'music-label'));
  const fullArt = create('div', '', 'music-full-art');
  const fullTitle = create('h2', '', 'music-full-title');
  const fullArtist = create('p', '', 'music-full-artist');
  const fullLine = create('input');
  fullLine.type = 'range'; fullLine.min = '0'; fullLine.step = '1000'; fullLine.setAttribute('aria-label', t.playing);
  fullLine.addEventListener('change', () => command('seek', Number(fullLine.value)));
  const fullTimes = create('div', '', 'music-full-times');
  const tFrom = create('span'); const tTo = create('span');
  fullTimes.append(tFrom, tTo);
  const fullControls = create('div', '', 'music-full-controls');
  const fPrev = button('', () => command('previous'), 'music-big');
  fPrev.innerHTML = CapriIcons.svg('prev', 22);
  const fBack10 = button('−10', () => command('rewind'), 'music-big music-small');
  const fPlay = button('', () => command(state.playing ? 'pause' : 'play'), 'music-big music-main');
  fPlay.innerHTML = CapriIcons.svg('play', 22);
  const fNext = button('', () => command('next'), 'music-big');
  fNext.innerHTML = CapriIcons.svg('next', 22);
  fPrev.setAttribute('aria-label', t.previous); fNext.setAttribute('aria-label', t.next); fBack10.setAttribute('aria-label', t.rewind);
  fullControls.append(fBack10, fPrev, fPlay, fNext);
  const herBox = create('div', '', 'music-her');
  const herFace = create('div', '', 'music-her-face');
  const herImg = create('img'); herImg.alt = ''; herImg.src = faceImg.src;
  herFace.append(herImg);
  const herLine = create('p', '', 'music-her-line');
  herBox.append(herFace, herLine);
  full.append(fullTop, fullArt, fullTitle, fullArtist, fullLine, fullTimes, fullControls, deviceFull, herBox);
  let prevView = 'home';
  let herFor = '';
  const herSay = () => {
    const key = `${state.id}:${state.playing}`;
    if (key === herFor) return;
    herFor = key;
    const lines = (state.playing ? t.herPlaying : t.herPaused) || [];
    herLine.textContent = lines[Math.floor(Math.random() * lines.length)] || '';
  };

  // A question in her own style (the browser's prompt and confirm don't open inside the app's page).
  // With `value` it asks for a line of text; without, it asks yes or no.
  const askUser = (message, value = null) => new Promise((resolve) => {
    const dialog = create('div', '', 'spotify-modal');
    const box = create('div', '', 'spotify-modal-card music-ask');
    const input = create('input');
    input.maxLength = 50;
    input.setAttribute('aria-label', message);
    input.value = value || '';
    const done = (result) => { dialog.remove(); resolve(result); };
    const yes = button(okText, () => done(value === null ? true : input.value.trim().slice(0, 50)), 'music-primary');
    const no = button(cancelText, () => done(value === null ? false : ''));
    const actions = create('div', '', 'music-row');
    actions.append(yes, no);
    box.append(create('p', message, 'music-ask-text'));
    if (value !== null) box.append(input);
    box.append(actions);
    dialog.append(box);
    dialog.addEventListener('click', (event) => { if (event.target === dialog) no.click(); });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') no.click();
      if (event.key === 'Enter' && value !== null) yes.click();
    });
    panel.append(dialog);
    (value !== null ? input : yes).focus();
  });

  // (1.16, Emma: «los filtros salen abajo») the order, shuffle and repeat sit up top, before the playlists, not after them
  panel.append(header, chips, modes, deviceBtn, setup, form, status, grid, collectionsBar, listHead, orderBar, list, nowWrap, playHint, full);
  root.replaceChildren(panel);

  function renderNow() {
    const valid = Boolean(state.id);
    nowWrap.hidden = !valid || view === 'now';
    current.textContent = [(state.video ? '🎬 ' : '') + (state.title || '') , state.artist].filter(Boolean).join(' · ');
    timeline.disabled = !state.duration;
    // a service that can't seek and has no length has no line to move
    timeline.hidden = state.canSeek === false && !state.duration;
    timeline.max = String(state.duration || 0);
    if (document.activeElement !== timeline) timeline.value = String(state.position || 0);
    times.textContent = `${clock(state.position)} / ${clock(state.duration)}`;
    for (const { action, el } of controls) {
      el.hidden = (action === 'stop' && streaming()) || (action === 'rewind' && streaming() && !state.duration) || (action === 'pause' && !state.playing) || (action === 'play' && state.playing);
      el.disabled = !valid;
    }
    playHint.hidden = !(streaming() && !isSpotify() && serviceReady() && view !== 'now' && !(valid && state.playing));
    playHint.textContent = named('playHint', svcName());
    // the big player
    if (view === 'now') {
      if (fullArt.dataset.key !== `${state.id}|${state.image || ''}`) {
        fullArt.dataset.key = `${state.id}|${state.image || ''}`;
        fullArt.replaceChildren(art(state.image, state.title, 'is-big'));
      }
      fullTitle.textContent = (state.video ? '🎬 ' : '') + (state.title || '');
      fullArtist.textContent = state.artist || '';
      fullLine.disabled = !state.duration;
      fullLine.hidden = state.canSeek === false && !state.duration;
      fullLine.max = String(state.duration || 0);
      if (document.activeElement !== fullLine) fullLine.value = String(state.position || 0);
      tFrom.textContent = clock(state.position); tTo.textContent = clock(state.duration);
      fPlay.innerHTML = CapriIcons.svg(state.playing ? 'pause' : 'play', 22);
      fPlay.setAttribute('aria-label', state.playing ? t.pause : t.resume);
      fBack10.hidden = streaming() && !state.duration;
      herSay();
    }
    full.classList.toggle('is-playing', Boolean(valid && state.playing));
    panel.classList.toggle('is-playing', Boolean(valid && state.playing));
    live.textContent = valid && state.playing ? '● ' + t.playing : '';
    for (const row of list.children) row.classList.toggle('is-on', valid && (row.dataset.id === String(state.id) || titleMatches(row.dataset.key)));
    if (state.error) notify(state.error);
  }

  async function saveCollections(next) {
    await call('collections-save', next);
    collections = next;
    drawCollections();
    renderList();
  }

  // cover art: Spotify's own picture, or a neon square of hers (a colour from the name, a note)
  const art = (image, seed, cls = '') => {
    const box = create('div', '', `music-art ${cls}`.trim());
    if (image) {
      const img = create('img');
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.src = image;
      img.addEventListener('error', () => { img.remove(); box.classList.add('is-plain'); });
      box.append(img);
    } else {
      let h = 0;
      for (const ch of String(seed || '♪')) h = (h * 31 + ch.codePointAt(0)) % 360;
      const glyph = { library: '♥', fav: '♥', saved: '♥', new: '+', files: '+' }[seed] || '♪';
      if (glyph === '♥') h = 300; // her mane's pink: the liked songs have a cover of their own
      box.classList.add('is-plain');
      box.style.setProperty('--hue', String(h));
      box.append(create('span', glyph));
    }
    return box;
  };
  const tile = (title, sub, image, seed, onClick) => {
    const el = create('button', '', 'music-tile-card');
    el.type = 'button';
    el.append(art(image, seed), create('strong', title), create('small', sub));
    el.addEventListener('click', onClick);
    return el;
  };

  // (1.17) the part you land on slides in softly (opacity + a few px, so it stays on the GPU)
  const enter = (parts) => {
    for (const el of [].concat(parts)) {
      el.classList.remove('is-enter');
      void el.offsetWidth;
      el.classList.add('is-enter');
      el.addEventListener('animationend', () => el.classList.remove('is-enter'), { once: true });
    }
  };
  const showView = (next) => {
    if (next === 'now' && view !== 'now') prevView = view;
    view = next;
    const offline = streaming() && !serviceReady();
    grid.hidden = view !== 'home' || offline;
    listHead.hidden = view !== 'list';
    list.hidden = view !== 'list';
    chips.hidden = view === 'now';
    // (1.17) only what the view needs: the add-files buttons live on the local home, the sort row on a list
    modes.hidden = view !== 'home' || streaming();
    orderBar.hidden = view !== 'list';
    enter(view === 'home' ? grid : view === 'list' ? [listHead, list] : full);
    header.hidden = view === 'now';
    full.hidden = view !== 'now';
    panel.classList.toggle('is-full', view === 'now');
    drawDevice();
    deviceFull.hidden = !isSpotify();
    renderNow();
    if (view === 'now') root.scrollTop = 0;
  };
  const openList = (title, sub, image, seed, onPlayAll, extra = null) => {
    listHead.replaceChildren();
    const back = button('‹', () => { selectedList = ''; streamList = ''; hasSearched = false; items = source === 'local' ? items : []; field.value = ''; form.hidden = true; searchToggle.setAttribute('aria-expanded', 'false'); drawCollections(); showView('home'); }, 'music-back-btn');
    back.setAttribute('aria-label', t.back);
    const info = create('div', '', 'music-listinfo');
    info.append(create('h3', title), create('p', sub));
    const play = button(t.playAll, onPlayAll, 'music-primary', 'play');
    listHead.append(back, art(image, seed, 'is-small'), info, play);
    if (extra) listHead.append(extra);
  };

  // the home: big square cards for your lists, like Spotify's, in her frames
  function drawCollections() {
    grid.replaceChildren();
    if (streaming()) {
      if (!serviceReady()) return;
      // Amazon Music has no lists in Capri: only the search box
      if (source === 'amazon') return;
      if (source === 'applemusic') {
        grid.append(tile(t.savedTitle, '', '', 'saved', () => loadStreamList('saved', t.savedTitle, '')));
        return;
      }
      const ready = svcInfo.connected && svcInfo.lists !== false;
      if (!ready) return;
      grid.append(tile('♥ ' + t.library, '', '', 'library', () => loadStreamList('library', '♥ ' + t.library, '')));
      for (const playlist of streamLists) {
        grid.append(tile(playlist.name, playlist.total ? `${playlist.total} ${t.songs}` : '', playlist.image, playlist.name, () => loadStreamList(playlist.id, playlist.name, playlist.image)));
      }
      return;
    }
    const names = collectionText;
    grid.append(tile(names[1], `${items.length} ${t.songs}`, '', 'all', () => openLocal('', names[1])));
    grid.append(tile('♥ ' + names[0], `${collections.favorites.length} ${t.songs}`, '', 'fav', () => openLocal('favorites', '♥ ' + names[0])));
    for (const playlist of collections.playlists) {
      grid.append(tile(playlist.name, `${playlist.tracks.length} ${t.songs}`, '', playlist.name, () => openLocal(playlist.id, playlist.name)));
    }
    const newList = tile('+ ' + names[2], '', '', 'new', () => run(async () => {
      const name = await askUser(names[3], '');
      if (!name) return;
      const playlist = { id: String(Date.now()) + Math.random().toString(36).slice(2), name, tracks: [] };
      await saveCollections({ ...collections, playlists: [...collections.playlists, playlist] });
      openLocal(playlist.id, playlist.name);
    }));
    newList.classList.add('is-add');
    grid.append(newList); // (1.17) «Añadir archivos» is the first button of the row above: no second copy here
  }

  function openLocal(id, title) {
    selectedList = id;
    const selected = collections.playlists.find((entry) => entry.id === id);
    const names = collectionText;
    let extra = null;
    if (selected) {
      extra = create('div', '', 'music-row music-listtools');
      extra.append(button(names[4], () => run(async () => {
        const name = await askUser(names[3], selected.name);
        if (name) { await saveCollections({ ...collections, playlists: collections.playlists.map((item) => item.id === selected.id ? { ...item, name } : item) }); openLocal(id, name); }
      })), button(names[5], () => run(async () => {
        if (!await askUser(names[5] + ': ' + selected.name + '?')) return;
        selectedList = '';
        await saveCollections({ ...collections, playlists: collections.playlists.filter((item) => item.id !== selected.id) });
        showView('home');
      })));
    }
    const count = id === 'favorites' ? collections.favorites.length : selected ? selected.tracks.length : items.length;
    openList(title, `${count} ${t.songs}`, '', title, () => {
      const first = visibleItems()[0];
      if (first) playItem(first, queueOf(first.id));
    }, extra);
    showView('list');
    renderList();
  }

  // (1.14, Emma: "que funcionen idéntico a Spotify") shuffle doesn't move the list you see: it only mixes the order
  // the songs play in, the one you chose first; the list stays as you sorted it
  const queueOf = (first) => {
    const selected = collections.playlists.find((entry) => entry.id === selectedList);
    const ids = selectedList === 'favorites' ? collections.favorites : selected?.tracks;
    const candidates = ids ? ids.map((id) => items.find((track) => track.id === id)).filter(Boolean) : visibleItems();
    const sorted = orderItems(candidates).map((track) => track.id);
    if (!order.shuffle) return sorted;
    const rest = sorted.filter((id) => id !== first);
    for (let i = rest.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return first && sorted.includes(first) ? [first, ...rest] : rest;
  };
  // shuffle or repeat pressed while something plays: the songs after this one change, this one keeps going
  const requeue = () => {
    if (source === 'spotify') {
      call('spotify-control', { action: order.shuffle ? 'shuffle-on' : 'shuffle-off' }).catch(() => {});
      call('spotify-control', { action: `repeat-${order.repeat}` }).catch(() => {});
      return;
    }
    if (source !== 'local' || !state.id) return;
    const rest = queueOf(state.id);
    call('queue', { id: state.id, queue: rest, repeat: order.repeat }).catch(() => {});
  };
  const visibleItems = () => {
    const selected = collections.playlists.find((entry) => entry.id === selectedList);
    const terms = source === 'local' ? searchTerms(field.value) : [];
    return items.filter((item) => {
      if (source === 'local' && selectedList === 'favorites' && !collections.favorites.includes(item.id)) return false;
      if (source === 'local' && selected && !selected.tracks.includes(item.id)) return false;
      const text = searchKey(`${item.title} ${item.artist || ''}`);
      return terms.every((term) => text.includes(term));
    });
  };

  // she answers at once: what you pressed shows now, and what Spotify or the phone say confirms it
  const playItem = (item, queue) => {
    state = { id: item.id, title: item.title, artist: item.artist, image: item.image || '', video: Boolean(item.video), duration: item.duration || 0, position: 0, playing: true };
    showView('now');
    stamp = Date.now();
    renderNow();
    notify();
    // the list is only sent when the service knows it: 'library' and Apple's 'saved' are not playlists there
    const done = source === 'local'
      ? call('play', { id: item.id, queue, repeat: order.repeat })
      : svc('play', { id: item.id, list: streamList && !['library', 'saved'].includes(streamList) ? streamList : '', url: item.url || '', title: item.title || '', artist: item.artist || '' });
    done.then(() => settle()).catch((e) => { notify(e || 'error'); settle(); });
  };
  const settle = () => { setTimeout(() => refreshState(true).catch(notify), 350); setTimeout(() => refreshState(true).catch(() => {}), 1400); };

  function renderList() {
    const selected = collections.playlists.find((entry) => entry.id === selectedList);
    const matches = orderItems(visibleItems());
    const key = `${source}|${selectedList}|${field.value}`;
    if (key !== shownKey) { shownKey = key; shown = PAGE; }
    list.replaceChildren();
    const needSetup = streaming() && !serviceReady();
    drawSetup();
    if (!matches.length && !needSetup && view === 'list') {
      list.append(create('li', items.length || hasSearched ? t.none : (source === 'local' ? t.empty : t.noLists), 'music-status'));
    }
    // The index stays small and tracks are created only for the visible results.
    for (const item of matches.slice(0, shown)) {
      const row = create('li', '', 'music-tile');
      row.dataset.id = item.id;
      row.dataset.key = searchKey(item.title);
      const label = [(item.video ? '🎬 ' : '') + item.title, item.artist].filter(Boolean).join(' · ');
      const play = button('', () => playItem(item, queueOf(item.id)), 'music-track');
      const text = create('span', '', 'music-track-text');
      text.append(create('strong', item.title), create('small', item.artist || ''));
      play.append(art(item.image, item.title, 'is-thumb'), text);
      play.setAttribute('aria-label', label);
      row.append(play);
      if ((state.id && String(state.id) === String(item.id)) || titleMatches(row.dataset.key)) row.classList.add('is-on');
      if (source === 'applemusic') {
        // Apple Music has no API for Capri: a search result is saved with «+», a saved song is removed with «×»
        const saved = streamList === 'saved';
        const act = button(saved ? '×' : '+', () => run(async () => {
          if (saved) {
            await svc('unsave', { id: item.id });
            items = items.filter((entry) => entry.id !== item.id);
            renderList();
          } else {
            await svc('save', item);
            act.disabled = true;
          }
        }));
        act.setAttribute('aria-label', saved ? t.unsaveTrack + ': ' + label : t.saveTrack + ': ' + label);
        act.title = act.getAttribute('aria-label');
        row.append(act);
      }
      if (source === 'local') {
        const favorite = button('', () => run(async () => {
          const favorites = collections.favorites.includes(item.id)
            ? collections.favorites.filter((id) => id !== item.id) : [...collections.favorites, item.id];
          await saveCollections({ ...collections, favorites });
        }));
        favorite.innerHTML = CapriIcons.svg('heart', 16, { fill: collections.favorites.includes(item.id) });
        favorite.setAttribute('aria-label', collectionText[0] + ': ' + label);
        favorite.setAttribute('aria-pressed', String(collections.favorites.includes(item.id)));
        row.append(favorite);
        if (collections.playlists.length) {
          const select = document.createElement('select');
          select.setAttribute('aria-label', collectionText[6] + ': ' + label);
          select.append(new Option('+', ''));
          for (const playlist of collections.playlists) select.append(new Option(
            (playlist.tracks.includes(item.id) ? '✓ ' : '') + playlist.name, playlist.id));
          select.addEventListener('change', () => run(async () => {
            const id = select.value;
            if (!id) return;
            const playlists = collections.playlists.map((playlist) => {
              if (playlist.id !== id) return playlist;
              const tracks = playlist.tracks.includes(item.id)
                ? playlist.tracks.filter((track) => track !== item.id) : [...playlist.tracks, item.id];
              return { ...playlist, tracks };
            });
            await saveCollections({ ...collections, playlists });
          }));
          row.append(select);
        }
        const remove = button('×', () => run(async () => { await call('remove', { id: item.id }); await refreshLibrary(); await refreshState(true); }));
        remove.setAttribute('aria-label', `${t.remove}: ${label}`);
        row.append(remove);
      }
      list.append(row);
    }
    if (matches.length > shown) {
      const more = create('li', '', 'music-status');
      more.append(button(`${shown} / ${matches.length} · +`, () => { shown += PAGE; renderList(); }));
      list.append(more);
    }
  }

  async function refreshLibrary() {
    if (source !== 'local') return;
    const result = await call('list');
    if (!alive || source !== 'local') return;
    items = Array.isArray(result) ? result : [];
    drawCollections(); // (1.13.10) the home's counts were drawn before the songs arrived and kept saying "0 canciones"
    if (view === 'list') {
      const count = selectedList === 'favorites' ? collections.favorites.length : collections.playlists.find((entry) => entry.id === selectedList)?.tracks.length ?? items.length;
      const info = listHead.querySelector('.music-listinfo p');
      if (info) info.textContent = `${count} ${t.songs}`;
    }
    renderList();
  }

  async function search() {
    if (!serviceReady() || !field.value.trim()) return;
    const serial = ++ask;
    const at = source;
    const result = await svc('search', { query: field.value.trim() });
    if (!alive || serial !== ask || source !== at) return;
    if (at === 'amazon') {
      // Amazon Music has no search Capri can read: its own app opens the search, and the bar keeps what plays
      items = [];
      hasSearched = false;
      streamList = '';
      drawCollections();
      showView('home');
      status.textContent = named('searchOpened', svcName());
      return;
    }
    items = Array.isArray(result) ? result : [];
    hasSearched = true;
    streamList = '';
    openList(t.results, `${items.length} ${t.songs}`, '', field.value, () => { const first = items[0]; if (first) playItem(first); });
    showView('list');
    renderList();
  }

  // one of your lists ("library" = your liked songs; Apple's "saved" = saved in Capri)
  function loadStreamList(id, title = '', image = '') {
    streamList = id;
    hasSearched = false;
    items = [];
    openList(title || t.library, '', image, title || id, () => { const first = items[0]; if (first) playItem(first); });
    showView('list');
    renderList();
    return run(async () => {
      const serial = ++ask;
      const at = source;
      const result = await svc('tracks', { list: id });
      if (!alive || serial !== ask || source !== at) return;
      items = Array.isArray(result) ? result : [];
      listHead.querySelector('.music-listinfo p').textContent = `${items.length} ${t.songs}`;
      renderList();
    });
  }

  async function refreshState(force = false) {
    const target = source;
    if (streaming() && !serviceReady()) return;
    if (polling && !force) return;
    polling = true;
    try {
      const result = await (target === 'local' ? call('state') : svc('state'));
      if (!alive || source !== target) return;
      state = result || {};
      stamp = Date.now();
      renderNow();
    } finally { polling = false; }
  }

  async function refresh() {
    if (!alive) return;
    for (const [id, chip] of chipButtons) chip.setAttribute('aria-pressed', String(id === source));
    if (!streaming()) {
      drawSetup();
      const data = await call('collections-load').catch(() => ({}));
      collections = {
        favorites: Array.isArray(data?.favorites) ? data.favorites : [],
        playlists: Array.isArray(data?.playlists) ? data.playlists.filter((p) => p && Array.isArray(p.tracks)) : [],
      };
      drawCollections();
      await refreshLibrary();
    } else {
      svcInfo = await svc('status');
      drawSetup();
      searchButton.hidden = false;
      if (svcInfo.error) notify(svcInfo.error);
      else if (svcInfo.connected && svcInfo.lists === false) status.textContent = isSpotify() ? t.relink : t.setupHow;
      if (hasLists() && serviceReady() && svcInfo.lists !== false && !streamLists.length) {
        streamLists = await svc('playlists').catch((e) => { notify(e); return []; });
        if (!Array.isArray(streamLists)) streamLists = [];
      }
      drawCollections();
      renderList();
      if (isSpotify() && svcInfo.connected) loadDevices();
    }
    showView(view);
    await refreshState(true);
    renderNow();
  }

  function command(action, ms = 0) {
    // (Spotify) previous after 3 seconds goes back to the start of this song; a second press goes to the one before
    if (action === 'previous' && livePosition() > 3000) { action = 'seek'; ms = 0; }
    // what you pressed shows at once; the answer confirms it a moment later
    if (action === 'pause') state = { ...state, playing: false, position: livePosition() };
    if (action === 'play') state = { ...state, playing: true };
    if (action === 'seek') state = { ...state, position: ms };
    stamp = Date.now();
    renderNow();
    notify();
    return (source === 'local' ? call('control', { action, ms }) : svc('control', { action, ms }))
      .then(() => (isSpotify() ? new Promise((done) => setTimeout(done, action === 'next' || action === 'previous' ? 450 : 200)) : null))
      .then(() => refreshState(true))
      .catch((e) => { notify(e || 'error'); return refreshState(true).catch(() => {}); });
  }
  const livePosition = () => Math.min(state.duration || Infinity, (state.position || 0) + (state.playing ? Date.now() - stamp : 0));

  // the line of time keeps moving between answers; the phone or the service is asked again every second or two
  // (Spotify every 2.5 s as before; the others 1.5 s, since their state is a cheap read of the media session)
  let slow = 0;
  const tick = setInterval(() => {
    if (!alive || document.hidden || root.closest('[hidden]') || (root.classList.contains('page') && !root.classList.contains('is-on'))) return;
    if (state.playing && state.duration && document.activeElement !== timeline) {
      const at = livePosition();
      timeline.value = String(at);
      times.textContent = `${clock(at)} / ${clock(state.duration)}`;
      if (document.activeElement !== fullLine) { fullLine.value = String(at); tFrom.textContent = clock(at); }
    }
    slow += 250;
    if (slow < (isSpotify() ? 2500 : streaming() ? 1500 : 1000)) return;
    slow = 0;
    if (busy) return;
    if (streaming() && svcInfo.pending) refresh().catch(notify);
    else refreshState().catch(notify);
  }, 250);

  run(async () => {
    await refresh();
    if (streaming() && query) await search();
  });
  return {
    show: () => run(refresh),
    importDone: () => refreshLibrary().catch(notify),
    find: (value) => {
      field.value = value || '';
      if (field.value) { form.hidden = false; searchToggle.setAttribute('aria-expanded', 'true'); }
      if (streaming()) run(search);
      else renderList();
    },
    close: () => { alive = false; clearInterval(tick); },
  };
}
