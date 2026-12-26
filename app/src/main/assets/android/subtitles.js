// «Subtítulos» (1.18): «Capri, ponle subtítulos a un video». You pick the video yourself in the system's own file window (so she needs
// no permission to your gallery), its sound is cut into 60 s pieces ON THE DEVICE (SubsAudio.kt on Android, subs.rs on a PC) and
// each piece goes, as sound only, to her ear: Gemini with your own key (the same one that hears your videos). The cues come back
// with their times, subtitles-core.js tidies them and she saves a .srt and a .vtt in Descargas/Capri. The video never leaves the device.
//   subtitlesMode({ lang }) → { ask(said) }   registered as window.dev.subtitles (host.js)

import { call, on } from './native.js';
import * as K from './subtitles-core.js';

const PACE_MS = 2500;      // between two pieces: a free Gemini key allows about 15 asks a minute
const RETRY_MS = 20000;    // a piece that found her ear busy waits this long, once
const PICK_WAIT_MS = 5 * 60000;

const b64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function subtitlesMode({ lang }) {
  const t = () => K.wordsOf(lang());
  let busy = false;

  const say = (line, face = 'look', hold = 6000) => window.dev?.panel?.say({ kind: 'info', face, line, hold });
  function deliver(line, face = 'smug') {
    const chat = window.dev?.chat;
    if (chat?.open) {
      chat.panel?.stream?.(line, { done: true });
      chat.panel?.setFace?.(face);
      chat.remember?.({ role: 'assistant', content: line });
      return;
    }
    say(line, face, Math.max(9000, line.length * 60));
  }

  /** The picked video's sound as { name, chunks, seconds } (Android answers later with the event «subs:ready»; a PC answers at once). */
  async function pick() {
    const waiting = new Promise((resolve) => {
      let off = () => {};
      const timer = setTimeout(() => { off(); resolve(null); }, PICK_WAIT_MS);
      off = on('subs:ready', (r) => { clearTimeout(timer); off?.(); resolve(r || null); }) || (() => {});
    });
    const first = await call('subs:pick').catch(() => null);
    if (first && typeof first.chunks === 'number') return first;
    if (first && first.cancelled) return null;
    return waiting;
  }

  async function run(q) {
    const ear = async (audio, index, count, last) => {
      const send = () => window.host.hearSay({ audio, format: 'wav', persona: K.PERSONA, prompt: K.chunkPrompt({ target: q.target, index, count, last }) });
      let r = await new Promise((ok) => ok(send())).catch(() => null);
      if (r && !r.ok && r.code === 'busy') { await sleep(RETRY_MS); r = await new Promise((ok) => ok(send())).catch(() => null); }
      return r;
    };
    try {
      const keys = await new Promise((ok) => ok(window.host.getConfig?.())).then((c) => c?.keys || []).catch(() => null);
      if (keys && !keys.includes('gemini')) return deliver(t().noear, 'aside');
      const got = await pick();
      if (!got || got.cancelled) return deliver(t().nofile, 'aside');
      if (got.error || !got.chunks) return deliver(t().nosound, 'aside');
      const plan = K.plan(got.seconds || got.chunks * K.CHUNK_SECONDS);
      const count = Math.min(got.chunks, plan.count);
      let cues = [];
      let failed = 0;
      let last = '';
      for (let i = 0; i < count; i++) {
        say(K.fill(t().progress, { i: i + 1, n: count }), 'look', 4000);
        const audio = await call('subs:chunk', { i }).catch(() => null);
        if (!audio) { failed++; continue; }
        const r = await ear(audio, i, count, last);
        if (r?.code === 'noear') return deliver(t().noear, 'aside');
        if (!r?.ok) { failed++; if (failed >= Math.max(2, Math.ceil(count / 2))) return deliver(t().ai, 'aside'); continue; }
        const piece = K.parseCues(r.text, i * K.CHUNK_SECONDS);
        cues = cues.concat(piece);
        if (piece.length) last = piece[piece.length - 1].t;
        if (i < count - 1) await sleep(PACE_MS);
      }
      const clean = K.tidy(cues, plan.used || Infinity);
      if (!clean.length) return deliver(failed ? t().ai : t().empty, 'aside');
      const base = `capri-subs-${K.baseName(got.name)}`;
      const srt = await call('image:save', { name: `${base}.srt`, b64: b64(K.toSrt(clean)) }).catch(() => null);
      const vtt = await call('image:save', { name: `${base}.vtt`, b64: b64(K.toVtt(clean)) }).catch(() => null);
      const extra = (plan.cut ? t().cutNote : '') + (failed ? t().partial : '');
      if (!srt?.saved && !vtt?.saved) return deliver(`${K.fill(t().doneNoSave, { n: clean.length, name: got.name || '' })}${extra}`, 'aside');
      deliver(`${K.fill(t().done, { n: clean.length, name: got.name || '', file: srt?.file || `${base}.srt`, file2: vtt?.file || `${base}.vtt` })}${extra}\n${t().tip}`, 'smug');
    } catch {
      deliver(t().ai, 'aside');
    } finally {
      call('subs:clear').catch(() => {});
      busy = false;
    }
  }

  return {
    /** «ponle subtítulos a un video» → { line, face }; the rest happens while you pick and she listens. */
    ask(said) {
      const q = K.askedSubtitles(said);
      if (!q) return null;
      if (busy) return { line: t().busy, face: 'look' };
      busy = true;
      run(q);
      return { line: t().pick, face: 'look' };
    },
  };
}
