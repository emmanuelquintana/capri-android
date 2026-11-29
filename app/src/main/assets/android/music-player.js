import { musicLink } from './music-link.js';
// Shared by Android's music page and the desktop panel. The host owns the library and playback.
const GUIDE = {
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
export const musicWords = (lang) => Object.fromEntries(KEYS.map((key, i) => [key, (WORDS[lang] || WORDS.en)[i]]));
export const searchKey = (text) => String(text || '').normalize('NFD').toLowerCase()
  .replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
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

export function mountMusic(root, { call, lang, source: initial = 'local', query = '' }) {
  let source = initial === 'spotify' ? initial : 'local';
  let items = [];
  let spotify = { connected: false };
  let state = {};
  let ask = 0;
  let busy = false;
  let hasSearched = false;
  let alive = true;
  let lastSpotifyState = 0;
  const t = musicWords(lang);
  const panel = create('div', '', 'music-pane');
  const header = create('div', '', 'music-header');
  const title = create('h2', t.title, 'title');
  const searchToggle = create('button', '⌕', 'music-search-toggle');
  searchToggle.type = 'button';
  searchToggle.setAttribute('aria-label', t.search);
  searchToggle.setAttribute('aria-expanded', 'false');
  searchToggle.setAttribute('aria-controls', 'music-search-form');
  header.append(title, searchToggle);
  const modes = create('div', '', 'music-row music-modes');
  const connectBox = create('div', '', 'music-card');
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
  const now = create('div', '', 'music-card');
  const current = create('strong');
  const timeline = create('input');
  timeline.type = 'range';
  timeline.min = '0';
  timeline.step = '1000';
  timeline.setAttribute('aria-label', t.playing);
  const times = create('span');
  const controlBox = create('div', '', 'music-row');
  const external = create('div', '', 'music-row music-external');
  const button = (label, action, cls = '') => {
    const el = create('button', label, `music-btn ${cls}`.trim());
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  };
  const notify = (error) => {
    const detail = typeof error === 'string' ? error : error?.message;
    status.textContent = error ? (t[detail] || t.error) : '';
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
    await call('source', { source });
    await refresh();
    if (field.value && source === 'spotify' && spotify.connected) await search();
  });
  const local = button(t.local, () => choose('local'));
  const stream = button('Spotify', () => choose('spotify'));
  const picker = button(t.add, () => run(async () => { await call('pick'); await refreshLibrary(); }), 'music-primary');
  searchToggle.setAttribute('aria-expanded', String(!form.hidden));
  searchToggle.addEventListener('click', () => {
    form.hidden = !form.hidden;
    searchToggle.setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) field.focus();
    else { field.value = ''; if (source === 'local') renderList(); }
  });
  const searchButton = button(t.search, () => {});
  searchButton.type = 'submit';
  modes.append(local, stream, picker);
  form.append(field, searchButton);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (source === 'spotify') run(search);
  });
  field.addEventListener('input', () => { if (source === 'local') renderList(); });

  const client = create('input');
  client.placeholder = t.client;
  client.setAttribute('aria-label', t.client);
  client.maxLength = 32;
  client.autocomplete = 'off';
  const login = button(t.connect, () => run(async () => {
    await call('spotify-connect', { client: client.value.trim() });
    await refresh();
  }), 'music-primary');
  const logout = button(t.disconnect, () => run(async () => {
    await call('spotify-disconnect');
    items = [];
    state = {};
    await refresh();
  }));
  const spotifyNote = create('p', t.spotifyHow);
  const loginRow = create('div', '', 'music-row');
  loginRow.append(client, login, logout);
  const guideText = GUIDE[lang] || GUIDE.en;
  const guide = document.createElement('details');
  guide.className = 'spotify-guide';
  const summary = create('summary', guideText[0]);
  const steps = document.createElement('ol');
  const redirect = create('code', 'http://127.0.0.1/capri/spotify', 'spotify-redirect');
  const copy = button(guideText[5], () => run(async () => {
    await call('copy');
    copy.textContent = guideText[6];
    setTimeout(() => { copy.textContent = guideText[5]; }, 2000);
  }));
  for (const text of guideText.slice(1, 4)) steps.append(create('li', text));
  steps.children[1].append(redirect, copy);
  const dashboard = button(guideText[4], () => run(() => call('open', { url: 'https://developer.spotify.com/dashboard' })));
  guide.append(summary, steps, dashboard, create('p', guideText[7]));
  connectBox.append(spotifyNote, guide, loginRow);

  const controls = [
    ['previous', '⏮︎', t.previous], ['rewind', t.rewind, t.rewind], ['pause', '⏸︎', t.pause],
    ['play', '▶', t.resume], ['next', '⏭︎', t.next], ['stop', '■', t.stop],
  ].map(([action, label, description]) => {
    const el = button(label, () => command(action));
    el.title = description;
    el.setAttribute('aria-label', description);
    controlBox.append(el);
    return { action, el };
  });
  timeline.addEventListener('change', () => command('seek', Number(timeline.value)));
  now.append(current, timeline, times, controlBox);
  external.append(create('span', t.other), ...['tidal', 'deezer'].map((service) =>
    button(service === 'tidal' ? 'TIDAL' : 'Deezer', () => run(() => call('open', { url: musicLink(service, field.value) })))));
  panel.append(header, modes, connectBox, now, form, status, list, external);
  root.replaceChildren(panel);

  function renderNow() {
    const valid = Boolean(state.id);
    now.hidden = !valid;
    current.textContent = [state.title, state.artist].filter(Boolean).join(' · ');
    timeline.disabled = !state.duration;
    timeline.max = String(state.duration || 0);
    if (document.activeElement !== timeline) timeline.value = String(state.position || 0);
    times.textContent = `${clock(state.position)} / ${clock(state.duration)}`;
    for (const { action, el } of controls) {
      el.hidden = (action === 'stop' && source === 'spotify') || (action === 'pause' && !state.playing) || (action === 'play' && state.playing);
      el.disabled = !valid || state.loading;
    }
    if (state.error) notify(state.error);
  }

  function renderList() {
    const terms = source === 'local' ? searchKey(field.value).split(' ').filter(Boolean) : [];
    const matches = items.filter((item) => {
      const text = searchKey(`${item.title} ${item.artist || ''}`);
      return terms.every((term) => text.includes(term));
    });
    list.replaceChildren();
    if (!matches.length && (source === 'local' || hasSearched)) {
      list.append(create('li', items.length || hasSearched ? t.none : t.empty, 'music-status'));
    }
    // The index stays small and tracks are created only for the visible results.
    for (const item of matches.slice(0, 60)) {
      const row = create('li', '', 'music-tile');
      const label = [item.title, item.artist].filter(Boolean).join(' · ');
      const play = button(`▶ ${label}`, () => run(async () => {
        await call(source === 'local' ? 'play' : 'spotify-play', { id: item.id });
        await refreshState(true);
      }), 'music-track');
      row.append(play);
      if (source === 'local') {
        const remove = button('×', () => run(async () => { await call('remove', { id: item.id }); await refreshLibrary(); await refreshState(true); }));
        remove.setAttribute('aria-label', `${t.remove}: ${label}`);
        row.append(remove);
      } else if (item.url) row.append(button(t.external, () => run(() => call('open', { url: item.url }))));
      list.append(row);
    }
    if (matches.length > 60) list.append(create('li', `60 / ${matches.length}`, 'music-status'));
  }

  async function refreshLibrary() {
    if (source !== 'local') return;
    const result = await call('list');
    if (!alive || source !== 'local') return;
    items = Array.isArray(result) ? result : [];
    renderList();
  }

  async function search() {
    if (!spotify.connected || !field.value.trim()) return;
    const serial = ++ask;
    const result = await call('spotify-search', { query: field.value.trim() });
    if (!alive || serial !== ask || source !== 'spotify') return;
    items = Array.isArray(result) ? result : [];
    hasSearched = true;
    renderList();
  }
  async function refreshState(force = false) {
    const target = source;
    if (source === 'spotify') {
      if (!spotify.connected || (!force && Date.now() - lastSpotifyState < 15000)) return;
      lastSpotifyState = Date.now();
    }
    const result = await call(target === 'local' ? 'state' : 'spotify-state');
    if (!alive || source !== target) return;
    state = result || {};
    renderNow();
  }
  async function refresh() {
    if (!alive) return;
    const isLocal = source === 'local';
    local.setAttribute('aria-pressed', String(isLocal));
    stream.setAttribute('aria-pressed', String(!isLocal));
    picker.hidden = !isLocal;
    searchButton.hidden = isLocal;
    connectBox.hidden = isLocal;
    if (isLocal) await refreshLibrary();
    else {
      spotify = await call('spotify-status');
      if (spotify.client && !client.value) client.value = spotify.client;
      login.hidden = spotify.connected || spotify.pending;
      logout.hidden = !spotify.connected && !spotify.pending;
      client.hidden = spotify.connected || spotify.pending;
      spotifyNote.textContent = spotify.pending ? t.authorize : t.spotifyHow;
      if (spotify.error) notify(spotify.error);
      renderList();
    }
    await refreshState(true);
    renderNow();
  }
  function command(action, ms = 0) {
    return run(async () => {
      await call(source === 'local' ? 'control' : 'spotify-control', { action, ms });
      if (source === 'spotify') await new Promise((done) => setTimeout(done, 250));
      await refreshState(true);
    });
  }
  const timer = setInterval(() => {
    if (!alive || document.hidden || busy || root.closest('[hidden]') || root.classList.contains('page') && !root.classList.contains('is-on')) return;
    if (source === 'spotify' && spotify.pending) refresh().catch(notify);
    else refreshState().catch(notify);
  }, 1500);
  run(async () => {
    await refresh();
    if (source === 'spotify' && query) await search();
  });
  return {
    importDone: () => refreshLibrary().catch(notify),
    find: (value) => {
      field.value = value || '';
      if (field.value) { form.hidden = false; searchToggle.setAttribute('aria-expanded', 'true'); }
      if (source === 'spotify') run(search);
      else renderList();
    },
    close: () => { alive = false; clearInterval(timer); },
  };
}
