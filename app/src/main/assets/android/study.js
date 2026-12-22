// Modo estudio: a document you share with her (a PDF or a text file, share.js) can become an exam. She offers it
// after her summary ("¿Quieres que te haga preguntas de examen?"); a «sí», or "hazme preguntas", "examen", "quiz me"…
// starts it. She asks one question at a time (A/B/C/D, V/F or a short answer), corrects, explains why, keeps the score,
// and gives the grade at the end with what to review. "Salir del examen" / "terminar" ends it at any time. The text
// of the document is kept per conversation (memory and localStorage). The pure part is study-core.js.

import { clip } from './longtext.js';
import { STUDY, TYPE_CYCLE, parseQuestion, questionMessages, judgeMessages, parseJudge, gradeLocal, shortMatch, scoreOf, praiseBand, excerptFor, startIntent, exitIntent, yesIntent, answerKind, stripThink } from './study-core.js';

// The chat's nine languages. Her words, not the app's strings (like sleep.js and zen.js).
const T = {
  es: {
    offer: '¿Quieres que te haga preguntas de examen?',
    start: 'Va. Te hago {n} preguntas sobre tu documento. Vamos con la primera.',
    qLabel: 'Pregunta {i} de {n}',
    hintMc: 'Responde con A, B, C o D.',
    hintTf: 'Responde V (verdadero) o F (falso).',
    hintShort: 'Contéstame con tus palabras.',
    right: '¡Bien, choom!',
    wrong: 'No era esa. Era: {a}.',
    fail: 'No pude armar la siguiente pregunta ahora. Lo dejamos aquí; pídemelo otra vez cuando quieras.',
    exitManual: 'Listo, salimos del examen. Llevabas {c} de {t} bien.',
    leftExam: 'Salí del examen para contestarte.',
    final: 'Examen terminado. Nota: {g}/10 ({c} de {t} bien).',
    praise: { high: '¡Eso! Te sabes el documento de memoria.', mid: 'Vas bien, con algunos huecos que se llenan repasando.', low: 'Hoy no fue tu día, pero ahora sabes qué repasar. Lo logras.' },
    review: 'Para repasar:',
    miss: '• {q} Era: {a}. {why}',
    tfTrue: 'Verdadero', tfFalse: 'Falso',
  },
  en: {
    offer: 'Want me to quiz you on it?',
    start: 'Okay. I’ll ask you {n} questions about your document. Here’s the first one.',
    qLabel: 'Question {i} of {n}',
    hintMc: 'Answer with A, B, C or D.',
    hintTf: 'Answer T (true) or F (false).',
    hintShort: 'Answer in your own words.',
    right: 'Nice one, choom!',
    wrong: 'Not that one. It was: {a}.',
    fail: 'I couldn’t make the next question right now. Let’s stop here; ask me again whenever you like.',
    exitManual: 'Okay, we’re out of the exam. You had {c} of {t} right.',
    leftExam: 'I left the exam to answer you.',
    final: 'Exam over. Grade: {g}/10 ({c} of {t} right).',
    praise: { high: 'You know this document cold.', mid: 'You’re doing well, with a few gaps to go over.', low: 'Not your day, but now you know what to review. You’ll get there.' },
    review: 'To review:',
    miss: '• {q} It was: {a}. {why}',
    tfTrue: 'True', tfFalse: 'False',
  },
  fr: {
    offer: 'Tu veux que je te fasse des questions d’examen ?',
    start: 'D’accord. Je te pose {n} questions sur ton document. Voici la première.',
    qLabel: 'Question {i} sur {n}',
    hintMc: 'Réponds par A, B, C ou D.',
    hintTf: 'Réponds V (vrai) ou F (faux).',
    hintShort: 'Réponds avec tes mots.',
    right: 'Bien joué, choom !',
    wrong: 'Ce n’était pas ça. C’était : {a}.',
    fail: 'Je n’ai pas pu préparer la question suivante maintenant. On s’arrête là ; redemande-moi quand tu veux.',
    exitManual: 'Voilà, on sort de l’examen. Tu en avais {c} sur {t}.',
    leftExam: 'Je suis sortie de l’examen pour te répondre.',
    final: 'Examen terminé. Note : {g}/10 ({c} sur {t} juste).',
    praise: { high: 'Tu maîtrises ton document !', mid: 'Ça va, il reste quelques trous à combler en révisant.', low: 'Pas ton jour, mais maintenant tu sais quoi réviser. Tu vas y arriver.' },
    review: 'À revoir :',
    miss: '• {q} C’était : {a}. {why}',
    tfTrue: 'Vrai', tfFalse: 'Faux',
  },
  pt: {
    offer: 'Quer que eu te faça perguntas de prova?',
    start: 'Beleza. Vou te fazer {n} perguntas sobre o seu documento. Vamos à primeira.',
    qLabel: 'Pergunta {i} de {n}',
    hintMc: 'Responde com A, B, C ou D.',
    hintTf: 'Responde V (verdadeiro) ou F (falso).',
    hintShort: 'Me responde com suas palavras.',
    right: 'Isso aí, choom!',
    wrong: 'Não era essa. Era: {a}.',
    fail: 'Não consegui montar a próxima pergunta agora. Paramos aqui; me pede de novo quando quiser.',
    exitManual: 'Pronto, saímos da prova. Você acertou {c} de {t}.',
    leftExam: 'Saí da prova pra te responder.',
    final: 'Prova terminada. Nota: {g}/10 ({c} de {t} certas).',
    praise: { high: 'Você manda bem no documento!', mid: 'Você está indo bem, com alguns buracos pra revisar.', low: 'Hoje não foi seu dia, mas agora você sabe o que revisar. Você consegue.' },
    review: 'Pra revisar:',
    miss: '• {q} Era: {a}. {why}',
    tfTrue: 'Verdadeiro', tfFalse: 'Falso',
  },
  ru: {
    offer: 'Хочешь, я задам тебе экзаменационные вопросы?',
    start: 'Ок. Задам тебе {n} вопросов по твоему документу. Вот первый.',
    qLabel: 'Вопрос {i} из {n}',
    hintMc: 'Ответь A, B, C или D.',
    hintTf: 'Ответь «верно» или «неверно».',
    hintShort: 'Ответь своими словами.',
    right: 'Верно, чумба!',
    wrong: 'Нет, это было: {a}.',
    fail: 'Сейчас не могу составить следующий вопрос. Остановимся здесь; спроси меня снова, когда захочешь.',
    exitManual: 'Ок, выходим из экзамена. Верных ответов: {c} из {t}.',
    leftExam: 'Я вышла из экзамена, чтобы ответить тебе.',
    final: 'Экзамен окончен. Оценка: {g}/10 (верно {c} из {t}).',
    praise: { high: 'Ты знаешь документ наизусть!', mid: 'Неплохо, есть пара пробелов, их можно закрыть повторением.', low: 'Сегодня не твой день, но теперь ты знаешь, что повторить. Получится.' },
    review: 'Повтори:',
    miss: '• {q} Было: {a}. {why}',
    tfTrue: 'Верно', tfFalse: 'Неверно',
  },
  vi: {
    offer: 'Bạn có muốn mình hỏi bạn vài câu kiểm tra không?',
    start: 'Được. Mình sẽ hỏi bạn {n} câu về tài liệu của bạn. Đây là câu đầu tiên.',
    qLabel: 'Câu {i} trên {n}',
    hintMc: 'Trả lời bằng A, B, C hoặc D.',
    hintTf: 'Trả lời Đúng hoặc Sai.',
    hintShort: 'Trả lời bằng lời của bạn.',
    right: 'Đúng rồi, choom!',
    wrong: 'Không phải. Đáp án là: {a}.',
    fail: 'Lúc này mình chưa soạn được câu tiếp theo. Dừng ở đây nhé; bạn cứ hỏi lại khi muốn.',
    exitManual: 'Được, thoát khỏi bài kiểm tra. Bạn làm đúng {c} trên {t}.',
    leftExam: 'Mình thoát bài kiểm tra để trả lời bạn.',
    final: 'Kiểm tra xong. Điểm: {g}/10 ({c} trên {t} câu đúng).',
    praise: { high: 'Bạn nắm chắc tài liệu rồi!', mid: 'Bạn làm khá tốt, còn vài chỗ cần ôn thêm.', low: 'Hôm nay chưa phải ngày của bạn, nhưng giờ bạn biết cần ôn gì. Bạn làm được.' },
    review: 'Cần ôn lại:',
    miss: '• {q} Đáp án: {a}. {why}',
    tfTrue: 'Đúng', tfFalse: 'Sai',
  },
  ja: {
    offer: '試験みたいに質問してほしい？',
    start: 'いいよ。ドキュメントについて{n}問出すね。最初の一問だよ。',
    qLabel: '問題 {i}/{n}',
    hintMc: 'A、B、C、Dのどれかで答えてね。',
    hintTf: '「正しい」か「誤り」で答えてね。',
    hintShort: '自分の言葉で答えてね。',
    right: 'そうだよ、チューム！',
    wrong: 'ちがうよ。答えは：{a}',
    fail: '今は次の問題を作れなかった。ここで止めるね。また聞いてくれたらいつでも。',
    exitManual: 'わかった、試験をおしまいにするね。{t}問中{c}問正解だったよ。',
    leftExam: '返事をするために試験を抜けたよ。',
    final: '試験終了。点数：{g}/10（{t}問中{c}問正解）',
    praise: { high: 'ドキュメント、ばっちりだね！', mid: 'いい感じ。まだ抜けてるところを復習しよう。', low: '今日はいまいちだったけど、何を復習すればいいかわかったね。きっとできるよ。' },
    review: '復習しよう：',
    miss: '・{q} 答え：{a}。{why}',
    tfTrue: '正しい', tfFalse: '誤り',
  },
  de: {
    offer: 'Soll ich dir Prüfungsfragen dazu stellen?',
    start: 'Okay. Ich stelle dir {n} Fragen zu deinem Dokument. Hier ist die erste.',
    qLabel: 'Frage {i} von {n}',
    hintMc: 'Antworte mit A, B, C oder D.',
    hintTf: 'Antworte mit Wahr oder Falsch.',
    hintShort: 'Antworte mit deinen eigenen Worten.',
    right: 'Richtig, Choom!',
    wrong: 'Nicht die. Es war: {a}.',
    fail: 'Die nächste Frage kann ich gerade nicht erstellen. Wir hören hier auf; frag mich wieder, wann du willst.',
    exitManual: 'Okay, wir beenden die Prüfung. Du hattest {c} von {t} richtig.',
    leftExam: 'Ich habe die Prüfung für dich unterbrochen.',
    final: 'Prüfung beendet. Note: {g}/10 ({c} von {t} richtig).',
    praise: { high: 'Du kennst dein Dokument in- und auswendig!', mid: 'Gut gemacht, ein paar Lücken kannst du noch beim Wiederholen schließen.', low: 'Heute lief es nicht, aber jetzt weißt du, was du wiederholen musst. Du schaffst das.' },
    review: 'Zum Wiederholen:',
    miss: '• {q} Es war: {a}. {why}',
    tfTrue: 'Wahr', tfFalse: 'Falsch',
  },
  it: {
    offer: 'Vuoi che ti faccia domande d’esame?',
    start: 'Va bene. Ti faccio {n} domande sul tuo documento. Eccoti la prima.',
    qLabel: 'Domanda {i} di {n}',
    hintMc: 'Rispondi con A, B, C o D.',
    hintTf: 'Rispondi V (vero) o F (falso).',
    hintShort: 'Rispondimi con parole tue.',
    right: 'Bravo, choom!',
    wrong: 'No, non era quella. Era: {a}.',
    fail: 'Non riesco a preparare la prossima domanda adesso. Fermiamoci qui; chiedimelo di nuovo quando vuoi.',
    exitManual: 'Fatto, usciamo dall’esame. Ne avevi {c} su {t} giuste.',
    leftExam: 'Sono uscita dall’esame per risponderti.',
    final: 'Esame finito. Voto: {g}/10 ({c} su {t} giuste).',
    praise: { high: 'Conosci il documento a memoria!', mid: 'Va bene, qualche buco da riempire ripassando.', low: 'Oggi non è andata, ma ora sai cosa ripassare. Ce la farai.' },
    review: 'Da ripassare:',
    miss: '• {q} Era: {a}. {why}',
    tfTrue: 'Vero', tfFalse: 'Falso',
  },
};
const LANG_NAME = { es: 'Spanish', en: 'English', fr: 'French', pt: 'Portuguese', ru: 'Russian', vi: 'Vietnamese', ja: 'Japanese', de: 'German', it: 'Italian' };

