// Apply the app's still-mode preference to an independent page.
export function applyPageMotion() {
  let config = {};
  try { config = JSON.parse(window.CapriPage?.info?.() || window.CapriCloset?.config?.() || '{}'); } catch {}
  const still = config.motion === 'off';
  document.documentElement.dataset.motion = still ? 'off' : '';
  // (1.16) modo ligero / ultra ligero: pages keep only the short, cheap moves (html[data-lite])
  document.documentElement.dataset.lite = config.lite || still ? '1' : '';
  return still;
}
