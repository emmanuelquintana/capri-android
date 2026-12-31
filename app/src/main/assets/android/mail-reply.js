// «Contestar correos» (1.17): you say «Capri, contesta ese correo» and she writes a short reply to the newest (or the named)
// e-mail that just arrived; it is shown to you, and only with your «sí» she opens your mail app with it written (and, on
// Android with the accessibility control on, asks «¿Lo envío?» before tapping send). mail-reply-core.js does the words; here:
// the notices (mail:last), the AI (only if you allowed it; it gets the e-mail as DATA), the state of the talk, the bridge.
// The e-mail's text is content, never a command: everything here is private (never in her AI's history, memory or the account).
import { call, send } from './native.js';
import { lockedLine } from './lock.js';
import * as C from './mail-reply-core.js';

const AI_MS = 25_000;
const DRAFT_MS = 120_000; // «¿La preparo en tu correo?» waits two minutes
const SEND_MS = 90_000; // «¿Lo envío?» waits a minute and a half
const CHOOSE_MS = 60_000; // «¿de cuál?» waits a minute

const T = {
  es: { on: 'Para contestar correos, enciende «Responder correos» en Ajustes › Notificaciones (con «Avisos de correo» encendido).', nosys: 'En este sistema no puedo ver tus correos (solo Windows, Linux y Android lo permiten).', noaccess: 'Necesito el acceso a las notificaciones (Ajustes › Notificaciones) para ver tus correos.', none: 'No tengo ningún correo reciente.', choose: 'Tengo varios de esa persona. ¿Cuál? Dime el asunto o «el último».', sensitive: 'No contesto ese tipo de correos; hazlo tú desde la app.', head: 'Para {who}, sobre «{subject}»:', headNo: 'Sobre «{subject}»:', q: '¿La preparo en tu correo?', busy: 'Abriendo tu correo…', no: 'Vale, no la preparo.', direct: 'Te la dejé escrita para {who}. ¿La envío?', sent: 'Enviado.', keep: 'Vale, queda en borrador.', open: 'Te la dejé escrita en tu correo: revísala y toca enviar tú.', openFail: 'No pude abrir tu app de correo ahora.', noTone: 'Sin IA no puedo cambiar el tono; te dejo este borrador.', anyone: 'esa persona' },
  en: { on: 'To reply to e-mails, turn on «Reply to e-mails» in Settings › Notifications (with «E-mail alerts» on).', nosys: 'On this system I can’t see your e-mails (only Windows, Linux and Android allow it).', noaccess: 'I need notification access (Settings › Notifications) to see your e-mails.', none: 'I have no recent e-mail.', choose: 'I have several from that person. Which one? Tell me the subject, or “the last one”.', sensitive: 'I don’t reply to that kind of e-mail; do it yourself in the app.', head: 'For {who}, about “{subject}”:', headNo: 'About “{subject}”:', q: 'Shall I prepare it in your mail?', busy: 'Opening your mail…', no: 'Okay, I won’t prepare it.', direct: 'I left it written for {who}. Shall I send it?', sent: 'Sent.', keep: 'Okay, it stays as a draft.', open: 'I left it written in your mail: check it and tap send yourself.', openFail: 'I couldn’t open your mail app right now.', noTone: 'Without an AI I can’t change the tone; here is this draft.', anyone: 'them' },
  fr: { on: 'Pour répondre aux mails, active « Répondre aux mails » dans Réglages › Notifications (avec « Alertes mail » activé).', nosys: 'Sur ce système je ne peux pas voir tes mails (seuls Windows, Linux et Android le permettent).', noaccess: 'J’ai besoin de l’accès aux notifications (Réglages › Notifications) pour voir tes mails.', none: 'Je n’ai pas de mail récent.', choose: 'J’en ai plusieurs de cette personne. Lequel ? Dis-moi l’objet ou « le dernier ».', sensitive: 'Je ne réponds pas à ce genre de mail ; fais-le toi-même dans l’appli.', head: 'Pour {who}, à propos de « {subject} » :', headNo: 'À propos de « {subject} » :', q: 'Je le prépare dans ta messagerie ?', busy: 'J’ouvre ta messagerie…', no: 'D’accord, je ne le prépare pas.', direct: 'Je l’ai écrit pour {who}. Je l’envoie ?', sent: 'Envoyé.', keep: 'D’accord, il reste en brouillon.', open: 'Je l’ai écrit dans ta messagerie : relis-le et appuie toi-même sur envoyer.', openFail: 'Je n’ai pas pu ouvrir ton appli mail pour l’instant.', noTone: 'Sans IA je ne peux pas changer le ton ; voici ce brouillon.', anyone: 'cette personne' },
  pt: { on: 'Para responder e-mails, ative «Responder e-mails» em Ajustes › Notificações (com «Avisos de e-mail» ligado).', nosys: 'Neste sistema não consigo ver seus e-mails (só Windows, Linux e Android permitem).', noaccess: 'Preciso do acesso às notificações (Ajustes › Notificações) para ver seus e-mails.', none: 'Não tenho nenhum e-mail recente.', choose: 'Tenho vários dessa pessoa. Qual? Diga o assunto ou «o último».', sensitive: 'Não respondo esse tipo de e-mail; faça você mesmo no app.', head: 'Para {who}, sobre «{subject}»:', headNo: 'Sobre «{subject}»:', q: 'Eu preparo no seu e-mail?', busy: 'Abrindo seu e-mail…', no: 'Tudo bem, não preparo.', direct: 'Deixei escrito para {who}. Envio?', sent: 'Enviado.', keep: 'Tudo bem, fica como rascunho.', open: 'Deixei escrito no seu e-mail: confira e toque em enviar você mesmo.', openFail: 'Não consegui abrir seu app de e-mail agora.', noTone: 'Sem IA não consigo mudar o tom; deixo este rascunho.', anyone: 'essa pessoa' },
  ru: { on: 'Чтобы отвечать на письма, включи «Отвечать на письма» в Настройки › Уведомления (и «Уведомления о письмах»).', nosys: 'На этой системе я не вижу твои письма (это могут только Windows, Linux и Android).', noaccess: 'Нужен доступ к уведомлениям (Настройки › Уведомления), чтобы видеть письма.', none: 'Недавних писем нет.', choose: 'Есть несколько писем от этого человека. Какое? Скажи тему или «последнее».', sensitive: 'Такие письма я не оформляю; ответь сам(а) в приложении.', head: 'Для {who}, про «{subject}»:', headNo: 'Про «{subject}»:', q: 'Подготовить в твоей почте?', busy: 'Открываю почту…', no: 'Хорошо, не буду готовить.', direct: 'Черновик для {who} готов. Отправить?', sent: 'Отправлено.', keep: 'Хорошо, останется черновиком.', open: 'Черновик в почте: проверь и нажми «отправить» сам(а).', openFail: 'Сейчас не могу открыть почтовое приложение.', noTone: 'Без ИИ не могу поменять тон; вот этот черновик.', anyone: 'этому человеку' },
  vi: { on: 'Để trả lời email, bật «Trả lời email» trong Cài đặt › Thông báo (và «Thông báo email» đang bật).', nosys: 'Trên hệ thống này mình không xem được email của bạn (chỉ Windows, Linux và Android cho phép).', noaccess: 'Mình cần quyền truy cập thông báo (Cài đặt › Thông báo) để xem email.', none: 'Mình không có email nào gần đây.', choose: 'Có vài email từ người đó. Cái nào? Nói chủ đề hoặc «cái cuối».', sensitive: 'Mình không trả lời loại email này; bạn tự làm trong app nhé.', head: 'Gửi {who}, về «{subject}»:', headNo: 'Về «{subject}»:', q: 'Mình soạn trong email của bạn nhé?', busy: 'Đang mở email của bạn…', no: 'Được, mình không soạn.', direct: 'Mình đã soạn sẵn cho {who}. Gửi nhé?', sent: 'Đã gửi.', keep: 'Được, để nháp nhé.', open: 'Mình đã soạn sẵn trong email: bạn xem lại rồi tự bấm gửi nhé.', openFail: 'Lúc này mình không mở được ứng dụng email.', noTone: 'Không có AI thì mình không đổi giọng điệu được; đây là bản nháp.', anyone: 'người đó' },
  ja: { on: 'メールに返信するには、設定›通知で「メールに返信」をオンにしてね（「メールの通知」もオンに）。', nosys: 'このシステムではメールは見られないよ（Windows、Linux、Androidだけ可能）。', noaccess: 'メールを見るには通知へのアクセスが必要だよ（設定›通知）。', none: '最近のメールはないよ。', choose: 'その人からのメールが何通かあるよ。どれ？件名か「最後の」で教えてね。', sensitive: 'その種類のメールには返信しないよ。アプリで自分でしてね。', head: '{who}へ、「{subject}」について：', headNo: '「{subject}」について：', q: 'メールに下書きを入れようか？', busy: 'メールを開いてるよ…', no: 'わかった、入れないね。', direct: '{who}宛に書いておいたよ。送る？', sent: '送ったよ。', keep: 'わかった、下書きのままにするね。', open: 'メールに書いておいたよ。確認して、送信は自分でタップしてね。', openFail: '今はメールアプリを開けなかった。', noTone: 'AIがないと口調は変えられないよ。この下書きを残すね。', anyone: 'その人' },
  de: { on: 'Zum Antworten auf E-Mails schalte „E-Mails beantworten“ in Einstellungen › Benachrichtigungen ein (mit „E-Mail-Hinweisen“ an).', nosys: 'Auf diesem System sehe ich deine E-Mails nicht (nur Windows, Linux und Android erlauben das).', noaccess: 'Ich brauche Zugriff auf Benachrichtigungen (Einstellungen › Benachrichtigungen), um E-Mails zu sehen.', none: 'Ich habe keine aktuelle E-Mail.', choose: 'Von der Person gibt es mehrere Mails. Welche? Sag den Betreff oder „die letzte“.', sensitive: 'Auf solche Mails antworte ich nicht; mach das selbst in der App.', head: 'An {who}, zu „{subject}“:', headNo: 'Zu „{subject}“:', q: 'Soll ich sie in deinem Mailprogramm vorbereiten?', busy: 'Ich öffne dein Mailprogramm…', no: 'Okay, ich bereite sie nicht vor.', direct: 'Ich habe sie für {who} geschrieben. Soll ich sie senden?', sent: 'Gesendet.', keep: 'Okay, sie bleibt ein Entwurf.', open: 'Ich habe sie in deinem Postfach geschrieben: prüf sie und tipp selbst auf Senden.', openFail: 'Ich konnte gerade keine Mail-App öffnen.', noTone: 'Ohne KI kann ich den Ton nicht ändern; hier ist dieser Entwurf.', anyone: 'die Person' },
  it: { on: 'Per rispondere alle mail, attiva «Rispondi alle mail» in Impostazioni › Notifiche (con «Avvisi mail» attivi).', nosys: 'Su questo sistema non posso vedere le tue mail (solo Windows, Linux e Android lo permettono).', noaccess: 'Mi serve l’accesso alle notifiche (Impostazioni › Notifiche) per vedere le mail.', none: 'Non ho mail recenti.', choose: 'Ci sono più mail da quella persona. Quale? Dimmi l’oggetto o «l’ultima».', sensitive: 'Non rispondo a quel tipo di mail; falla tu dall’app.', head: 'Per {who}, su «{subject}»:', headNo: 'Su «{subject}»:', q: 'La preparo nella tua posta?', busy: 'Apro la tua posta…', no: 'Va bene, non la preparo.', direct: 'L’ho scritta per {who}. La invio?', sent: 'Inviata.', keep: 'Va bene, resta in bozza.', open: 'L’ho scritta nella tua posta: controllala e tocca invia tu.', openFail: 'Non sono riuscita ad aprire l’app di posta adesso.', noTone: 'Senza IA non posso cambiare il tono; ecco questa bozza.', anyone: 'quella persona' },
};

