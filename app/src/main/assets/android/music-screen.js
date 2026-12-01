import { applyPageMotion } from './motion-page.js';
import { mountMusic } from './music-player.js';

applyPageMotion();
const info = JSON.parse(window.CapriPage.info());
document.documentElement.lang = info.lang;
let id = 0;
const callbacks = new Map();
window.capriMusicReply = (key, json) => {
  const pending = callbacks.get(key);
  if (!pending) return;
  callbacks.delete(key);
  const result = JSON.parse(json);
  if (result.ok) pending.resolve(result.value);
  else pending.reject(new Error(result.error || 'error'));
};
const call = (op, value = {}) => new Promise((resolve, reject) => {
  callbacks.set(++id, { resolve, reject });
  window.CapriPage.music(id, op, JSON.stringify(value));
});
const player = mountMusic(document.querySelector('#music'), { call, lang: info.lang, source: info.source, query: info.game });
window.capriMusicImported = () => player.importDone();
// inside the app's music tab (?embed): no screen of its own to go back from
const embedded = new URLSearchParams(location.search).has('embed');
document.body.classList.toggle('music-embedded', embedded);
window.capriMusicImportFailed = () => player.importFailed();
document.querySelector('#musicBack').addEventListener('click', () => window.CapriPage.done());
window.capriMusicShown = () => player.show();
window.capriMusicFind = (text) => player.find(text);
window.addEventListener('pagehide', () => player.close(), { once: true });
