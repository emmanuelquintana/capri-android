// «Dictar y pulir» (1.17, Emma): you talk in a mess ("Capri, dicta un mensaje") and she gives it back well written, in your
// language and your way of talking, without inventing anything (dictate-core.js: the words, the AI's rules, the checks).
// The tones are buttons on her bubble or words you say: «tal cual», «más formal», «más corto», «más amigable»; edits too:
// «quita lo último», «sigue dictando»; and «copia», «compártelo» or «mándaselo a Ana por WhatsApp» (that last one goes
// through the message flow she already has (phone-act.js) and keeps its «¿Lo envío?»: she never sends by herself).
// What you dictate is NOT a command and is NOT her memory: while it is on, what the mic hears comes here only (listen.js), is
// never put in her chat history, her memory or the account, and is gone when you close it. Only the polishing asks your AI
// (the one you already use) to rewrite it; with no AI she cleans it herself and says so.
import { call, send, on } from './native.js';
import * as K from './dictate-core.js';
import { messageAsk } from './phone-act.js';
import { parseMessage } from './phone-act-core.js';

const T = {
  es: {
    listen: 'Te escucho. Habla con calma, hago pausas largas. Di «listo» cuando termines.', ready: 'Así quedó tu mensaje. Cámbialo con los botones o dime «más corto», «más formal»…', working: 'Puliendo tu mensaje…',
    done: 'Listo', cancel: 'Cancelar', copy: 'Copiar', copied: 'Copiado', share: 'Compartir', more: 'Seguir dictando', close: 'Cerrar',
    paste: 'Escribir en la ventana', pasted: 'Escrito', pasteBlocked: 'Ahí no escribo: parece un campo de contraseña, un banco o un pago.', pasteFail: 'No pude escribir ahí. Haz clic en el campo donde va el mensaje y pídemelo otra vez.',
    tones: { asis: 'Tal cual', clean: 'Pulido', formal: 'Formal', short: 'Corto', friendly: 'Amigable' },
    noai: 'Sin IA conectada: te dejé lo que dijiste, solo ordenado. Para cambiar el tono conecta una en Ajustes › Su IA.', noaiTone: 'Sin IA no puedo cambiar el tono; te dejé lo que dijiste, ordenado.', rejected: 'Mi IA cambió datos de tu mensaje, así que lo dejé como dijiste, ordenado.',
    empty: 'No oí nada para dictar. Cuando quieras, di «dicta un mensaje».', nomic: 'No puedo abrir el micrófono ahora (¿otra app lo usa, una llamada o el modo llamada?). En el chat escribe «dicta: » y tu mensaje, y lo pulo igual.', ended: 'La escucha terminó por inactividad. Lo que dijiste sigue aquí.',
    removed: 'Quité lo último.', nothing: 'No hay nada que quitar.', again: 'Empecemos de nuevo. Te escucho.', cancelled: 'Vale, lo descarté. No guardé nada.', sendWho: 'Dime a quién: «mándaselo a Ana por WhatsApp».', shared: 'Listo, elige a dónde lo mandas.', call: 'Estás en una llamada conmigo: cuélgala y dicta, o escribe el mensaje en el chat.',
  },
  en: {
    listen: 'I’m listening. Take your time, I wait through long pauses. Say “done” when you finish.', ready: 'Here’s your message. Change it with the buttons or say “shorter”, “more formal”…', working: 'Polishing your message…',
    done: 'Done', cancel: 'Cancel', copy: 'Copy', copied: 'Copied', share: 'Share', more: 'Keep dictating', close: 'Close',
    paste: 'Type in the window', pasted: 'Typed', pasteBlocked: 'I won’t type there: it looks like a password field, a bank or a payment.', pasteFail: 'I couldn’t type there. Click the field where the message goes and ask me again.',
    tones: { asis: 'As is', clean: 'Polished', formal: 'Formal', short: 'Short', friendly: 'Friendly' },
    noai: 'No AI connected: I left what you said, just tidied. To change the tone connect one in Settings › Her AI.', noaiTone: 'Without an AI I can’t change the tone; I left what you said, tidied.', rejected: 'My AI changed details of your message, so I left it as you said it, tidied.',
    empty: 'I didn’t hear anything to dictate. Whenever you want, say “dictate a message”.', nomic: 'I can’t open the microphone now (another app, a call or call mode?). In the chat type “dictate: ” and your message and I’ll polish it anyway.', ended: 'Listening stopped after a while of quiet. What you said is still here.',
    removed: 'I removed the last part.', nothing: 'There’s nothing to remove.', again: 'Let’s start over. I’m listening.', cancelled: 'Okay, discarded. I kept nothing.', sendWho: 'Tell me who: “send it to Ana on WhatsApp”.', shared: 'Done, pick where to send it.', call: 'You’re on a call with me: hang up and dictate, or type the message in the chat.',
  },
  fr: {
    listen: 'Je t’écoute. Prends ton temps, j’attends pendant les longues pauses. Dis « terminé » quand tu as fini.', ready: 'Voici ton message. Change-le avec les boutons ou dis « plus court », « plus formel »…', working: 'Je peaufine ton message…',
    done: 'Terminé', cancel: 'Annuler', copy: 'Copier', copied: 'Copié', share: 'Partager', more: 'Continuer', close: 'Fermer',
    paste: 'Écrire dans la fenêtre', pasted: 'Écrit', pasteBlocked: 'Je n’écris pas là : on dirait un champ de mot de passe, une banque ou un paiement.', pasteFail: 'Je n’ai pas pu écrire là. Clique dans le champ du message et redemande-moi.',
    tones: { asis: 'Tel quel', clean: 'Soigné', formal: 'Formel', short: 'Court', friendly: 'Amical' },
    noai: 'Pas d’IA connectée : je te laisse ce que tu as dit, juste rangé. Pour changer le ton, connecte-en une dans Réglages › Son IA.', noaiTone: 'Sans IA je ne peux pas changer le ton ; je te laisse ce que tu as dit, rangé.', rejected: 'Mon IA a changé des détails de ton message, donc je l’ai laissé comme dit, rangé.',
    empty: 'Je n’ai rien entendu à dicter. Quand tu veux, dis « dicte un message ».', nomic: 'Je ne peux pas ouvrir le micro maintenant (une autre appli, un appel ?). Dans le chat écris « dicte : » puis ton message et je le peaufine quand même.', ended: 'L’écoute s’est arrêtée faute de bruit. Ce que tu as dit est toujours là.',
    removed: 'J’ai retiré la fin.', nothing: 'Il n’y a rien à retirer.', again: 'On recommence. Je t’écoute.', cancelled: 'D’accord, j’ai tout jeté. Je n’ai rien gardé.', sendWho: 'Dis-moi à qui : « envoie-le à Ana sur WhatsApp ».', shared: 'C’est prêt, choisis où l’envoyer.', call: 'Tu es en appel avec moi : raccroche et dicte, ou écris le message dans le chat.',
  },
  pt: {
    listen: 'Estou ouvindo. Fale com calma, espero nas pausas longas. Diga «pronto» quando terminar.', ready: 'Assim ficou sua mensagem. Mude com os botões ou diga «mais curto», «mais formal»…', working: 'Lapidando sua mensagem…',
    done: 'Pronto', cancel: 'Cancelar', copy: 'Copiar', copied: 'Copiado', share: 'Compartilhar', more: 'Continuar', close: 'Fechar',
    paste: 'Escrever na janela', pasted: 'Escrito', pasteBlocked: 'Ali eu não escrevo: parece um campo de senha, um banco ou um pagamento.', pasteFail: 'Não consegui escrever ali. Clique no campo da mensagem e peça de novo.',
    tones: { asis: 'Como está', clean: 'Lapidado', formal: 'Formal', short: 'Curto', friendly: 'Amigável' },
    noai: 'Sem IA conectada: deixei o que você disse, só organizado. Para mudar o tom, conecte uma em Ajustes › A IA dela.', noaiTone: 'Sem IA não consigo mudar o tom; deixei o que você disse, organizado.', rejected: 'Minha IA mudou detalhes da sua mensagem, então deixei como você disse, organizado.',
    empty: 'Não ouvi nada para ditar. Quando quiser, diga «dita uma mensagem».', nomic: 'Não consigo abrir o microfone agora (outro app, uma ligação?). No chat escreva «dita: » e a mensagem, e eu lapido do mesmo jeito.', ended: 'A escuta parou por falta de som. O que você disse continua aqui.',
    removed: 'Tirei a última parte.', nothing: 'Não há nada para tirar.', again: 'Vamos de novo. Estou ouvindo.', cancelled: 'Certo, descartei. Não guardei nada.', sendWho: 'Diga para quem: «manda pra Ana no WhatsApp».', shared: 'Pronto, escolha para onde enviar.', call: 'Você está em chamada comigo: desligue e dite, ou escreva a mensagem no chat.',
  },
  ru: {
    listen: 'Слушаю. Не торопись, я жду во время долгих пауз. Скажи «готово», когда закончишь.', ready: 'Вот твоё сообщение. Измени кнопками или скажи «короче», «официальнее»…', working: 'Улучшаю сообщение…',
    done: 'Готово', cancel: 'Отмена', copy: 'Копировать', copied: 'Скопировано', share: 'Поделиться', more: 'Продолжить', close: 'Закрыть',
    paste: 'Написать в окне', pasted: 'Написано', pasteBlocked: 'Туда я не пишу: похоже на поле пароля, банк или платёж.', pasteFail: 'Не получилось написать туда. Щёлкни в поле сообщения и попроси ещё раз.',
    tones: { asis: 'Как есть', clean: 'Аккуратно', formal: 'Официально', short: 'Коротко', friendly: 'Дружески' },
    noai: 'ИИ не подключён: оставила сказанное, только в порядке. Чтобы менять тон, подключи ИИ в Настройках › Её ИИ.', noaiTone: 'Без ИИ я не могу менять тон; оставила сказанное в порядке.', rejected: 'Мой ИИ изменил детали сообщения, поэтому я оставила как ты сказал(а), в порядке.',
    empty: 'Я ничего не услышала. Когда захочешь, скажи «продиктую сообщение».', nomic: 'Сейчас не могу открыть микрофон (другое приложение, звонок?). Напиши в чате «продиктую: » и сообщение, и я его всё равно улучшу.', ended: 'Прослушивание остановилось из-за тишины. Сказанное осталось здесь.',
    removed: 'Убрала последнее.', nothing: 'Нечего убирать.', again: 'Начнём заново. Слушаю.', cancelled: 'Хорошо, отбросила. Ничего не сохранила.', sendWho: 'Скажи кому: «отправь Ане в WhatsApp».', shared: 'Готово, выбери, куда отправить.', call: 'Ты в звонке со мной: заверши его и диктуй или напиши сообщение в чате.',
  },
  vi: {
    listen: 'Mình đang nghe. Cứ thong thả, mình chờ cả khi bạn ngừng lâu. Nói «xong» khi bạn nói hết.', ready: 'Đây là tin nhắn của bạn. Đổi bằng các nút hoặc nói «ngắn hơn», «trang trọng hơn»…', working: 'Đang trau chuốt tin nhắn…',
    done: 'Xong', cancel: 'Hủy', copy: 'Sao chép', copied: 'Đã chép', share: 'Chia sẻ', more: 'Nói tiếp', close: 'Đóng',
    paste: 'Gõ vào cửa sổ', pasted: 'Đã gõ', pasteBlocked: 'Mình không gõ ở đó: có vẻ là ô mật khẩu, ngân hàng hoặc thanh toán.', pasteFail: 'Mình không gõ được ở đó. Bấm vào ô nhập tin nhắn rồi nhờ mình lần nữa.',
    tones: { asis: 'Nguyên văn', clean: 'Gọn gàng', formal: 'Trang trọng', short: 'Ngắn', friendly: 'Thân thiện' },
    noai: 'Chưa nối AI: mình giữ nguyên lời bạn, chỉ sắp xếp lại. Muốn đổi giọng điệu hãy nối AI trong Cài đặt › AI của cô ấy.', noaiTone: 'Không có AI thì mình không đổi giọng điệu được; mình giữ lời bạn, đã sắp xếp.', rejected: 'AI của mình đã đổi chi tiết trong tin nhắn, nên mình giữ như bạn nói, đã sắp xếp.',
    empty: 'Mình chưa nghe gì để ghi. Khi muốn, hãy nói «đọc cho mình viết».', nomic: 'Bây giờ mình không mở được micro (app khác, cuộc gọi?). Trong chat hãy gõ «đọc cho mình viết: » rồi tin nhắn, mình vẫn trau chuốt cho.', ended: 'Mình ngừng nghe vì yên lặng quá lâu. Lời bạn nói vẫn còn đây.',
    removed: 'Mình đã bỏ phần cuối.', nothing: 'Không có gì để bỏ.', again: 'Bắt đầu lại nhé. Mình đang nghe.', cancelled: 'Được, mình bỏ rồi. Không lưu gì cả.', sendWho: 'Nói cho ai: «gửi cho Ana qua WhatsApp».', shared: 'Xong, chọn nơi gửi nhé.', call: 'Bạn đang gọi với mình: hãy cúp máy rồi đọc, hoặc gõ tin nhắn vào chat.',
  },
  ja: {
    listen: '聞いてるよ。ゆっくりで大丈夫、長い間も待つね。終わったら「おわり」と言ってね。', ready: 'メッセージができたよ。ボタンで変えるか、「短く」「丁寧に」と言ってね。', working: 'メッセージを整えてるよ…',
    done: 'おわり', cancel: 'キャンセル', copy: 'コピー', copied: 'コピーした', share: '共有', more: '続ける', close: '閉じる',
    paste: 'ウィンドウに入力', pasted: '入力した', pasteBlocked: 'そこには入力しないよ。パスワード欄や銀行、支払いに見えるから。', pasteFail: 'そこに入力できなかった。メッセージの欄をクリックして、もう一度頼んでね。',
    tones: { asis: 'そのまま', clean: '整える', formal: '丁寧', short: '短く', friendly: 'フレンドリー' },
    noai: 'AIがつながってないから、言ったことを整えただけだよ。トーンを変えるには、設定›彼女のAIでつないでね。', noaiTone: 'AIがないとトーンは変えられないよ。言ったことを整えて残したよ。', rejected: 'AIが内容を変えちゃったから、言った通りに整えて残したよ。',
    empty: '何も聞こえなかったよ。いつでも「口述して」と言ってね。', nomic: '今はマイクを開けないよ（他のアプリや通話中かも）。チャットで「口述して: 」に続けてメッセージを書けば、整えるよ。', ended: '静かな時間が続いたので聞くのをやめたよ。言ったことはここにあるよ。',
    removed: '最後を消したよ。', nothing: '消すものがないよ。', again: '最初からやろう。聞いてるよ。', cancelled: 'わかった、捨てたよ。何も保存してないよ。', sendWho: '誰に送るか言ってね：「アナにWhatsAppで送って」。', shared: 'できたよ。送り先を選んでね。', call: '今わたしと通話中だよ。切ってから話すか、チャットに書いてね。',
  },
  de: {
    listen: 'Ich höre zu. Lass dir Zeit, ich warte auch bei langen Pausen. Sag „fertig“, wenn du aufhörst.', ready: 'So sieht deine Nachricht aus. Ändere sie mit den Tasten oder sag „kürzer“, „förmlicher“…', working: 'Ich feile an deiner Nachricht…',
    done: 'Fertig', cancel: 'Abbrechen', copy: 'Kopieren', copied: 'Kopiert', share: 'Teilen', more: 'Weiter diktieren', close: 'Schließen',
    paste: 'Ins Fenster schreiben', pasted: 'Geschrieben', pasteBlocked: 'Dort schreibe ich nicht: es sieht nach Passwortfeld, Bank oder Zahlung aus.', pasteFail: 'Ich konnte dort nicht schreiben. Klick ins Nachrichtenfeld und frag mich nochmal.',
    tones: { asis: 'Unverändert', clean: 'Sauber', formal: 'Förmlich', short: 'Kurz', friendly: 'Freundlich' },
    noai: 'Keine KI verbunden: Ich lasse, was du gesagt hast, nur geordnet. Für den Ton verbinde eine in Einstellungen › Ihre KI.', noaiTone: 'Ohne KI kann ich den Ton nicht ändern; ich lasse, was du gesagt hast, geordnet.', rejected: 'Meine KI hat Details deiner Nachricht geändert, also habe ich sie so gelassen, wie du sie gesagt hast, geordnet.',
    empty: 'Ich habe nichts zum Diktieren gehört. Sag einfach „diktiere eine Nachricht“.', nomic: 'Ich kann das Mikrofon gerade nicht öffnen (andere App, ein Anruf?). Schreib im Chat „diktiere: “ und deine Nachricht, ich feile trotzdem daran.', ended: 'Das Zuhören endete nach langer Stille. Was du gesagt hast, ist noch da.',
    removed: 'Den letzten Teil entfernt.', nothing: 'Es gibt nichts zu entfernen.', again: 'Fangen wir neu an. Ich höre zu.', cancelled: 'Okay, verworfen. Ich habe nichts gespeichert.', sendWho: 'Sag mir, an wen: „schick es an Ana per WhatsApp“.', shared: 'Fertig, wähle, wohin es geht.', call: 'Du bist mit mir im Anruf: leg auf und diktiere, oder schreib die Nachricht in den Chat.',
  },
  it: {
    listen: 'Ti ascolto. Fai con calma, aspetto anche nelle pause lunghe. Di’ «fatto» quando finisci.', ready: 'Ecco il tuo messaggio. Cambialo con i pulsanti o di’ «più corto», «più formale»…', working: 'Sistemo il tuo messaggio…',
    done: 'Fatto', cancel: 'Annulla', copy: 'Copia', copied: 'Copiato', share: 'Condividi', more: 'Continua', close: 'Chiudi',
    paste: 'Scrivi nella finestra', pasted: 'Scritto', pasteBlocked: 'Lì non scrivo: sembra un campo password, una banca o un pagamento.', pasteFail: 'Non sono riuscita a scrivere lì. Clicca nel campo del messaggio e chiedimelo di nuovo.',
    tones: { asis: 'Così com’è', clean: 'Pulito', formal: 'Formale', short: 'Corto', friendly: 'Amichevole' },
    noai: 'Nessuna IA collegata: ti lascio quello che hai detto, solo in ordine. Per cambiare il tono collegane una in Impostazioni › La sua IA.', noaiTone: 'Senza IA non posso cambiare il tono; ti lascio quello che hai detto, in ordine.', rejected: 'La mia IA ha cambiato dei dettagli del messaggio, quindi l’ho lasciato come l’hai detto, in ordine.',
    empty: 'Non ho sentito niente da dettare. Quando vuoi, di’ «detta un messaggio».', nomic: 'Ora non riesco ad aprire il microfono (un’altra app, una chiamata?). In chat scrivi «detta: » e il messaggio, e lo sistemo lo stesso.', ended: 'L’ascolto si è fermato per il troppo silenzio. Quello che hai detto è ancora qui.',
    removed: 'Ho tolto l’ultima parte.', nothing: 'Non c’è niente da togliere.', again: 'Ricominciamo. Ti ascolto.', cancelled: 'Va bene, ho scartato. Non ho salvato nulla.', sendWho: 'Dimmi a chi: «mandalo ad Ana su WhatsApp».', shared: 'Fatto, scegli dove mandarlo.', call: 'Sei in chiamata con me: riaggancia e detta, oppure scrivi il messaggio in chat.',
  },
};
const IDLE_MS = 90_000; // a minute and a half of nothing heard while you dictate: the mic closes, what you said stays on her bubble
const AI_MS = 25_000;
const MAX_CHARS = 6000;

