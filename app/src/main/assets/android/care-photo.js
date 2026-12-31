// (1.18) The photo of a warranty (the ticket or the invoice): kept ONLY on this device, in this app's own IndexedDB («capri-care»),
// shrunk to at most 1280 px. It is never uploaded, never in the account copy and never shown to her AI. One photo per warranty, at most MAX_PHOTOS.
// care.js asks for it, care-page.js shows it. Tests give their own store with useStore().
export const MAX_PHOTOS = 40;
const MAX_SIDE = 1280;

const DB = 'capri-care';
const OS = 'photos';
let store = null; // { get(id), put(id, dataUrl), del(id), count() } (tests put their own)
export const useStore = (s) => { store = s; };

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(OS);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const run = async (mode, fn) => {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OS, mode);
      const out = fn(tx.objectStore(OS));
      tx.oncomplete = () => resolve(out.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
};
const real = {
  get: (id) => run('readonly', (s) => s.get(id)),
  put: (id, v) => run('readwrite', (s) => s.put(v, id)),
  del: (id) => run('readwrite', (s) => s.delete(id)),
  count: () => run('readonly', (s) => s.count()),
};
const st = () => store || real;

/** The stored photo as a data URL, or null. */
export async function getPhoto(id) { try { return (await st().get(id)) || null; } catch { return null; } }
/** Keeps the photo (data URL). false when it can't be kept (full, blocked) or it is not a JPEG/PNG picture. */
export async function putPhoto(id, dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 2_500_000) return false;
  try {
    const had = await st().get(id);
    if (!had && (await st().count()) >= MAX_PHOTOS) return false;
    await st().put(id, dataUrl);
    return true;
  } catch { return false; }
}
export async function delPhoto(id) { try { await st().del(id); } catch { /* nothing kept */ } }

/** What arrives with a photo (base64 or a data URL) as a data URL no bigger than MAX_SIDE; null when it is not a picture. */
let shrinker = null; // tests give their own (there is no picture decoder in Node)
export const useShrink = (f) => { shrinker = f; };
export async function shrink(image) {
  if (shrinker) return shrinker(image);
  const src = String(image || '');
  const url = src.startsWith('data:') ? src : `data:image/jpeg;base64,${src}`;
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } catch { return null; }
}
