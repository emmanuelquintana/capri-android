// Minecraft addons from chat (1.14.0): "hazme un addon de Minecraft con una espada de fuego". Her AI writes the addon as
// JSON; minecraft-core.js checks it and builds the .mcaddon (or .mcpack), then this file saves it to Downloads (Capri
// folder) and opens it so Minecraft imports it. Everything that needs no phone is in minecraft-core.js (tested in Node).

import { call } from './native.js';
import { parse, promptFor, repairPrompt, extract, validate, build, toBase64 } from './minecraft-core.js';
import { addonTextures, textureLine } from './texture.js'; // (1.17.x) real pixel-art textures for the addon's items and blocks; none if it fails

const TIMEOUT_MS = 90 * 1000; // the AI takes 20-60 s; past this it is a failure, not a wait
const PENDING_MS = 25 * 1000; // after "what addon?", the next thing you say is the idea
const MAX_WORDS = 30;

const T = {
  es: {
    ask: '¿Qué addon quieres? Dime, por ejemplo: «una espada de fuego» o «un zombi que suelta diamantes».',
    noAi: 'Para crear el addon necesito una IA conectada. Conéctala en Ajustes y vuelve a pedírmelo.',
    working: 'Voy con tu addon, tarda entre 20 y 60 segundos. Lo estoy armando…',
    noAnswer: 'Mi IA no respondió a tiempo. Inténtalo otra vez en un momento.',
    done: 'Listo, hice «{name}» con {count} archivos y lo guardé en {path}. Ya lo abrí para que Minecraft lo importe.',
    how: 'Para usarlo: crea o edita un mundo > Complementos > activa los paquetes que aparezcan.',
    fail: 'No logré hacer el addon: {why}. Prueba con otra idea o dame más detalles.',
    tooBig: 'Quedó demasiado grande para el teléfono. Pídeme algo más sencillo.',
    kept: 'la app de Capri (no pude guardarlo en Descargas)',
  },
  en: {
    ask: 'What addon do you want? Tell me, for example: “a sword that shoots fire” or “a zombie that drops diamonds”.',
    noAi: 'I need an AI connected to make the addon. Connect one in Settings and ask me again.',
    working: 'On it. It takes 20 to 60 seconds, I’m building it…',
    noAnswer: 'My AI didn’t answer in time. Try again in a moment.',
    done: 'Done, I made “{name}” with {count} files and saved it in {path}. I opened it so Minecraft can import it.',
    how: 'To use it: create or edit a world > Add-ons > turn on the packs that show up.',
    fail: 'I couldn’t make the addon: {why}. Try another idea or give me more details.',
    tooBig: 'It came out too big for the phone. Ask me for something simpler.',
    kept: 'the Capri app (I couldn’t save it in Downloads)',
  },
  fr: {
    ask: 'Quel addon veux-tu ? Dis-moi, par exemple : « une épée de feu » ou « un zombie qui lâche des diamants ».',
    noAi: 'Il me faut une IA connectée pour faire l’addon. Connecte-en une dans Réglages et redemande-moi.',
    working: 'C’est parti, ça prend 20 à 60 secondes, je le fabrique…',
    noAnswer: 'Mon IA n’a pas répondu à temps. Réessaie dans un instant.',
    done: 'C’est fait, j’ai créé « {name} » avec {count} fichiers et je l’ai enregistré dans {path}. Je l’ai ouvert pour que Minecraft l’importe.',
    how: 'Pour l’utiliser : crée ou modifie un monde > Modules complémentaires > active les paquets qui apparaissent.',
    fail: 'Je n’ai pas réussi l’addon : {why}. Essaie une autre idée ou donne-moi plus de détails.',
    tooBig: 'Il est trop gros pour le téléphone. Demande-moi quelque chose de plus simple.',
    kept: 'l’app Capri (je n’ai pas pu le mettre dans Téléchargements)',
  },
  pt: {
    ask: 'Qual addon você quer? Me diga, por exemplo: “uma espada de fogo” ou “um zumbi que solta diamantes”.',
    noAi: 'Preciso de uma IA conectada para criar o addon. Conecte uma em Ajustes e me peça de novo.',
    working: 'Tô nisso, leva de 20 a 60 segundos, estou montando…',
    noAnswer: 'Minha IA não respondeu a tempo. Tente de novo daqui a pouco.',
    done: 'Pronto, fiz “{name}” com {count} arquivos e salvei em {path}. Já abri para o Minecraft importar.',
    how: 'Para usar: crie ou edite um mundo > Complementos > ative os pacotes que aparecerem.',
    fail: 'Não consegui fazer o addon: {why}. Tente outra ideia ou me dê mais detalhes.',
    tooBig: 'Ficou grande demais para o celular. Peça algo mais simples.',
    kept: 'o app da Capri (não consegui salvar em Downloads)',
  },
  ru: {
    ask: 'Какой аддон сделать? Скажи, например: «меч из огня» или «зомби, который роняет алмазы».',
    noAi: 'Для аддона нужен подключённый ИИ. Подключи его в Настройках и попроси меня снова.',
    working: 'Делаю, это займёт 20–60 секунд…',
    noAnswer: 'Мой ИИ не ответил вовремя. Попробуй чуть позже.',
    done: 'Готово, сделала «{name}»: {count} файлов, сохранила в {path}. Открыла, чтобы Minecraft его импортировал.',
    how: 'Чтобы включить: создай или измени мир > Дополнения > включи пакеты, которые появятся.',
    fail: 'Не смогла сделать аддон: {why}. Попробуй другую идею или расскажи подробнее.',
    tooBig: 'Получилось слишком большим для телефона. Попроси что-нибудь попроще.',
    kept: 'приложение Capri (не получилось сохранить в «Загрузки»)',
  },
  vi: {
    ask: 'Bạn muốn addon gì? Ví dụ: “một thanh kiếm lửa” hoặc “một con zombie rơi kim cương”.',
    noAi: 'Mình cần một AI đã kết nối để làm addon. Kết nối trong Cài đặt rồi nhờ mình lại nhé.',
    working: 'Mình làm ngay, mất khoảng 20 đến 60 giây…',
    noAnswer: 'AI của mình không trả lời kịp. Thử lại sau một chút nhé.',
    done: 'Xong, mình đã làm “{name}” gồm {count} tệp và lưu vào {path}. Mình đã mở để Minecraft nhập vào.',
    how: 'Để dùng: tạo hoặc chỉnh một thế giới > Bổ sung > bật các gói hiện ra.',
    fail: 'Mình chưa làm được addon: {why}. Thử ý tưởng khác hoặc kể rõ hơn nhé.',
    tooBig: 'Nó quá lớn cho điện thoại. Hãy nhờ mình việc đơn giản hơn.',
    kept: 'app Capri (mình không lưu được vào Tải xuống)',
  },
  ja: {
    ask: 'どんなアドオンを作る？ たとえば「火の剣」「ダイヤを落とすゾンビ」みたいに教えて。',
    noAi: 'アドオンを作るには、つながったAIが必要だよ。設定でつないで、もう一度頼んでね。',
    working: '作るね。20〜60秒くらいかかるよ…',
    noAnswer: 'AIが間に合わなかったよ。少し経ってからもう一度試してね。',
    done: '「{name}」を作ったよ（ファイル{count}個）。{path}に保存して、Minecraftで読み込めるように開いたよ。',
    how: '使うには：ワールドを作成か編集 › アドオン › 表示されたパックをオンにしてね。',
    fail: 'アドオンを作れなかったよ：{why}。別のアイデアで試すか、もう少し詳しく教えてね。',
    tooBig: 'スマホには大きすぎたよ。もっと簡単なものを頼んでね。',
    kept: 'Capriのアプリ内（ダウンロードには保存できなかったよ）',
  },
  de: {
    ask: 'Welches Addon soll ich machen? Sag es mir, zum Beispiel: „ein Feuerschwert“ oder „ein Zombie, der Diamanten fallen lässt“.',
    noAi: 'Dafür brauche ich eine verbundene KI. Verbinde sie unter Einstellungen und frag mich dann noch mal.',
    working: 'Ich bin dran, das dauert 20 bis 60 Sekunden…',
    noAnswer: 'Meine KI hat nicht rechtzeitig geantwortet. Versuch es gleich noch mal.',
    done: 'Erledigt, ich habe „{name}“ mit {count} Dateien gemacht und in {path} gespeichert. Ich habe es geöffnet, damit Minecraft es importiert.',
    how: 'So benutzt du es: Welt erstellen oder bearbeiten › Add-ons › die erscheinenden Pakete aktivieren.',
    fail: 'Ich konnte das Addon nicht machen: {why}. Versuch eine andere Idee oder beschreib sie genauer.',
    tooBig: 'Das ist für das Handy zu groß geworden. Frag mich nach etwas Einfacherem.',
    kept: 'der Capri-App (ich konnte es nicht in Downloads speichern)',
  },
  it: {
    ask: 'Quale addon vuoi? Dimmelo, per esempio: «una spada di fuoco» o «uno zombie che lascia diamanti».',
    noAi: 'Mi serve un’IA collegata per creare l’addon. Collegala in Impostazioni e chiedimelo di nuovo.',
    working: 'Ci sono, ci vogliono 20-60 secondi, lo sto costruendo…',
    noAnswer: 'La mia IA non ha risposto in tempo. Riprova tra poco.',
    done: 'Fatto, ho creato «{name}» con {count} file e l’ho salvato in {path}. L’ho aperto perché Minecraft lo importi.',
    how: 'Per usarlo: crea o modifica un mondo > Componenti aggiuntivi > attiva i pacchetti che compaiono.',
    fail: 'Non sono riuscita a fare l’addon: {why}. Prova un’altra idea o dammi più dettagli.',
    tooBig: 'È venuto troppo grande per il telefono. Chiedimi qualcosa di più semplice.',
    kept: 'l’app di Capri (non sono riuscita a salvarlo in Download)',
  },
};

