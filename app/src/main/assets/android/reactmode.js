// Modo reacción, now "Ver juntos" (1.18.0). On ("Capri, modo reacción" / "veamos videos juntas", "ver juntos", or Personalizar):
// while a video plays (GameWatch's `phone:activity`: something playing, a video app in front), she watches it with you and,
// every so often (togetherPace: rare, normal or often), says what she thinks, like a friend on the couch. Each time she
// also hears the last few seconds of what the phone plays (host.hearRecord, through Gemini), so she reacts to what is SAID.
// Without the sound (no Gemini key, protected app, old Android, or silence three times in a row) she looks at the screen only,
// as before. What she said goes into your chat history (the app's Chat tab: her notes of what you watched together) and into
// her conversation, so she remembers what you like. Her AI has to see pictures. Pure rules: together-core.js.

import { on, send } from './native.js';
import { clean } from '../capri/src/renderer/js/chat.js';
import { REACT_ON, togetherCommand, nextDelay, nextPace, clipSeconds, createBudget, pauseReason, buildPrompt } from './together-core.js';

export { REACT_ON };

const NOTE = "(You're watching this video together with the user, right now, like a friend on the couch. React to what's happening on the screen in one or two short sentences: an opinion, a joke, a reaction or a quick question. If it shows something they seem to like (a topic, a creator, an artist, a game), say it naturally so you remember it. Never describe the screen like a robot, never mention screenshots.)";
const T = {
  es: { on: '¡Modo reacción! Pon tu video, yo lo veo contigo y te digo qué opino.', off: 'Listo, ya no comento tus videos. Fue divertido.', blind: 'Para ver tus videos contigo necesito ver tu pantalla: permíteme compartirla.', noHear: 'Esta app no me deja oír su sonido; sigo viéndola contigo.', noKey: 'Para oír tus videos necesito una clave de Gemini; mientras tanto solo los veo.', rest: 'Descansemos un ratito de comentar; sigo aquí si me hablas.', paused: 'Vale, me callo un rato. Dime «sigue comentando» cuando quieras.', resumed: '¡Vale! Vuelvo a comentar tus videos.', paceRare: 'Vale, comento menos, de vez en cuando.', paceNormal: 'Vale, comento a ritmo normal.', paceOften: 'Vale, comento más seguido.' },
  en: { on: 'Reaction mode! Put on your video, I’ll watch it with you and tell you what I think.', off: 'Okay, no more comments on your videos. That was fun.', blind: 'To watch your videos with you I need to see your screen: let me share it.', noHear: 'This app won’t let me hear its sound; I’ll keep watching it with you.', noKey: 'To hear your videos I need a Gemini key; until then I only watch them.', rest: 'Let’s rest from commenting for a bit; I’m still here if you talk to me.', paused: 'Okay, I’ll be quiet for a while. Say “keep commenting” when you want me back.', resumed: 'Okay! I’m back to commenting on your videos.', paceRare: 'Okay, I’ll comment less, now and then.', paceNormal: 'Okay, I’ll comment at a normal pace.', paceOften: 'Okay, I’ll comment more often.' },
  fr: { on: 'Mode réaction ! Lance ta vidéo, je la regarde avec toi et je te dis ce que j’en pense.', off: 'D’accord, je ne commente plus tes vidéos. C’était drôle.', blind: 'Pour regarder tes vidéos avec toi, j’ai besoin de voir ton écran : laisse-moi le partager.', noHear: 'Cette appli ne me laisse pas entendre son son ; je continue de la regarder avec toi.', noKey: 'Pour entendre tes vidéos, il me faut une clé Gemini ; en attendant, je les regarde seulement.', rest: 'Repos des commentaires un moment ; je suis là si tu me parles.', paused: 'D’accord, je me tais un moment. Dis « continue de commenter » quand tu veux.', resumed: 'D’accord ! Je reprends mes commentaires.', paceRare: 'D’accord, je commente moins, de temps en temps.', paceNormal: 'D’accord, je commente à un rythme normal.', paceOften: 'D’accord, je commente plus souvent.' },
  pt: { on: 'Modo reação! Coloca seu vídeo, eu assisto com você e digo o que acho.', off: 'Pronto, não comento mais seus vídeos. Foi divertido.', blind: 'Pra ver seus vídeos com você eu preciso ver sua tela: deixa eu compartilhar.', noHear: 'Este app não me deixa ouvir o som dele; continuo vendo com você.', noKey: 'Pra ouvir seus vídeos preciso de uma chave do Gemini; por enquanto só os vejo com você.', rest: 'Vamos descansar de comentar um pouquinho; continuo aqui se você falar comigo.', paused: 'Tá bom, fico quietinha um pouco. Fala «continua comentando» quando quiser.', resumed: 'Beleza! Volto a comentar seus vídeos.', paceRare: 'Beleza, comento menos, de vez em quando.', paceNormal: 'Beleza, comento no ritmo normal.', paceOften: 'Beleza, comento com mais frequência.' },
  ru: { on: 'Режим реакции! Включай видео, я посмотрю с тобой и скажу, что думаю.', off: 'Ладно, больше не комментирую твои видео. Было весело.', blind: 'Чтобы смотреть видео с тобой, мне нужно видеть экран: разреши показ.', noHear: 'Это приложение не даёт мне слышать звук; я всё равно смотрю с тобой.', noKey: 'Чтобы слышать твои видео, мне нужен ключ Gemini; пока я только смотрю.', rest: 'Давай отдохнём от комментариев; я тут, если захочешь поговорить.', paused: 'Хорошо, помолчу немного. Скажи «продолжай комментировать», когда захочешь.', resumed: 'Ладно! Снова комментирую твои видео.', paceRare: 'Ладно, буду комментировать реже, время от времени.', paceNormal: 'Ладно, комментирую в обычном ритме.', paceOften: 'Ладно, буду комментировать чаще.' },
  vi: { on: 'Chế độ phản ứng! Mở video đi, mình sẽ xem cùng bạn và nói mình nghĩ gì.', off: 'Được rồi, không bình luận video nữa. Vui ghê.', blind: 'Để xem video cùng bạn mình cần thấy màn hình: hãy cho mình chia sẻ nó.', noHear: 'Ứng dụng này không cho mình nghe âm thanh; mình vẫn xem cùng bạn.', noKey: 'Để nghe video của bạn mình cần khóa Gemini; tạm thời mình chỉ xem thôi.', rest: 'Nghỉ bình luận một lát nhé; mình vẫn ở đây nếu bạn nói chuyện với mình.', paused: 'Được, mình im lặng một lát. Khi nào muốn thì bảo «tiếp tục bình luận» nhé.', resumed: 'Được! Mình bình luận tiếp nhé.', paceRare: 'Được, mình sẽ bình luận ít hơn, thỉnh thoảng thôi.', paceNormal: 'Được, mình bình luận với nhịp bình thường.', paceOften: 'Được, mình sẽ bình luận thường xuyên hơn.' },
  ja: { on: 'リアクションモード！動画を流して、一緒に見て感想を言うね。', off: 'オッケー、もう動画にコメントしないよ。楽しかった。', blind: '一緒に動画を見るには画面が見えないと。画面共有を許可してね。', noHear: 'このアプリは音を聞かせてくれないみたい。画面は一緒に見ているね。', noKey: '動画の音を聞くには Gemini のキーが必要だよ。それまでは見るだけにするね。', rest: 'コメントはちょっとお休みしようか。話しかけてくれたらここにいるよ。', paused: 'わかった、少し黙るね。また聞きたくなったら「コメント続けて」って言ってね。', resumed: 'オッケー、またコメントするね。', paceRare: 'わかった、コメントは少なめで、たまにね。', paceNormal: 'わかった、ふつうのペースでコメントするね。', paceOften: 'わかった、もっとこまめにコメントするね。' },
  de: { on: 'Reaktionsmodus! Mach dein Video an, ich schau mit und sag dir, was ich denke.', off: 'Okay, keine Kommentare mehr zu deinen Videos. Das hat Spaß gemacht.', blind: 'Um deine Videos mit dir zu schauen, muss ich deinen Bildschirm sehen: Lass mich ihn teilen.', noHear: 'Diese App lässt mich den Ton nicht hören; ich schaue trotzdem mit dir zu.', noKey: 'Um deine Videos zu hören, brauche ich einen Gemini-Schlüssel; bis dahin schaue ich nur zu.', rest: 'Machen wir eine kleine Kommentar-Pause; ich bin da, wenn du mit mir reden willst.', paused: 'Okay, ich bin eine Weile still. Sag „kommentier weiter“, wenn du willst.', resumed: 'Okay! Ich kommentiere wieder.', paceRare: 'Okay, ich kommentiere seltener, ab und zu.', paceNormal: 'Okay, ich kommentiere in normalem Tempo.', paceOften: 'Okay, ich kommentiere öfter.' },
  it: { on: 'Modalità reazione! Metti il tuo video, lo guardo con te e ti dico cosa ne penso.', off: 'Ok, niente più commenti ai tuoi video. È stato divertente.', blind: 'Per guardare i tuoi video con te devo vedere lo schermo: fammelo condividere.', noHear: 'Questa app non mi fa sentire il suono; continuo a guardarla con te.', noKey: 'Per sentire i tuoi video mi serve una chiave Gemini; intanto li guardo e basta.', rest: 'Facciamo una pausa dai commenti; sono qui se mi parli.', paused: 'Ok, sto zitta un po’. Dimmi «commenta ancora» quando vuoi.', resumed: 'Ok! Riprendo a commentare.', paceRare: 'Ok, commento meno, ogni tanto.', paceNormal: 'Ok, commento a ritmo normale.', paceOften: 'Ok, commento più spesso.' },
};
const PACE_LINE = { rare: 'paceRare', normal: 'paceNormal', often: 'paceOften' };
const HOUR = 60 * 60 * 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const holdFor = (line) => Math.min(13000, Math.max(5000, 2500 + line.length * 55));