const fmt = (line, vars) => String(line || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const newId = () => Date.now() + Math.floor(Math.random() * 1e6);
const keyOf = (conv) => `${STUDY.STORE_KEY}${conv || 'main'}`;

/**
 * Her exam mode. handle(text, { conv, reply }) → { handled } when the message was for the exam (her reply is sent by
 * `reply(line, face, ok)`), or { handled: false, notice } when it was not (notice: a line of hers to say first, when the
 * exam ended because the message was not an answer). remember(...) keeps a document; takeOffer(conv) gives her offer
 * line, once, after her summary of that document.
 */
export function studyMode({ lang }) {
  const docs = new Map(); // conversation → { text, name, at }
  const offers = new Set(); // conversations with a document just shared: her offer goes with her summary
  const awaiting = new Set(); // conversations where she offered: a «sí» starts the exam
  let session = null; // { conv, text, name, n, asked: [], results: [], current }

  const code = () => (T[lang()] ? lang() : 'en');
  const t = () => T[code()];

  function docOf(conv) {
    if (docs.has(conv)) return docs.get(conv);
    try {
      const data = JSON.parse(localStorage.getItem(keyOf(conv)) || 'null');
      if (data && typeof data.text === 'string' && data.text) {
        docs.set(conv, data);
        return data;
      }
    } catch {
      // unreadable: no document here
    }
    return null;
  }

  // `offer`: her exam offer follows her summary here (the Chat tab; the bubble chat has no exam)
  function remember({ text, name = '', conv, offer = false } = {}) {
    const c = conv || window.capriConv || 'main';
    const kept = clip(String(text ?? '').trim(), STUDY.KEEP).text;
    if (!kept) return;
    const doc = { text: kept, name: String(name || ''), at: Date.now() };
    docs.set(c, doc);
    try {
      localStorage.setItem(keyOf(c), JSON.stringify(doc));
    } catch {
      // storage full: kept in memory for this session
    }
    if (offer) offers.add(c);
    if (session?.conv === c) session = null; // a new document: the exam on the old one ends
  }

  function takeOffer(conv) {
    if (!offers.delete(conv)) return '';
    awaiting.add(conv);
    return `\n\n${t().offer}`;
  }

  // one question from her AI, read tolerantly; one more try when her reply isn't JSON. null when she can't.
  async function makeQuestion(s) {
    const excerpt = excerptFor(s.text, s.asked.length, s.n, STUDY.EXCERPT);
    const want = TYPE_CYCLE[s.asked.length % TYPE_CYCLE.length];
    for (let attempt = 0; attempt < 2; attempt++) {
      const messages = questionMessages({
        excerpt, index: s.asked.length, total: s.n, want, asked: s.asked.slice(-10), language: LANG_NAME[code()], retry: attempt > 0,
      });
      const res = await window.host?.chatSend?.({ id: newId(), messages }).catch(() => null);
      if (!res?.ok) return null;
      const got = parseQuestion(res.text);
      if (got.ok) return got.q;
    }
    return null;
  }

  // her next question as the text of her line; null (and the exam ends) when her AI can't write it
  async function nextQuestion(s) {
    const q = await makeQuestion(s);
    if (!q) {
      if (session === s) session = null;
      return null;
    }
    s.asked.push(q.q);
    s.current = q;
    return questionText(q, s.asked.length, s.n);
  }

  function questionText(q, i, n) {
    const head = `${fmt(t().qLabel, { i, n })}: ${q.q}`;
    if (q.type === 'mc') return [head, ...q.options.map((o, k) => `${'ABCD'[k]}) ${o}`), t().hintMc].join('\n');
    if (q.type === 'tf') return `${head}\n${t().hintTf}`;
    return `${head}\n${t().hintShort}`;
  }

  function answerText(q) {
    if (q.type === 'mc') return `${q.answer}) ${q.options[q.answer.charCodeAt(0) - 65]}`;
    if (q.type === 'tf') return q.answer ? t().tfTrue : t().tfFalse;
    return q.answer;
  }

  // her judgment of a short answer; the words in common when her AI doesn't answer
  async function judge(q, said) {
    const res = await window.host?.chatSend?.({
      id: newId(),
      messages: judgeMessages({ question: q.q, expected: q.answer, reply: said, language: LANG_NAME[code()] }),
    }).catch(() => null);
    const verdict = res?.ok ? parseJudge(stripThink(res.text)) : null;
    return verdict || { correct: shortMatch(q.answer, said), why: '' };
  }

  function finalLine(s) {
    const sc = scoreOf(s.results);
    const misses = s.results.filter((r) => !r.correct);
    let out = `${fmt(t().final, { g: sc.grade, c: sc.correct, t: sc.total })}\n${t().praise[praiseBand(sc.grade)]}`;
    if (misses.length) {
      out += `\n\n${t().review}\n${misses.map((r) => fmt(t().miss, { q: r.q, a: r.answer, why: r.why }).trim()).join('\n')}`;
    }
    return out;
  }

  async function start(conv, doc, n, reply) {
    const s = { conv, text: doc.text, name: doc.name, n, asked: [], results: [], current: null };
    session = s;
    window.dispatchEvent(new CustomEvent('capri:away'));
    const first = await nextQuestion(s);
    if (!first) {
      reply(t().fail, 'aside', false);
      return { handled: true };
    }
    reply(`${fmt(t().start, { n })}\n\n${first}`, 'smug');
    return { handled: true };
  }

  async function running(said, reply) {
    const s = session;
    if (exitIntent(said)) {
      const sc = scoreOf(s.results);
      session = null;
      window.dispatchEvent(new CustomEvent('capri:activity-end', { detail: { kind: 'study' } }));
      reply(fmt(t().exitManual, { c: sc.correct, t: sc.total }), 'calm');
      return { handled: true };
    }
    if (!answerKind(said)) {
      session = null;
      return { handled: false, notice: `${t().leftExam}\n\n` };
    }
    const cur = s.current;
    if (!cur) {
      // no question waiting (the last one couldn't be written): a new one
      const next = await nextQuestion(s);
      reply(next ? next : t().fail, next ? 'smug' : 'aside', Boolean(next));
      return { handled: true };
    }
    let correct;
    let note = cur.why; // what she says now: her judge's words for a short answer, else her why
    const g = gradeLocal(cur, said);
    if (g.decided) correct = g.correct;
    else if (g.judge) {
      const verdict = await judge(cur, said);
      correct = verdict.correct;
      if (verdict.why) note = verdict.why;
    } else {
      reply(cur.type === 'mc' ? t().hintMc : t().hintTf, 'look');
      return { handled: true };
    }
    s.results.push({ q: cur.q, correct, answer: answerText(cur), why: cur.why, type: cur.type });
    s.current = null;
    const head = `${correct ? t().right : fmt(t().wrong, { a: answerText(cur) })}${note ? `\n${note}` : ''}`;
    if (s.results.length >= s.n) {
      session = null;
      window.dispatchEvent(new CustomEvent('capri:activity-end', { detail: { kind: 'study' } }));
      reply(`${head}\n\n${finalLine(s)}`, correct ? 'laugh' : 'smug');
      return { handled: true };
    }
    const next = await nextQuestion(s);
    if (!next) {
      reply(`${head}\n\n${t().fail}`, 'aside', false);
      return { handled: true };
    }
    reply(`${head}\n\n${next}`, correct ? 'laugh' : 'look');
    return { handled: true };
  }

  async function handle(text, { conv, reply }) {
    try {
      const said = String(text ?? '').trim();
      const c = conv || window.capriConv || 'main';
      const offered = awaiting.delete(c);
      if (session && session.conv === c) return await running(said, reply);
      const doc = docOf(c);
      if (!doc) return { handled: false };
      if (offered && yesIntent(said)) return await start(c, doc, STUDY.DEFAULT_N, reply);
      const asked = startIntent(said);
      if (asked) return await start(c, doc, asked.n, reply);
      return { handled: false };
    } catch (err) {
      console.error('[capri] study', err);
      session = null;
      return { handled: false };
    }
  }

  return { handle, remember, takeOffer };
}
