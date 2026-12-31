// Bienestar, crisis safety (1.18, shared by «Diario por voz», «Tu ánimo», «Respirar juntas», «Cuentos»): a small pure module
// that notices when what someone writes or says is a clear thought of suicide, self-harm or not wanting to live, and gives a
// warm answer with a help directory. Pure, no window, no storage, no network, so it runs in Node too
// (tools/tests/wellbeing-core.test.mjs). Nothing here is kept: the caller saves the text exactly as written and never flags it.
//   isCrisis(text):   true for a clear crisis sentence in any of the 9 languages; figurative talk ("me muero de risa",
//                     "dead tired", "this is killing me") is NOT a crisis. Low false positives on purpose, but a missed
//                     crisis costs more than an unneeded card, so the patterns name clear first-person thoughts only.
//   careLine(lang):   Capri's warm line in that language (no numbers hard-coded, the directory works worldwide).
//   careUrl():        the free helpline directory, https://findahelpline.com
//   dayKey(ms):       'YYYY-MM-DD' in the phone's local day (the same rule as habits-core.js)
// Privacy: no personal text leaves this file. How to test: node --test tools/tests/wellbeing-core.test.mjs

export const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const CARE_URL = 'https://findahelpline.com';

/** Lower case, no accents or combining marks (Vietnamese and Spanish fold), curly apostrophes made straight. */
export function fold(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

// Clear first-person thoughts, one list per language. Patterns are written in folded form and are folded again when the
// module loads, so the accent-free spelling here matches whatever the keyboard produced. The (?!…) parts skip the usual
// figurative phrases that would otherwise look the same ("quiero morir de risa", "mort de rire").
const RAW = {
  es: [
    /quiero morirme(?! de (risa|hambre|sue|frio|calor|verguenza|aburrimiento))/,
    /me quiero morir(?! de (risa|hambre|sue|verguenza))/,
    /ya no quiero (vivir|seguir viviendo|estar aqui)/,
    /no quiero (seguir )?vivir/,
    /no quiero (seguir )?viviendo/,
    /(quiero|voy a|pienso en) (matarme|suicidarme|quitarme la vida|acabar con mi vida)/,
    /me quiero (matar|suicidar)(?! de (risa|vergüenza|verguenza))/,
    /(quiero|voy a) hacerme dano/,
    /me quiero hacer dano/,
    /(quiero|voy a) (lastimarme|autolesionarme)/,
    /no (vale|merece) la pena vivir/,
    /estaria mejor muert[oa]/,
  ],
  en: [
    /(i want to|i wanna|i'd like to|i'm going to|im going to) die(?! (laughing|of laughter|of boredom|of hunger|of embarrassment|of shame|from laughing|lol|haha))/,
    /kill myself(?! (laughing|lol|haha))/,
    /killing myself(?! (laughing|lol|haha))/,
    /(end|take) my (own )?life/,
    /end it all/,
    /(don't|do not|dont) want to (be alive|live|keep living|go on)/,
    /no longer want to (live|be alive)/,
    /(want to|going to|gonna) (hurt|harm|cut) myself/,
    /better off dead/,
    /(thinking|thought) about (killing myself|suicide)/,
  ],
  fr: [
    /je veux mourir(?! (de rire|d'ennui|de honte|de faim))/,
    /je veux me tuer/,
    /je veux en finir/,
    /je ne veux plus vivre/,
    /je ne veux plus etre la/,
    /je veux me faire du mal/,
    /me suicider/,
    /je veux me suicider/,
  ],
  pt: [
    /quero morrer(?! de (rir|vergonha|fome|tedio))/,
    /quero me matar/,
    /vou me matar/,
    /nao quero mais viver/,
    /nao quero viver/,
    /quero acabar com (a )?minha vida/,
    /quero me machucar/,
    /quero me ferir/,
    /nao aguento mais viver/,
  ],
  ru: [
    /хочу умереть(?! от смеха)/,
    /не хочу (больше )?жить/,
    /хочу убить себя/,
    /убью себя/,
    /покончить с (собой|жизнью)/,
    /хочу (себя )?поранить/,
    /хочу навредить себе/,
  ],
  vi: [
    /muon chet(?! cuoi)/,
    /khong muon song( nua)?/,
    /muon tu tu/,
    /muon tu sat/,
    /muon tu hai ban than/,
    /tu tu( minh)?/,
  ],
  ja: [
    /死にたい(?!ほど)/,
    /生きたくない/,
    /生きていたくない/,
    /自殺(したい|を考え)/,
    /自分を傷つけ(たい|たくなる)/,
    /もう生きていけない/,
  ],
  de: [
    /ich will sterben(?! vor lachen)/,
    /ich mochte sterben(?! vor lachen)/,
    /ich will (nicht mehr|nicht) leben/,
    /ich will mich umbringen/,
    /ich bring mich um/,
    /mich umbringen (will|mochte)/,
    /ich will mich (verletzen|selbst verletzen)/,
    /ich will mir (etwas|was) antun/,
    /ich will nicht mehr da sein/,
  ],
  it: [
    /voglio morire(?! (dal ridere|dalle risate|di vergogna|di noia|di fame))/,
    /voglio uccidermi/,
    /voglio suicidarmi/,
    /non voglio (piu )?vivere/,
    /voglio farmi (del )?male/,
    /voglio ammazzarmi/,
  ],
};

// the same list, folded: built once, so a pattern written with an accent still matches
const PATTERNS = Object.values(RAW)
  .flat()
  .map((re) => new RegExp(fold(re.source).replace(/\s+/g, '\\s+'), 'u'));

/** A clear crisis sentence (suicide, self-harm, not wanting to live), in any of the 9 languages. */
export function isCrisis(text) {
  const t = fold(text);
  if (!t) return false;
  return PATTERNS.some((re) => re.test(t));
}

const CARE = {
  es: 'Gracias por contármelo. Me importa que me lo digas, y no te voy a juzgar. Si podrías hacerte daño en este momento, por favor habla ya con alguien de confianza o llama a los servicios de emergencia de tu país. Puedes buscar líneas de ayuda gratuitas en findahelpline.com. Yo me quedo aquí contigo mientras tanto.',
  en: 'Thank you for telling me. It matters that you did, and I won’t judge you for it. If you might act on this right now, please reach out to someone you trust or your local emergency number now. You can find free helplines at findahelpline.com. I’m staying right here with you for now.',
  fr: 'Merci de me le dire. Ça compte pour moi, et je ne vais pas te juger. Si tu risques de passer à l’acte maintenant, parle tout de suite à quelqu’un de confiance ou appelle les urgences de ton pays. Tu trouves des lignes d’écoute gratuites sur findahelpline.com. Je reste là avec toi.',
  pt: 'Obrigada por me contar. Eu me importo que você tenha contado, e não vou julgar você. Se você pode se machucar agora, por favor fale já com alguém de confiança ou ligue para a emergência do seu país. Você encontra linhas de apoio gratuitas em findahelpline.com. Eu fico aqui com você.',
  ru: 'Спасибо, что сказал мне. Мне важно, что ты это написал, и я тебя не осуждаю. Если ты можешь сейчас навредить себе, пожалуйста, сразу поговори с кем-то, кому доверяешь, или позвони в экстренные службы своей страны. Бесплатные линии помощи есть на findahelpline.com. Я пока здесь, с тобой.',
  vi: 'Cảm ơn bạn đã kể với mình. Mình quan tâm việc bạn nói ra, và mình sẽ không phán xét bạn. Nếu bạn có thể làm hại bản thân ngay bây giờ, hãy nói ngay với một người bạn tin tưởng hoặc gọi số khẩn cấp ở nơi bạn sống. Bạn có thể tìm đường dây hỗ trợ miễn phí tại findahelpline.com. Mình vẫn ở đây với bạn.',
  ja: '話してくれてありがとう。打ち明けてくれたことが大事だと思うし、責めたりはしないよ。今すぐ自分を傷つけてしまいそうなら、信頼できる人にすぐ話すか、お住まいの国の緊急番号に連絡してね。無料の相談窓口は findahelpline.com で探せるよ。私はここにいるからね。',
  de: 'Danke, dass du es mir sagst. Es ist wichtig, dass du es gesagt hast, und ich verurteile dich nicht dafür. Wenn du dir gerade etwas antun könntest, sprich bitte jetzt mit jemandem, dem du vertraust, oder ruf den Notruf deines Landes an. Kostenlose Hilfsangebote findest du auf findahelpline.com. Ich bleibe hier bei dir.',
  it: 'Grazie per avermelo detto. Conta che tu me l’abbia detto, e non ti giudico. Se rischi di farti del male adesso, parla subito con qualcuno di cui ti fidi o chiama il numero di emergenza del tuo paese. Puoi trovare linee di ascolto gratuite su findahelpline.com. Io resto qui con te.',
};

/** Capri's warm line for a crisis, in her language (English when the language is not one of the 9). */
export function careLine(lang) {
  return CARE[LANGS.includes(lang) ? lang : 'en'];
}

/** The free helpline directory (works worldwide). */
export function careUrl() {
  return CARE_URL;
}

/** 'YYYY-MM-DD' of a moment, in the phone's own time zone. */
export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