const fill = (line, vars) => String(line).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

// the AI's answer as an addon, or why not (the errors go back to it once)
const check = (raw) => {
  const spec = extract(raw);
  return spec ? validate(spec) : { ok: false, errors: ['the answer was not valid JSON'] };
};

export function minecraft(dev) {
  let pending = null; // { kind, until }: she asked which addon; the next thing you say is the idea
  const lang = () => (T[dev.brain?.lang] ? dev.brain.lang : 'en');

  /** What she understood: { kind: 'minecraft', parsed } for her chat (chat.asked), or null. Reads only. */
  function asked(text) {
    const said = String(text ?? '').trim();
    const parsed = parse(said, lang());
    if (parsed) return { kind: 'minecraft', parsed };
    if (pending && Date.now() < pending.until && said && said.split(/\s+/).length <= MAX_WORDS) {
      return { kind: 'minecraft', parsed: { idea: said, kind: pending.kind } };
    }
    return null;
  }

  // one message to her AI, with a time limit: the text it answered, or null
  async function ask(messages) {
    let guard;
    const timedOut = new Promise((r) => { guard = setTimeout(() => r({ ok: false, error: 'timeout' }), TIMEOUT_MS); });
    try {
      const res = await Promise.race([
        window.host.chatSend({ id: Date.now(), messages }).catch((err) => ({ ok: false, error: err.message })),
        timedOut,
      ]);
      return res?.ok ? res.text : null;
    } finally {
      clearTimeout(guard);
    }
  }

  /** Do it: { line, face }. */
  async function run(want) {
    const t = T[lang()];
    const parsed = want.parsed;
    pending = null;
    if (!parsed.idea) {
      pending = { kind: parsed.kind, until: Date.now() + PENDING_MS };
      return { line: t.ask, face: 'look' };
    }
    const status = await window.host.chatStatus().catch(() => ({ ok: false }));
    if (!status?.ok) return { line: t.noAi, face: 'aside' };
    dev.capri?.pulse?.();
    dev.panel?.say?.({ kind: 'info', face: 'look', line: t.working, quote: '', hold: null }); // shown while her AI works
    const idea = parsed.kind === 'pack' ? `${parsed.idea} (a texture pack: only RP/ files, no BP/)` : parsed.idea;

    let raw = await ask(promptFor(idea, lang()));
    if (raw == null) return { line: t.noAnswer, face: 'wide' };
    let v = check(raw);
    if (!v.ok) { // one repair round: her AI fixes what the checks listed
      raw = await ask(repairPrompt(raw, v.errors));
      if (raw == null) return { line: t.noAnswer, face: 'wide' };
      v = check(raw);
      if (!v.ok) return { line: fill(t.fail, { why: v.errors.slice(0, 2).join('; ') }), face: 'wide' };
    }

    // (1.17.x) the addon's textures: one batch to her AI, with a time limit. Nothing made, or a build that fails with
    // them: the addon is built exactly as before (the same spec, the same line)
    const tex = await addonTextures(v.spec, { idea: parsed.idea, lang: lang() }).catch(() => null);
    let b = build(tex?.made ? tex.spec : v.spec, { idea: parsed.idea });
    let textured = Boolean(tex?.made) && Boolean(b?.ok);
    if (!b?.ok && tex?.made) b = build(v.spec, { idea: parsed.idea });
    if (!b?.ok) return { line: t.tooBig, face: 'wide' };
    const saved = await call('addon:save', { name: b.file, b64: toBase64(b.bytes) }).catch(() => null);
    await call('addon:open', { name: b.file, path: saved?.path }).catch(() => null); // Android's "open with" (name); the PC opens the saved path
    dev.capri?.pulse?.();
    const path = saved?.saved ? saved.path : t.kept;
    let extra = '';
    let picture = {};
    if (textured) {
      // so «hazla más roja» or «otra versión de las texturas» changes these textures (texture.js), and a sheet to look at
      dev.texture?.remember?.({ base: v.spec, spec: tex.spec, paths: tex.paths, idea: parsed.idea });
      extra = ` ${textureLine(lang(), 'addonMade', { made: tex.made })}`;
      if (tex.sheet) picture = (await dev.texture?.picture?.(`capri-addon-${Date.now().toString(36)}.png`, tex.sheet).catch(() => null)) ?? {};
    }
    return { line: `${fill(t.done, { name: b.name, count: b.count, path })} ${t.how}${extra}`, face: 'smug', ...picture };
  }

  return { asked, run };
}
