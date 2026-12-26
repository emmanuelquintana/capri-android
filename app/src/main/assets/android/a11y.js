// (1.17, accesibilidad) shared by the app's own full pages (chat log, closet, routines, Minecraft, Neuro, music, cast, games, recap):
// the page's language for a screen reader, names for the «‹» back buttons, a visible focus ring, and (only for pages that mark
// <html data-a11y-motion>) «reducir animaciones» from the phone. Never throws: a page works the same without it.
(() => {
  const root = document.documentElement;
  let lang = '';
  let easy = false;
  try { const info = JSON.parse(window.CapriPage.info()); lang = String(info.lang || ''); easy = info.easy === true; } catch (e) { /* no bridge here */ }
  if (lang) root.lang = lang;
  const BACK = { es: 'Volver', en: 'Back', fr: 'Retour', pt: 'Voltar', ru: 'Назад', vi: 'Quay lại', ja: '戻る', de: 'Zurück', it: 'Indietro' };
  const back = BACK[(lang || root.lang || 'es').slice(0, 2).toLowerCase()] || BACK.en;
  const label = () => {
    document.querySelectorAll('button').forEach((b) => {
      if (b.hasAttribute('aria-label') || b.hasAttribute('title')) return;
      const t = (b.textContent || '').trim();
      if (t === '‹' || t === '←' || t === '<') b.setAttribute('aria-label', back);
    });
  };
  let css = ':focus-visible{outline:2px solid #fcee0a;outline-offset:2px}';
  // (1.18) «Modo fácil»: the whole page a quarter bigger (Easy.PAGE_ZOOM on the phone)
  if (easy) css += 'html{zoom:1.25}';
  if (root.hasAttribute('data-a11y-motion')) {
    css += '@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}';
  }
  try {
    const s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  } catch (e) { /* a strict content policy: the page keeps its own styles */ }
  label();
  new MutationObserver(label).observe(document.body || root, { childList: true, subtree: true });
})();
