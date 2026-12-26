// Her quick menu: what you hold her for. A finger kept on her opens it: talk, look at your screen,
// a few of her moves, her modes as switches, and the way to all her settings (menu.js). Over a
// dimmed screen (blurred too, where the phone can: Overlay.kt), so it reads over any app.

import { scrollCue } from './scroll-cue.js';

const LABELS = {
  es: {
    title: 'Capri', moves: 'Movimientos', modes: 'Modos', all: 'Todos los ajustes', app: 'Abrir la app',
    pause: 'Pausa (se va y vuelve)',
    wardrobe: 'Vestirla', chat: 'Hablar', look: 'Mira mi pantalla', live: 'Ver en vivo', teleport: 'Teleport', satellite: 'Satélite', hide: 'Guardarla', show: 'Sacarla',
    hop: 'Brincar', spin: 'Girar', stretch: 'Estirarse', victory: 'Victoria', zap: 'Rayo', split: 'Split',
    ghost: 'Fantasma', icon: 'Ícono', float: 'Sin gravedad', gamer: 'Gamer',
    ghostHow: 'tus toques la atraviesan (menos su cara)', iconHow: 'solo su máscara', floatHow: 'se queda donde la pones', gamerHow: 'chiquita, para jugar', liveHow: 'comenta lo que ves', together: 'Ver juntos', togetherHow: 'Comenta tus videos mientras los ves', gamerTools: 'Herramientas para jugar', optimizer: 'Optimizador', optimizerHow: 'Cierra tareas de Capri, limpia su caché y baja efectos. No promete más FPS. Cambia Rendimiento a «Ligero» (puedes volver en Ajustes).', optimizerDone: 'Listo: Capri quedó ligera.', notepad: 'Bloc de notas', notePlaceholder: 'Apunta algo para tu partida…', saveNote: 'Guardar nota', clearNote: 'Borrar',
  },
  en: {
    title: 'Capri', moves: 'Moves', modes: 'Modes', all: 'All settings', app: 'Open the app',
    pause: 'Pause (she leaves and returns)',
    wardrobe: 'Dress her', chat: 'Talk', look: 'Look at my screen', live: 'Watch live', teleport: 'Teleport', satellite: 'Satellite', hide: 'Put her away', show: 'Bring her out',
    hop: 'Hop', spin: 'Spin', stretch: 'Stretch', victory: 'Victory', zap: 'Zap', split: 'Split',
    ghost: 'Ghost', icon: 'Icon', float: 'No gravity', gamer: 'Gamer',
    ghostHow: 'your taps go through her (not her face)', iconHow: 'just her mask', floatHow: 'stays where you put her', gamerHow: 'tiny, for playing', liveHow: 'comments on what you see', together: 'Watch together', togetherHow: 'Comments on your videos while you watch them', gamerTools: 'Gaming tools', optimizer: 'Optimizer', optimizerHow: 'Closes Capri tasks, clears her cache and lowers effects. It does not promise more FPS. Sets Performance to “Light” (change it back in Settings).', optimizerDone: 'Done: Capri is lighter.', notepad: 'Notepad', notePlaceholder: 'Jot something for your game…', saveNote: 'Save note', clearNote: 'Clear',
  },
  fr: {
    title: 'Capri', moves: 'Mouvements', modes: 'Modes', all: 'Tous les réglages', app: 'Ouvrir l’appli',
    pause: 'Pause (elle part et revient)',
    wardrobe: 'L’habiller', chat: 'Parler', look: 'Regarde mon écran', live: 'En direct', teleport: 'Téléport', satellite: 'Satellite', hide: 'La ranger', show: 'La sortir',
    hop: 'Sauter', spin: 'Tourner', stretch: 'S’étirer', victory: 'Victoire', zap: 'Éclair', split: 'Grand écart',
    ghost: 'Fantôme', icon: 'Icône', float: 'Sans gravité', gamer: 'Gamer',
    ghostHow: 'tes touchers la traversent (sauf son visage)', iconHow: 'juste son masque', floatHow: 'reste où tu la poses', gamerHow: 'toute petite, pour jouer', liveHow: 'commente ce que tu vois', together: 'Regarder ensemble', togetherHow: 'Commente tes vidéos pendant que tu les regardes', gamerTools: 'Outils de jeu', optimizer: 'Optimiseur', optimizerHow: 'Ferme les tâches de Capri, vide son cache et réduit les effets. Aucun gain de FPS garanti. Passe Performances en « Léger » (retour possible dans Réglages).', optimizerDone: 'C’est fait : Capri est plus légère.', notepad: 'Bloc-notes', notePlaceholder: 'Note quelque chose pour ta partie…', saveNote: 'Enregistrer', clearNote: 'Effacer',
  },
  pt: {
    title: 'Capri', moves: 'Movimentos', modes: 'Modos', all: 'Todos os ajustes', app: 'Abrir o app',
    pause: 'Pausa (ela sai e volta)',
    wardrobe: 'Vestir', chat: 'Conversar', look: 'Olha minha tela', live: 'Ver ao vivo', teleport: 'Teleporte', satellite: 'Satélite', hide: 'Guardar', show: 'Mostrar',
    hop: 'Pular', spin: 'Girar', stretch: 'Espreguiçar', victory: 'Vitória', zap: 'Raio', split: 'Espacate',
    ghost: 'Fantasma', icon: 'Ícone', float: 'Sem gravidade', gamer: 'Gamer',
    ghostHow: 'seus toques passam por ela (menos o rosto)', iconHow: 'só a máscara', floatHow: 'fica onde você põe', gamerHow: 'pequenininha, pra jogar', liveHow: 'comenta o que você vê', together: 'Ver juntos', togetherHow: 'Comenta seus vídeos enquanto você assiste', gamerTools: 'Ferramentas para jogar', optimizer: 'Otimizador', optimizerHow: 'Fecha tarefas da Capri, limpa o cache e reduz efeitos. Não promete mais FPS. Muda Desempenho para «Leve» (volte nos Ajustes).', optimizerDone: 'Pronto: Capri ficou leve.', notepad: 'Bloco de notas', notePlaceholder: 'Anote algo para a partida…', saveNote: 'Salvar nota', clearNote: 'Apagar',
  },
  ru: {
    title: 'Капри', moves: 'Движения', modes: 'Режимы', all: 'Все настройки', app: 'Открыть приложение',
    pause: 'Пауза (уходит и возвращается)',
    wardrobe: 'Наряды', chat: 'Поговорить', look: 'Посмотри на экран', live: 'Смотреть вживую', teleport: 'Телепорт', satellite: 'Спутник', hide: 'Убрать', show: 'Вернуть',
    hop: 'Прыжок', spin: 'Кружиться', stretch: 'Потянуться', victory: 'Победа', zap: 'Молния', split: 'Шпагат',
    ghost: 'Призрак', icon: 'Иконка', float: 'Без гравитации', gamer: 'Игровой',
    ghostHow: 'касания проходят сквозь неё (кроме лица)', iconHow: 'только маска', floatHow: 'остаётся, где поставишь', gamerHow: 'крошечная, для игр', liveHow: 'комментирует, что видишь', together: 'Смотреть вместе', togetherHow: 'Комментирует твои видео, пока ты смотришь', gamerTools: 'Инструменты для игры', optimizer: 'Оптимизатор', optimizerHow: 'Закрывает задачи Капри, очищает кэш и снижает эффекты. Больше FPS не обещаем. Переключает «Производительность» на «Лёгкий» (вернуть можно в Настройках).', optimizerDone: 'Готово: Капри стала легче.', notepad: 'Блокнот', notePlaceholder: 'Запиши что-нибудь для игры…', saveNote: 'Сохранить', clearNote: 'Очистить',
  },
  vi: {
    title: 'Capri', moves: 'Động tác', modes: 'Chế độ', all: 'Tất cả cài đặt', app: 'Mở ứng dụng',
    pause: 'Tạm nghỉ (cô ấy đi rồi quay lại)',
    wardrobe: 'Mặc đồ cho cô ấy', chat: 'Nói chuyện', look: 'Nhìn màn hình', live: 'Xem trực tiếp', teleport: 'Dịch chuyển', satellite: 'Vệ tinh', hide: 'Cất cô ấy đi', show: 'Gọi cô ấy ra',
    hop: 'Nhảy', spin: 'Xoay', stretch: 'Vươn vai', victory: 'Chiến thắng', zap: 'Chích điện', split: 'Phân thân',
    ghost: 'Bóng ma', icon: 'Biểu tượng', float: 'Không trọng lực', gamer: 'Game',
    ghostHow: 'chạm xuyên qua cô ấy (trừ mặt)', iconHow: 'chỉ mặt nạ', floatHow: 'ở yên chỗ bạn đặt', gamerHow: 'nhỏ xíu, để chơi game', liveHow: 'bình luận những gì bạn xem', together: 'Xem cùng nhau', togetherHow: 'Bình luận video của bạn khi bạn xem', gamerTools: 'Công cụ chơi game', optimizer: 'Tối ưu', optimizerHow: 'Đóng tác vụ của Capri, xóa bộ nhớ đệm và giảm hiệu ứng. Không hứa tăng FPS. Đặt Hiệu năng thành «Nhẹ» (đổi lại trong Cài đặt).', optimizerDone: 'Xong: Capri đã nhẹ hơn.', notepad: 'Sổ ghi chú', notePlaceholder: 'Ghi chú cho ván chơi…', saveNote: 'Lưu ghi chú', clearNote: 'Xóa',
  },
  ja: {
    title: 'Capri', moves: 'モーション', modes: 'モード', all: 'すべての設定', app: 'アプリを開く',
    pause: '一時停止（いなくなって戻る）',
    wardrobe: '着せ替え', chat: '話す', look: '画面を見て', live: 'ライブで見る', teleport: 'テレポート', satellite: '衛星', hide: 'しまう', show: '出てきて',
    hop: 'ジャンプ', spin: 'スピン', stretch: 'ストレッチ', victory: 'ビクトリー', zap: 'ザップ', split: '分身',
    ghost: 'ゴースト', icon: 'アイコン', float: '無重力', gamer: 'ゲーマー',
    ghostHow: 'タッチがすり抜ける（顔以外）', iconHow: 'マスクだけ', floatHow: '置いた場所にとどまる', gamerHow: 'ゲーム用に小さく', liveHow: '見ているものにコメント', together: '一緒に見る', togetherHow: '見ながら動画にコメントするよ', gamerTools: 'ゲームツール', optimizer: '最適化', optimizerHow: 'Capriのタスクを閉じ、キャッシュを消して効果を下げます。FPSは保証しません。 パフォーマンスを「ライト」に変更します（設定で戻せます）。', optimizerDone: '完了：Capriを軽量化しました。', notepad: 'メモ帳', notePlaceholder: 'ゲームのメモ…', saveNote: '保存', clearNote: '消去',
  },
  de: {
    title: 'Capri', moves: 'Moves', modes: 'Modi', all: 'Alle Einstellungen', app: 'App öffnen',
    pause: 'Pause (sie geht und kommt zurück)',
    wardrobe: 'Zieh sie an', chat: 'Reden', look: 'Schau auf meinen Bildschirm', live: 'Live zuschauen', teleport: 'Teleportieren', satellite: 'Satellit', hide: 'Wegpacken', show: 'Rausholen',
    hop: 'Hüpfen', spin: 'Drehen', stretch: 'Strecken', victory: 'Sieg', zap: 'Zap', split: 'Teilen',
    ghost: 'Geist', icon: 'Icon', float: 'Schwerelos', gamer: 'Gamer',
    ghostHow: 'Berührungen gehen durch sie (nicht ihr Gesicht)', iconHow: 'nur ihre Maske', floatHow: 'bleibt, wo du sie hinsetzt', gamerHow: 'winzig, zum Spielen', liveHow: 'kommentiert, was du siehst', together: 'Zusammen schauen', togetherHow: 'Kommentiert deine Videos, während du sie schaust', gamerTools: 'Spiele-Werkzeuge', optimizer: 'Optimierer', optimizerHow: 'Schließt Capri-Aufgaben, leert den Cache und senkt Effekte. Keine FPS-Garantie. Stellt Leistung auf „Leicht“ (in den Einstellungen änderbar).', optimizerDone: 'Fertig: Capri ist leichter.', notepad: 'Notizblock', notePlaceholder: 'Notiz für dein Spiel…', saveNote: 'Notiz speichern', clearNote: 'Löschen',
  },
  it: {
    title: 'Capri', moves: 'Mosse', modes: 'Modalità', all: 'Tutte le impostazioni', app: 'Apri l’app',
    pause: 'Pausa (se ne va e torna)',
    wardrobe: 'Vestila', chat: 'Parla', look: 'Guarda lo schermo', live: 'Guarda dal vivo', teleport: 'Teletrasporto', satellite: 'Satellite', hide: 'Mettila via', show: 'Falla uscire',
    hop: 'Salto', spin: 'Giro', stretch: 'Stiracchiata', victory: 'Vittoria', zap: 'Scossa', split: 'Sdoppiati',
    ghost: 'Fantasma', icon: 'Icona', float: 'Senza gravità', gamer: 'Gamer',
    ghostHow: 'i tocchi la attraversano (non il viso)', iconHow: 'solo la maschera', floatHow: 'resta dove la metti', gamerHow: 'piccolissima, per giocare', liveHow: 'commenta quello che vedi', together: 'Guardiamo insieme', togetherHow: 'Commenta i tuoi video mentre li guardi', gamerTools: 'Strumenti di gioco', optimizer: 'Ottimizzatore', optimizerHow: 'Chiude i processi di Capri, svuota la cache e riduce gli effetti. Nessun FPS garantito. Imposta Prestazioni su «Leggero» (puoi tornare indietro in Impostazioni).', optimizerDone: 'Fatto: Capri è più leggera.', notepad: 'Blocco note', notePlaceholder: 'Scrivi una nota per la partita…', saveNote: 'Salva nota', clearNote: 'Cancella',
  },
};