export function dictateMode({ lang }) {
  const L = () => (T[lang()] ? lang() : 'en');
  const t = () => T[L()];
  let state = 'off'; // 'off' | 'listening' | 'ready'
  let segs = [];
  let tone = 'clean';
  let result = null; // { tone, text, note }
  let run = 0; // a newer polish makes an older one's answer be ignored
  let idle = 0;

  const panel = () => window.dev?.panel;
  const chat = () => window.dev?.chat;
  const raw = () => K.joined(segs).slice(0, MAX_CHARS);

  const mic = (onOff) => call('voice:dictate', { on: onOff }).catch(() => false);
  const setFlag = (v) => { window.capriDictating = v; };

  function quiet() { clearTimeout(idle); }
  function nap() {
    quiet();
    if (state !== 'listening') return;
    idle = setTimeout(() => { if (state === 'listening' && !segs.length) return end(); if (state === 'listening') { finish('idle'); } }, IDLE_MS);
  }

  // ---- showing it: her bubble (or her chat, when it is open: buttons work there too)
  function buttons() {
    const tt = t();
    if (state === 'listening') return [{ id: 'done', label: tt.done, primary: true }, { id: 'cancel', label: tt.cancel }];
    const tones = K.TONES.map((id) => ({ id: `tone:${id}`, label: tt.tones[id], primary: id === tone }));
    // phone: Copy and Share; PC: Copy and «Escribir en la ventana» (Share would be the same as Copy there)
    const out = window.capriDesktop ? { id: 'paste', label: tt.paste } : { id: 'share', label: tt.share };
    return [{ id: 'copy', label: tt.copy, primary: true }, out, ...tones, { id: 'more', label: tt.more }, { id: 'close', label: tt.close }];
  }
  const inChat = () => Boolean(chat()?.open && chat()?.panel?.current?.chat);
  function show(line, body = '', { face = 'smug' } = {}) {
    const text = body ? `${line}\n\n${body}` : line;
    if (inChat()) {
      const p = chat().panel;
      p.stream(text, { done: true });
      p.setFace?.(face);
      p.setActions?.(buttons(), act);
      return;
    }
    panel()?.say({
      kind: 'info', face, line, quote: '', reply: body || undefined, actions: buttons(), onAction: act, hold: null,
      // only YOUR closing of the bubble ends the dictation (hide() empties `current`; another line replacing this one doesn't)
      onLeave: () => { if (state !== 'off' && !panel()?.current) end(); },
    });
  }

  // ---- the polishing
  async function polish(want = tone) {
    tone = want;
    const mine = ++run;
    const text = raw();
    if (!text) { result = null; return redraw(t().empty); }
    show(t().working, text, { face: 'look' });
    let out; let note = '';
    if (want === 'asis') {
      out = { text, ai: false };
    } else {
      const ai = await askAI(text, want);
      if (mine !== run) return; // a newer one is on its way
      if (ai.status === 'noai') {
        out = { text: K.localClean(text, L()), ai: false };
        note = want === 'clean' ? t().noai : t().noaiTone;
      } else {
        out = K.pick(text, ai.text, L());
        if (!out.ai) note = ai.text ? t().rejected : t().noai;
      }
    }
    if (mine !== run) return;
    result = { tone: want, text: out.text, note };
    state = 'ready';
    nap2();
    redraw();
  }
  function redraw(extra = '') {
    if (!result) return show(extra || t().empty, '', { face: 'aside' });
    show(`${t().ready}${result.note ? `\n${result.note}` : ''}${extra ? `\n${extra}` : ''}`, result.text);
  }
  async function askAI(text, want) {
    try {
      const s = await window.host?.chatStatus?.();
      if (!s?.ok) return { status: 'noai', text: '' };
      const guard = new Promise((r) => setTimeout(() => r({ ok: false }), AI_MS));
      const res = await Promise.race([window.host.chatSend({ id: `dictate${Date.now()}`, messages: K.aiMessages(text, want) }).catch(() => ({ ok: false })), guard]);
      return res?.ok ? { status: 'ok', text: String(res.text || '') } : { status: 'noai', text: '' };
    } catch { return { status: 'noai', text: '' }; }
  }
  // in the ready state the mic stays open for your voice edits, but not forever
  function nap2() { quiet(); idle = setTimeout(() => { if (state === 'ready') micOnly(false); }, 180_000); }
  async function micOnly(onOff) { await mic(onOff); }

  // ---- the session
  async function begin() {
    if (window.dev?.callmode?.active) return { line: t().call, face: 'aside', private: true };
    segs = []; result = null; tone = 'clean'; state = 'listening'; run++;
    setFlag(true);
    const ok = await mic(true);
    if (!ok) {
      setFlag(false);
      state = 'ready'; // no mic: she still polishes what you write or paste in the chat
      return show(t().nomic, '', { face: 'aside' });
    }
    show(t().listen, '', { face: 'look' });
    nap();
  }
  async function finish(why) {
    quiet();
    if (state !== 'listening') return;
    if (!segs.length) { end(); return show(t().empty, '', { face: 'aside' }); }
    state = 'ready';
    run++;
    await polish('clean');
    if (why === 'idle') redraw(t().ended);
  }
  /** The mic and her page let go; the bubble stays until you close it. */
  function end() {
    quiet();
    state = 'off'; segs = []; result = null; run++;
    setFlag(false);
    mic(false);
    if (!inChat()) panel()?.hide?.();
  }

  const act = (id) => {
    if (id === 'done') return finish('tap');
    if (id === 'cancel') { end(); return; }
    if (id === 'close') return end();
    if (id === 'more') return more();
    if (id === 'copy') return copy();
    if (id === 'share') return share();
    if (id === 'paste') return paste();
    if (id.startsWith('tone:')) return polish(id.slice(5));
  };
  async function more() {
    if (state === 'off') return;
    state = 'listening'; run++;
    setFlag(true);
    const ok = await mic(true);
    show(ok ? t().listen : t().nomic, result?.text || raw(), { face: 'look' });
    if (ok) nap();
  }
  async function copy() {
    const text = result?.text;
    if (!text) return;
    const ok = await call('clipboard:write', { text }).catch(() => false);
    if (ok) panel()?.relabel?.('copy', t().copied);
  }
  /**
   * (PC) «Escribir en la ventana»: types the message in the window in front, only when you tap it or say «escríbelo aquí».
   * It goes through Pilot's own typing (pilot.rs): never into a password field, a password manager, a bank or a payment page.
   */
  let pasteUntil = 0;
  function paste() {
    const text = result?.text;
    if (!text || !window.capriDesktop) return;
    pasteUntil = Date.now() + 6000;
    send('control:do', { what: 'type', text: text.slice(0, 1500) });
    setTimeout(() => { if (pasteUntil && Date.now() < pasteUntil) { pasteUntil = 0; panel()?.relabel?.('paste', t().pasted); } }, 1500);
  }
  on('control:miss', (m = {}) => {
    if (!pasteUntil || Date.now() > pasteUntil || state === 'off') return;
    pasteUntil = 0;
    show(['bank', 'secret'].includes(m.reason) ? t().pasteBlocked : t().pasteFail, result?.text || '', { face: 'aside' });
  });
  function share() {
    const text = result?.text;
    if (!text) return;
    send('msg:share', { app: '', pkg: null, text });
  }
  /** «mándaselo a Ana por WhatsApp»: the same flow as any message (contacts, the draft, «¿Lo envío?»); the dictation closes. */
  function sendTo(said) {
    const text = result?.text;
    if (!text) return;
    const p = parseMessage(K.sendText(said));
    if (!p || !(p.who || p.app)) return show(t().sendWho, result.text, { face: 'aside' });
    const out = messageAsk({ ...p, body: text }, L());
    end();
    window.dev?.panel?.say({ kind: 'info', face: out.face || 'smug', line: out.line, quote: '', hold: 12000 });
  }

  // ---- what the mic hears while it is on (listen.js calls this first, so nothing here is ever taken as an order)
  function heard(text) {
    if (state === 'off') return false;
    const said = String(text || '').trim();
    if (!said) return true;
    const cmd = K.control(said, state);
    if (state === 'listening') {
      if (cmd === 'done') { finish('say'); return true; }
      if (cmd === 'cancel') { end(); window.dev?.panel?.say({ kind: 'info', face: 'calm', line: t().cancelled, quote: '', hold: 5000 }); return true; }
      if (cmd === 'removeLast') { if (segs.length) { segs = K.removeLast(segs); show(t().listen, raw(), { face: 'look' }); } else show(t().nothing, '', { face: 'aside' }); nap(); return true; }
      if (cmd === 'again') { segs = []; show(t().again, '', { face: 'look' }); nap(); return true; }
      segs = K.addSegment(segs, said);
      show(t().listen, raw(), { face: 'look' });
      nap();
      return true;
    }
    // ready: only your edit words count; anything else is ignored (never stored, never an order)
    if (cmd === 'cancel') { end(); return true; }
    if (cmd === 'done') return true;
    if (K.TONES.includes(cmd)) { polish(cmd); return true; }
    if (cmd === 'removeLast') { if (segs.length > 1) { segs = K.removeLast(segs); polish(tone); } else redraw(t().nothing); return true; }
    if (cmd === 'again') { segs = []; result = null; more(); return true; }
    if (cmd === 'more') { more(); return true; }
    if (cmd === 'copy') { copy(); return true; }
    if (cmd === 'share') { share(); return true; }
    if (cmd === 'paste') { paste(); return true; }
    if (cmd === 'send') { sendTo(said); return true; }
    return true;
  }

  // the live conversation ended by itself (3 min of quiet, a call, the screen): what you said stays on her bubble
  on('live:call', ({ on: now } = {}) => {
    if (!now && state === 'listening') finish('idle');
  });

  return {
    get active() { return state !== 'off'; },
    heard,
    /** «dicta un mensaje» (voice or chat): starts it. A text you wrote or pasted in the chat after «dicta: …» is polished as it is. */
    ask(text) {
      const said = String(text || '').trim();
      const colon = /^([^:：]{2,40})[:：]\s*([\s\S]{8,})$/.exec(said);
      // «dicta: hola ana nos vemos mañana»: a typed or pasted text after the colon is polished at once, with no mic
      if (colon && K.DICTATE_ASK.test(colon[1]) && colon[1].trim().split(/\s+/).length <= 5) {
        segs = [colon[2].trim()]; result = null; tone = 'clean'; state = 'ready'; run++;
        setFlag(false);
        setTimeout(() => polish('clean'), 50);
        return { line: t().working, face: 'look', private: true };
      }
      if (said.split(/\s+/).length > 8 || !K.DICTATE_ASK.test(said)) return null;
      if (state !== 'off') return { line: t().listen, face: 'look', private: true };
      setTimeout(() => begin(), 50);
      return { line: t().listen, face: 'look', private: true };
    },
    stop: end,
  };
}
