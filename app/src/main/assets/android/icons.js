// Line icons for the WebView pages (icon-spec: one style, like the bottom bar's icons).
// 24x24 grid, stroke 2, round caps and joins, no fill (a few loose dots may be filled), currentColor.
// Classic script, so a page loads it with <script src="icons.js"> before its own scripts; a module can
// also `import './icons.js'` (it runs once: the guard keeps a second load from redoing it).
//
//   CapriIcons.svg('camera', 18)  -> '<svg class="ci" ...>' (a string, for innerHTML / template strings)
//   CapriIcons.el('camera', 18)   -> the same as an element (the svg itself, for append())
//   CapriIcons.svg('heart', 18, { fill: true })  -> filled, for a state that is on (liked, selected)

(function () {
  if (window.CapriIcons) return;

  const P = {
    // from icon-spec.md
    camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/>',
    clip: '<path d="M20 11.5 12.2 19.3a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-8 8a1.5 1.5 0 0 1-2.1-2.1l7.1-7.1"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M14.6 14.6 20 20"/>',
    clapper: '<path d="M4 10h16v9H4z"/><path d="M4 10 5.5 5.5l14.5 2.5-.4 2M8.7 6.3l2 3.5M13.4 7.1l2 3.3"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.7a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 2"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
    send: '<path d="M4 12 20 4l-4.5 16-4-6.5z"/><path d="M11.5 13.5 20 4"/>',
    mic: '<rect x="9" y="3.5" width="6" height="10" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
    edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
    trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
    folder: '<path d="M3.5 6.5h6l2 2.5h9v10h-17z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    'bell-off': '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="M4 4l16 16"/>',
    heart: '<path d="M12 20S4 14.8 4 9.5A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 20 9.5C20 14.8 12 20 12 20z"/>',
    flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>',
    sparkle: '<path d="M12 3.5 13.8 10.2 20.5 12l-6.7 1.8L12 20.5l-1.8-6.7L3.5 12l6.7-1.8z"/>',

    // more, drawn with the same rules
    again: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    back: '<path d="M14.5 6 8.5 12l6 6"/>',
    'chev-right': '<path d="M9.5 6l6 6-6 6"/>',
    'chev-down': '<path d="M6 9.5l6 6 6-6"/>',
    'chev-up': '<path d="M6 14.5l6-6 6 6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>',
    prev: '<path d="M6 5.5v13"/><path d="M18.5 5.5 9 12l9.5 6.5z"/>',
    next: '<path d="M18 5.5v13"/><path d="M5.5 5.5 15 12l-9.5 6.5z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    rewind: '<path d="M11 6 4.5 12 11 18M19 6l-6.5 6 6.5 6"/>',
    shuffle: '<path d="M4 7h3.5c4 0 4.5 10 8.5 10H20M4 17h3.5c1.6 0 2.6-1.8 3.3-3.8M13.5 9.5C14.2 7.7 15.2 7 16.5 7H20"/><path d="M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
    repeat: '<path d="M5 11V9a3 3 0 0 1 3-3h10l-2.5-2.5M19 13v2a3 3 0 0 1-3 3H6l2.5 2.5"/>',
    jump: '<circle cx="12" cy="13" r="7.5"/><path d="M12 13V9M9.5 3h5"/>',
    squeeze: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
    reset: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    device: '<rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M9 20h6M12 16v4"/>',
    volume: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    'volume-off': '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5 21 14.5M21 9.5 16 14.5"/>',
    'external': '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',

    // the games' tiles (one or two strokes each; the pieces inside a game are not icons and stay as they are)
    pawn: '<circle cx="12" cy="7" r="2.8"/><path d="M9.5 11.5h5l1 8h-7zM7.5 20h9"/>',
    bomb: '<circle cx="11" cy="13.5" r="5.5"/><path d="M14.8 9.7 17.5 7M17.5 4.5l1 1"/>',
    spade: '<path d="M12 3.5 5 13.5a3.7 3.7 0 0 0 6.5 2.5L10.5 20.5h3l-1-4.5a3.7 3.7 0 0 0 6.5-2.5z"/>',
    grid: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>',
    paddle: '<rect x="3.5" y="8" width="2.5" height="8" rx="1"/><circle cx="15" cy="12" r="2.5"/>',
    fist: '<rect x="6.5" y="8" width="11" height="10" rx="3"/><path d="M9.5 8V5.5M12.5 8V5M15.5 8V5.5"/>',
    ring: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>',
    cards: '<rect x="4" y="5" width="7" height="14" rx="1.5"/><rect x="13" y="5" width="7" height="14" rx="1.5"/>',
    diamond: '<path d="M12 3.5 20.5 12 12 20.5 3.5 12z"/><path d="M12 8.5 15.5 12 12 15.5 8.5 12z"/>',
    bolt: '<path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H13z"/>',
    hash: '<path d="M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/>',
    updown: '<path d="M8 20V5M4.5 8.5 8 5l3.5 3.5M16 4v15M12.5 15.5 16 19l3.5-3.5"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5-4-5-1.5S10 9 12 9zM12 9c1.5-3.5 5-4 5-1.5S14 9 12 9z"/>',
    quad: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/>',
    die: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/>',
    matrix: '<rect x="4" y="4" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="4" width="4.5" height="4.5" rx="1"/><rect x="15.5" y="4" width="4.5" height="4.5" rx="1"/><rect x="4" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="15.5" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="4" y="15.5" width="4.5" height="4.5" rx="1"/><rect x="9.75" y="15.5" width="4.5" height="4.5" rx="1"/><rect x="15.5" y="15.5" width="4.5" height="4.5" rx="1"/>',
    brackets: '<path d="M9 4H6v16h3M15 4h3v16h-3"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    wave: '<path d="M3 12c2-4 4-4 6 0s4 4 6 0 3-3 6 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
    gallows: '<path d="M5 20h14M8 20V4h7v3"/><circle cx="15" cy="10.5" r="2.2"/><path d="M15 13v3"/>',
    blocks: '<path d="M4 4h5v5H4zM9 9h5v5H9zM14 14h6v6h-6z"/>',
    pinball: '<circle cx="12" cy="9" r="5"/><path d="M5 20l5-3M19 20l-5-3"/>',
    bricks: '<rect x="3.5" y="4" width="7" height="4" rx="1"/><rect x="13.5" y="4" width="7" height="4" rx="1"/><circle cx="12" cy="15" r="2.2"/>',
    pillars: '<path d="M5 3v7M5 14v7M19 3v5M19 13v8"/><circle cx="12" cy="12" r="1.8"/>',
    nine: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
    blade: '<path d="M19.5 4.5 9 15l-2-2L17.5 2.5zM7 13l-3 3 4 4 3-3M5.5 18.5 3 21"/>',
    cube: '<path d="M12 3 20 7.5v9L12 21 4 16.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  };

  function svg(name, size = 18, opts = {}) {
    const body = P[name];
    if (!body) return '';
    const fill = opts.fill ? ' fill="currentColor"' : ' fill="none"';
    return `<svg class="ci" style="vertical-align:-3px" width="${size}" height="${size}" viewBox="0 0 24 24"${fill} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  function el(name, size = 18, opts = {}) {
    const span = document.createElement('span');
    span.className = 'ci-wrap';
    span.innerHTML = svg(name, size, opts);
    return span.firstElementChild ? span.firstElementChild : span;
  }

  window.CapriIcons = { svg, el, names: () => Object.keys(P) };
})();