// little line drawings for the big buttons, in her HUD's stroke
const ICONS = {
  chat: '<path d="M4 5h16v10H9l-5 4z"/>',
  look: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  teleport: '<path d="M4 20 20 4M14 4h6v6M4 10V4h6"/>',
  satellite: '<path d="m13 7 4 4M5 15l4 4M9 11l4 4M15 5l4 4-6 6-4-4z"/><path d="M3 21c0-3 1-5 3-6"/>',
  hide: '<path d="M4 7h16v13H4zM2 4h20v3H2zM10 11h4"/>',
  wardrobe: '<path d="M12 6a2 2 0 1 1 2 2c-1 0-2 1-2 2l9 6v2H3v-2l9-6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

export class QuickMenu {
  // `host`: { cfg(), lang(), sync(), setConfig(patch), command(name, payload), perform(name), full(at), openApp(), blur(on), wardrobe() }
  constructor(host) {
    this.host = host;
    this.el = document.createElement('nav');
    this.el.className = 'cmenu qmenu';
    this.el.hidden = true;
    this.el.setAttribute('role', 'menu');
    this.shade = document.createElement('div');
    this.shade.className = 'cmenu-shade qmenu-shade';
    this.shade.hidden = true;
    this.shade.addEventListener('click', () => this.close());
    const add = () => document.body.append(this.shade, this.el);
    if (document.body) add();
    else document.addEventListener('DOMContentLoaded', add, { once: true });
  }

  get isOpen() {
    return !this.el.hidden;
  }

  open(at) {
    this.at = at || null;
    this.render();
    this.el.hidden = false;
    this.shade.hidden = false;
    this.place(); // (again, now that it has a size: hidden, it measured 0 and went off-center)
    this.host.blur(true);
  }

  close({ keepBlur = false } = {}) {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.shade.hidden = true;
    if (!keepBlur) this.host.blur(false);
  }

  render() {
    const t = LABELS[this.host.lang()] || LABELS.en;
    const cfg = this.host.cfg();
    const visible = cfg.visible !== false;
    this.el.replaceChildren();

    const head = document.createElement('div');
    head.className = 'qmenu__head';
    head.innerHTML = '<span class="qmenu__title"></span><span class="qmenu__sync"></span>';
    head.querySelector('.qmenu__title').textContent = `// ${t.title}`;
    head.querySelector('.qmenu__sync').textContent = this.host.sync() || '';
    this.el.append(head);

    // what you most often hold her for: big buttons
    const big = document.createElement('div');
    big.className = 'qmenu__big';
    const action = (id, label, run, close = true) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qmenu__btn';
      b.innerHTML = `${icon(id)}<span></span>`;
      b.querySelector('span').textContent = label;
      b.addEventListener('click', () => {
        if (close) this.close();
        run();
      });
      return b;
    };
    big.append(
      action('chat', t.chat, () => this.host.command('chat')),
      action('look', t.look, () => this.host.command('look')),
      action('teleport', t.teleport, () => this.host.command('teleport')),
      action('satellite', t.satellite, () => this.host.command('satellite')),
      action('wardrobe', t.wardrobe, () => this.host.wardrobe?.()),
      action('hide', visible ? t.hide : t.show, () => this.host.toggleVisible()),
    );
    this.el.append(big);

    // a few of her moves, played right away (the menu stays, for another)
    this.el.append(this.label(t.moves));
    const moves = document.createElement('div');
    moves.className = 'qmenu__chips';
    for (const name of ['hop', 'spin', 'stretch', 'victory', 'zap', 'split']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qmenu__chip';
      b.textContent = t[name];
      b.addEventListener('click', () => {
        this.close();
        setTimeout(() => this.host.perform(name), 120);
      });
      moves.append(b);
    }
    this.el.append(moves);

    // (1.13.0) a pause: she goes away for a while and comes back
    this.el.append(this.label(t.pause));
    const pauses = document.createElement('div');
    pauses.className = 'qmenu__chips';
    for (const m of [5, 15, 30, 60]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qmenu__chip';
      b.textContent = m >= 60 ? `${m / 60} h` : `${m} min`;
      b.addEventListener('click', () => {
        this.close();
        this.host.pause?.(m);
      });
      pauses.append(b);
    }
    this.el.append(pauses);

    // her modes, as switches
    this.el.append(this.label(t.modes));
    const modes = document.createElement('div');
    modes.className = 'qmenu__modes';
    const toggle = (key, label, how, on, set, closeAfter = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qmenu__mode';
      b.setAttribute('role', 'menuitemcheckbox');
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('is-on', on);
      b.innerHTML = '<span class="qmenu__box"></span><span class="qmenu__mode-text"><b></b><small></small></span>';
      b.querySelector('b').textContent = label;
      b.querySelector('small').textContent = how;
      b.addEventListener('click', () => {
        set(!on);
        if (closeAfter && !on) this.close();
        else setTimeout(() => this.isOpen && this.render(), 60);
      });
      modes.append(b);
    };
    toggle('live', t.live, t.liveHow, Boolean(cfg.watchScreen), (v) => this.host.command('watchScreen', { on: v }), true);
    // (1.18.0) Ver juntos: the sound and the picture of what plays (watchScreen asks Android's capture dialog first, as «Ver en vivo»)
    toggle('together', t.together, t.togetherHow, Boolean(cfg.reactMode), (v) => { if (v) this.host.command('watchScreen', { on: true }); this.host.setConfig({ reactMode: v }); }, true);
    toggle('ghost', t.ghost, t.ghostHow, Boolean(cfg.ghost), (v) => this.host.setConfig({ ghost: v }));
    toggle('icon', t.icon, t.iconHow, Boolean(cfg.icon), (v) => this.host.setConfig({ icon: v, ...(v && { visible: true }) }), true);
    toggle('float', t.float, t.floatHow, Boolean(cfg.float), (v) => this.host.setConfig({ float: v }));
    toggle('gamer', t.gamer, t.gamerHow, Boolean(cfg.gamer), (v) => this.host.setConfig({ gamer: v }), true);
    this.el.append(modes);

    // Herramientas que solo aparecen mientras está activo el modo gamer.
    if (cfg.gamer) {
      this.el.append(this.label(t.gamerTools));
      const tools = document.createElement('div');
      tools.className = 'qmenu__chips';
      const optimize = document.createElement('button');
      optimize.type = 'button'; optimize.className = 'qmenu__chip'; optimize.textContent = t.optimizer;
      optimize.title = t.optimizerHow;
      optimize.addEventListener('click', () => this.optimize(t));
      tools.append(optimize);
      const notes = document.createElement('button');
      notes.type = 'button'; notes.className = 'qmenu__chip'; notes.textContent = t.notepad;
      notes.addEventListener('click', () => this.noteEditor(t));
      tools.append(notes);
      this.el.append(tools);
    }

    // and everything else
    const foot = document.createElement('div');
    foot.className = 'qmenu__foot';
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'qmenu__all';
    all.textContent = `${t.all} ›`;
    all.addEventListener('click', () => {
      this.close({ keepBlur: true });
      this.host.full(this.at);
    });
    const app = document.createElement('button');
    app.type = 'button';
    app.className = 'qmenu__app';
    app.textContent = `${t.app} ↗`;
    app.addEventListener('click', () => {
      this.close();
      this.host.openApp();
    });
    foot.append(all, app);
    this.el.append(foot);
    this.place();
    scrollCue(this.el); // (a bar you can see when it doesn't all fit: a phone on its side)
  }

  label(text) {
    const l = document.createElement('div');
    l.className = 'qmenu__label';
    l.textContent = text;
    return l;
  }

  async optimize(t) {
    // Solo toca recursos de Capri; no promete liberar memoria de otras apps ni más FPS.
    try { await this.host.command('gamerOptimize', { ownOnly: true }); } catch {}
    try { this.host.setConfig({ perfMode: 'lite' }); } catch {}
    try { const cacheApi = globalThis.caches; const keys = await cacheApi?.keys?.() || []; await Promise.all(keys.map((k) => cacheApi.delete(k))); } catch {}
    try { localStorage.setItem('capri.gamer.optimizedAt', String(Date.now())); } catch {}
    this.el.dataset.notice = t.optimizerDone;
    this.render();
  }

  noteEditor(t) {
    const wrap = document.createElement('div');
    wrap.className = 'qmenu__note';
    const area = document.createElement('textarea');
    area.rows = 4; area.maxLength = 1200; area.placeholder = t.notePlaceholder;
    try { area.value = localStorage.getItem('capri.gamer.note') || ''; } catch {}
    const row = document.createElement('div'); row.className = 'qmenu__chips';
    const save = document.createElement('button'); save.type = 'button'; save.className = 'qmenu__chip'; save.textContent = t.saveNote;
    save.addEventListener('click', () => { try { localStorage.setItem('capri.gamer.note', area.value.slice(0, 1200)); } catch {} this.close(); });
    const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'qmenu__chip'; clear.textContent = t.clearNote;
    clear.addEventListener('click', () => { area.value = ''; try { localStorage.removeItem('capri.gamer.note'); } catch {} });
    row.append(save, clear); wrap.append(area, row);
    this.el.append(this.label(t.notepad), wrap);
    area.focus();
  }

  // centered across the screen, a little above the middle: one thumb reaches all of it
  place() {
    const r = this.el.getBoundingClientRect();
    const w = r.width || 320;
    const h = Math.min(r.height || 480, innerHeight - 32);
    const x = Math.max(12, (innerWidth - w) / 2);
    const y = Math.max(16, Math.min(innerHeight - h - 16, (innerHeight - h) * 0.42));
    this.el.style.left = `${Math.round(x)}px`;
    this.el.style.top = `${Math.round(y)}px`;
  }
}
