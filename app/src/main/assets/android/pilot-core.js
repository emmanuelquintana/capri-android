// Pilot (1.17.0): "Capri, usa mi celular para…": she looks at the screen, chooses one step, does it, and looks again. Only in the
// APK (never Play), only with Accessibility on, and only after you turned Pilot on yourself. Pure: no window, no bridge, so it
// runs in Node too (tools/tests/pilot-core.test.mjs). pilot.js does the looping.
//   PILOT_ASK:     "usa mi celular para abrir el wifi" → [1] is the goal
//   PILOT_ON / PILOT_OFF: "activa el modo piloto" / "apaga el modo piloto"
//   risky(label):  a control that sends, deletes, buys, pays or installs (she asks before pressing it)
//   parseStep(text): the AI's JSON answer as { action, label, text, say } or null
export const PILOT_ASK = /^(?:capri[, ]+)?(?:piloto|pilot|usa mi (?:celular|tel[eé]fono|m[oó]vil) para|haz en mi (?:celular|tel[eé]fono|m[oó]vil)|hazlo (?:t[uú] )?en mi (?:celular|tel[eé]fono|m[oó]vil)|use my phone to|do this on my phone|utilise mon t[eé]l[eé]phone pour|usa meu celular para|benutze mein handy,? um|usa il mio telefono per|используй мой телефон,? чтобы|スマホで)[:,]?\s+(.{4,200})$/iu;
export const PILOT_ON = /^(?:capri[, ]+)?(?:activa|enciende|prende|turn on|enable|active|ativa|aktiviere|attiva|включи)\s+(?:el )?(?:modo )?(?:piloto|pilot)(?: mode)?$/iu;
export const PILOT_OFF = /^(?:capri[, ]+)?(?:desactiva|apaga|quita|turn off|disable|d[eé]sactive|desativa|deaktiviere|disattiva|выключи)\s+(?:el )?(?:modo )?(?:piloto|pilot)(?: mode)?$/iu;

const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
// the labels a control has when pressing it can't be undone, or leaves your phone: send, delete, buy, pay, install, confirm, call
const RISKY = /(?:^|[^\p{L}])(?:enviar|envia|send|envoyer|senden|invia|отправить|gui|送信|eliminar|borrar|delete|remove|supprimer|apagar|excluir|löschen|elimina|удалить|xoa|削除|comprar|buy|purchase|order|pedir|acheter|kaufen|acquista|купить|mua|購入|pagar|pay|payer|bezahlen|paga|оплатить|thanh toan|支払|instalar|install|installer|installieren|installa|установить|cai dat|インストール|confirmar|confirm|confirmer|bestatigen|conferma|подтвердить|xac nhan|確認|transferir|transfer|virement|publicar|post|publish|publier|veroffentlichen|pubblica|опубликовать|llamar|call|appeler|anrufen|chiama|позвонить|goi|発信)(?![\p{L}])/iu;

/** True when pressing a control with this label needs your yes first. */
export function risky(label) {
  return RISKY.test(plain(label));
}

/** The AI's answer as one step: { action: 'tap'|'type'|'down'|'up'|'back'|'home'|'done'|'stuck', label, text, say } or null. */
export function parseStep(raw) {
  const m = /\{[\s\S]*\}/.exec(String(raw || ''));
  if (!m) return null;
  let o;
  try { o = JSON.parse(m[0]); } catch { return null; }
  const action = String(o.action || '').toLowerCase();
  if (!['tap', 'type', 'down', 'up', 'back', 'home', 'done', 'stuck'].includes(action)) return null;
  const label = String(o.label || '').trim().slice(0, 60);
  const text = String(o.text || '').slice(0, 300);
  if (action === 'tap' && !label) return null;
  if (action === 'type' && !text) return null;
  return { action, label, text, say: String(o.say || '').trim().slice(0, 160) };
}

/** What she tells the AI, short: the goal, what is on screen, what she already did. */
export function prompt(goal, screen, done, lang) {
  const list = (screen?.items || []).map((i) => `- ${i.t}${i.e ? ' [text field]' : i.c ? ' [button]' : ''}`).join('\n') || '(nothing readable)';
  return [
    `You drive an Android phone for its owner, one step at a time. Goal: ${goal}`,
    `App on screen: ${screen?.pkg || '?'}. Visible controls:\n${list}`,
    done.length ? `Steps already done: ${done.map((d, i) => `${i + 1}. ${d}`).join('; ')}` : 'No steps done yet.',
    'Answer ONLY with JSON: {"action":"tap|type|down|up|back|home|done|stuck","label":"exact visible label to tap","text":"text to type","say":"one short sentence for the owner"}.',
    'Rules: one step only. "tap" uses a label copied exactly from the list. Never type passwords, codes or card numbers. If the goal is reached answer "done"; if you cannot progress answer "stuck".',
    `Write "say" in ${lang}.`,
  ].join('\n\n');
}