export function reactMode({ cfg, setConfig, lang }) {
  const dev = window.dev;
  const chat = dev?.chat;
  if (!chat || !window.host?.lookSay) return null;
  let state = { sound: false, kind: '', at: 0 };
  on('phone:activity', (s = {}) => { state = { sound: Boolean(s.sound), kind: String(s.kind || ''), at: Date.now() }; });
  let battery = null; // the phone's battery (host.js: battery:update), for the low-battery pause
  on('battery:update', (b) => { if (b && typeof b.percent === 'number') battery = { percent: b.percent, charging: b.charging === true }; });
  // a video on: a video app in front (with "Acceso de uso") or, without it, something playing that isn't music
  const watching = () => Date.now() - state.at < 20000 && (state.kind === 'video' || (state.sound && state.kind !== 'music' && state.kind !== 'game'));
  const active = () => Boolean(cfg().reactMode && cfg().watchScreen);
  const tr = () => T[lang()] || T.en;
  const pace = () => (['rare', 'normal', 'often'].includes(cfg().togetherPace) ? cfg().togetherPace : 'normal');
  const hearing = () => cfg().togetherHear !== false && !audioOff && typeof window.host.hearRecord === 'function' && typeof window.host.hearSay === 'function';
  const busy = () => Boolean(dev.look?.looking || dev.panel?.current || chat.open || window.host.lookResting?.() > Date.now());

  const budget = createBudget({ perHour: 30 }); // AI calls an hour (the look and the sound)
  let paused = false; // «cállate un rato»: no comments until «sigue comentando»
  let audioOff = false; // no sound for this session: no Gemini key, or three silent clips in a row
  let silentStreak = 0;
  let recording = false; // a clip is being recorded: no other comment starts meanwhile
  let lastRest = 0; // her «descansemos» line: once an hour at most

  const say = (line, face = 'calm') => { if (line) dev.panel?.say?.({ kind: 'info', face, line, hold: holdFor(line) }); };

  const lookSay = window.host.lookSay;
  window.host.lookSay = async (req = {}) => {
    const mine = active() && watching() && !String(req.prompt || '').includes('Note for you, never repeat it: the picture');
    const res = await lookSay(mine ? { ...req, prompt: `${req.prompt}\n${NOTE}` } : req);
    if (mine) budget.note(Date.now());
    if (mine && res?.ok && res.text) {
      const text = clean(res.text);
      if (text) {
        // her note of what you watched together: your history, and her conversation
        send('chatlog:add', { q: '🎬', a: text, at: Date.now() });
        chat.history.push({ role: 'assistant', content: `(watching a video together) ${text}` });
      }
    }
    return res;
  };

  // the last seconds of the sound, heard and answered: true when she said it (else the look answers this tick)
  async function heard(rec) {
    const res = await window.host.hearSay({
      audio: rec.audio, format: 'wav', image: rec.image || '', persona: chat.lookPersona(),
      history: chat.history.slice(-8),
      prompt: `(Note for you, never repeat it: this is the sound of the video on the phone right now.)\n${buildPrompt({ hasAudio: true, hasImage: Boolean(rec.image), languageNote: chat.languageNote() })}`,
    }).catch(() => null);
    budget.note(Date.now());
    if (res?.code === 'noear') { audioOff = true; say(tr().noKey); return false; }
    const text = res?.ok ? clean(String(res.text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim()) : '';
    if (!text) return false;
    dev.panel?.say?.({ kind: 'info', badge: 'SCAN', face: 'laugh', line: text, hold: holdFor(text) }); // shown as a look is
    send('chatlog:add', { q: '🎬', a: text, at: Date.now() }); // her note of what you watched together
    chat.history.push({ role: 'assistant', content: `(watching a video together) ${text}` });
    return true;
  }

  // one comment: the sound if she can hear it, else (or when that fails) what is on the screen, as before
  async function comment() {
    if (hearing()) {
      recording = true;
      let rec = null;
      try { rec = await window.host.hearRecord(clipSeconds(pace()), 'system', true); } catch { rec = null; } finally { recording = false; }
      if (busy()) return;
      if (rec?.audio) {
        silentStreak = 0;
        if (await heard(rec)) return;
      } else {
        silentStreak++;
        if (silentStreak >= 3) { audioOff = true; say(tr().noHear); }
      }
    }
    dev.look.now().catch?.(() => {});
  }

  let next = 0;
  setInterval(() => {
    if (!active() || paused || !watching() || document.hidden || !dev.look) return (next = 0);
    const now = Date.now();
    if (!next) next = now + rand(25, 45) * 1000;
    if (now < next || recording || busy()) return;
    const why = pauseReason({ battery: battery?.percent, charging: battery?.charging, budgetOk: budget.allow(now) });
    next = now + nextDelay(pace());
    if (why === 'budget') { if (now - lastRest > HOUR) { lastRest = now; say(tr().rest); } return; }
    if (why === 'battery') return;
    comment().catch(() => {});
  }, 5000);

  return {
    /** "Capri, modo reacción" / "quita el modo reacción" / "comenta más seguido" / "cállate un rato": { line, face } or null. */
    ask(text) {
      const cmd = togetherCommand(text);
      if (!cmd) return null;
      const t = tr();
      if (cmd.act === 'off') {
        paused = false;
        setConfig({ reactMode: false });
        return { line: t.off, face: 'calm' };
      }
      if (cmd.act === 'on') {
        paused = false;
        setConfig({ reactMode: true, watchScreen: true });
        return { line: t.on, face: 'laugh' };
      }
      if (!cfg().reactMode) return null; // the rest only changes what is already on
      if (cmd.act === 'more' || cmd.act === 'less') {
        const p = nextPace(pace(), cmd.act);
        setConfig({ togetherPace: p });
        return { line: t[PACE_LINE[p]], face: 'smug' };
      }
      if (cmd.act === 'pause') {
        paused = true;
        return { line: t.paused, face: 'calm' };
      }
      paused = false;
      return { line: t.resumed, face: 'laugh' };
    },
  };
}