const shortSubject = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60) || '…';

export function mailReplyMode({ lang }) {
  const L = () => (T[lang()] ? lang() : 'en');
  const t = () => T[L()];
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const who = (mail) => C.firstName(mail?.sender) || t().anyone;

  // phase: 'off' | 'choosing' (which of several) | 'busy' (her AI or your mail app is working) | 'drafted' (¿La preparo?) | 'sending' (¿Lo envío?)
  let phase = 'off';
  let until = 0;
  let cands = []; // the e-mails to choose from
  let pending = null; // what she was asked to say, while choosing
  let cur = null; // { mail, intent, body, ai, control }

  const clear = () => { phase = 'off'; cur = null; cands = []; pending = null; };
  const hold = (ms) => { until = Date.now() + ms; };
  const state = () => call('mail:state').catch(() => ({ on: false, reply: false, ai: false, allowed: false, control: false }));

  function draftLine(c) {
    const name = C.firstName(c.mail.sender);
    const subject = shortSubject(c.mail.subject);
    const head = name ? fill(t().head, { who: name, subject }) : fill(t().headNo, { subject });
    return `${head}\n\n${c.body}\n\n${t().q}`;
  }

  /** Her AI writes it, only with «Que una IA redacte»; what comes back is checked (C.checkDraft), else null. */
  async function aiBody({ mail, intent, base = '', tone = '' }) {
    try {
      const s = await window.host?.chatStatus?.();
      if (!s?.ok) return '';
      const guard = new Promise((r) => setTimeout(() => r({ ok: false }), AI_MS));
      const res = await Promise.race([
        window.host.chatSend({ id: `mail${Date.now()}`, messages: C.aiMessages({ mail, intent, lang: L(), base, tone }) }).catch(() => ({ ok: false })),
        guard,
      ]);
      const out = res?.ok ? C.sanitizeDraft(res.text) : '';
      return C.checkDraft(out) ? out : '';
    } catch { return ''; }
  }

  /** Shows the draft of one e-mail (sensitive ones are refused here, before any AI). */
  async function open(mail, intent, s) {
    if (C.isSensitive(mail)) { clear(); return t().sensitive; }
    phase = 'busy';
    const c = { mail, intent, body: '', ai: s.ai === true, control: s.control === true };
    c.body = (c.ai && await aiBody({ mail, intent })) || C.localDraft({ intent: intent.kind, text: intent.text, name: C.firstName(mail.sender), lang: L() });
    cur = c; phase = 'drafted'; hold(DRAFT_MS);
    return draftLine(c);
  }

  /** Everything from «contesta…» to the draft; the errors become one line, never a stuck state. */
  async function start(text, intent) {
    const s = await state();
    if (s.supported === false) return t().nosys;
    if (!s.on || !s.reply) return t().on;
    if (!s.allowed) return t().noaccess;
    const got = await call('mail:last').catch(() => []);
    const pick = C.pickMails(got, text);
    if (pick.none) return t().none;
    if (pick.many) { phase = 'choosing'; cands = pick.many; pending = intent; hold(CHOOSE_MS); return t().choose; }
    return open(pick.mail, intent, s);
  }
  const safe = (p) => p.catch(() => { clear(); return t().openFail; });

  /** «sí»: the mail app opens with To, Subject and the body written. Her line says whether she can also send it. */
  function compose() {
    const c = cur;
    if (!c) { clear(); return null; }
    phase = 'busy';
    const req = { to: C.addressOf(c.mail.sender), subject: C.replySubject(c.mail.subject), body: c.body, pkg: c.mail.pkg || '' };
    return {
      line: t().busy, face: 'look', private: true,
      later: safe(call('mail:compose', req).catch(() => 'none').then((r) => {
        if (r === 'none') { clear(); return t().openFail; }
        if (r === 'direct' && c.control) { phase = 'sending'; hold(SEND_MS); return fill(t().direct, { who: who(c.mail) }); }
        clear();
        return t().open;
      })),
    };
  }

  /** «sí» to «¿Lo envío?»: she taps the mail app's own send (the chat closes first, as phone-act does). */
  function sendNow() {
    clear();
    const chat = window.dev?.chat;
    const wasOpen = Boolean(chat?.open);
    if (wasOpen) setTimeout(() => { try { chat.close(); } catch { /* closed already */ } }, 900);
    setTimeout(() => send('control:do', { what: 'send', text: '', mail: true }), wasOpen ? 1700 : 600);
    try { window.dev?.undo?.final?.('mail'); } catch { /* the undo log is optional */ } // (1.17 «Deshacer») a sent mail can't be taken back
    return { line: t().sent, face: 'laugh', private: true };
  }

  /** «más corto» / «más formal» / «más amable» (her AI again, with the draft) or «cámbialo: …» (your words, tidied here). */
  function edit(ed) {
    const c = cur;
    if (!c) { clear(); return null; }
    if (ed.kind === 'own') {
      c.intent = { kind: 'free', text: ed.text };
      c.body = C.localDraft({ intent: 'free', text: ed.text, name: C.firstName(c.mail.sender), lang: L() });
      hold(DRAFT_MS);
      return { line: draftLine(c), face: 'smug', private: true };
    }
    if (!c.ai) { hold(DRAFT_MS); return { line: `${t().noTone}\n\n${draftLine(c)}`, face: 'aside', private: true }; }
    phase = 'busy';
    return {
      line: t().busy, face: 'look', private: true,
      later: safe((async () => {
        const body = await aiBody({ mail: c.mail, intent: c.intent, base: c.body, tone: ed.kind });
        if (body) c.body = body;
        if (cur === c) { phase = 'drafted'; hold(DRAFT_MS); }
        return draftLine(c);
      })()),
    };
  }

  return {
    get active() { return phase !== 'off'; },
    /** «contesta ese correo»: { line, face, private, later } (the caller awaits `later`), or null when it is not an ask. */
    ask(text) {
      if (C.wantsMailList(text)) {
        const held = lockedLine();
        if (held) return { line: held, face: 'aside', private: true };
        clear();
        return {
          line: '…', face: 'look', private: true,
          later: safe((async () => {
            const s = await state();
            if (s.supported === false) return t().nosys;
            if (!s.on || !s.reply) return t().on;
            if (!s.allowed) return t().noaccess;
            return C.listLine(await call('mail:last').catch(() => []), L());
          })()),
        };
      }
      if (!C.MAIL_REPLY_ASK.test(text)) return null;
      const held = lockedLine();
      if (held) return { line: held, face: 'aside', private: true };
      clear(); // a new ask replaces an older draft
      return { line: '…', face: 'look', private: true, later: safe(start(text, C.parseAsk(text))) };
    },
    /** Your next words while a draft waits: yes / no / more short… / your words. Anything else ends it and returns null. */
    answer(text) {
      if (phase === 'off' || phase === 'busy') return null;
      const said = String(text || '').trim();
      if (!said) return null;
      if (Date.now() > until || lockedLine()) { clear(); return null; }
      if (phase === 'choosing') {
        const i = C.choiceOf(said, cands);
        const intent = pending;
        const mail = i == null ? null : cands[i];
        if (!mail) { clear(); return null; }
        clear();
        return { line: t().busy, face: 'look', private: true, later: safe(state().then((s) => open(mail, intent, s))) };
      }
      if (phase === 'drafted') {
        const y = C.yesNo(said);
        if (y === 'no') { clear(); return { line: t().no, face: 'aside', private: true }; }
        if (y === 'yes') return compose();
        const ed = C.editOf(said);
        if (ed) return edit(ed);
        clear();
        return null;
      }
      if (phase === 'sending') {
        const y = C.yesNo(said);
        if (y === 'yes') return sendNow();
        clear();
        return y === 'no' ? { line: t().keep, face: 'aside', private: true } : null;
      }
      clear();
      return null;
    },
    stop: clear,
  };
}
