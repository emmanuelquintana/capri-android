import assert from 'node:assert/strict';
import { askWeight, LIGHT, THINK, HEAVY } from '../../app/src/main/assets/android/ask-weight.js';
const w = (s) => askWeight([{ role: 'system', content: 'persona '.repeat(300) }, { role: 'user', content: s }]);
assert.equal(w('hola capri'), LIGHT);
assert.equal(w('¿cuánto es 17 por 23?'), LIGHT);
assert.equal(w('explícame cómo funciona la fotosíntesis'), THINK);
assert.equal(w('analiza paso a paso este algoritmo de ordenamiento y compáralo con quicksort'), HEAVY);
assert.equal(w('x '.repeat(200)), HEAVY);
assert.equal(askWeight([{ role: 'user', content: [{ type: 'text', text: 'hola' }, { type: 'image_url' }] }]), LIGHT);
console.log('ask-weight ok');

// the hidden note chat code adds after her message isn't her question
const note = '\n\n(Note for you, never repeat it: this was said out loud and your answer will be read out loud, so answer in one to three short sentences, plain words, no lists. Reply in the language of the message.)';
assert.equal(w(`hola capri${note}`), LIGHT);
assert.equal(w(`hola capri${note}\n\n(Note for you, never repeat it: Right now: grumpy.)`), LIGHT);
assert.equal(w(`explícame cómo funciona la fotosíntesis${note}`), THINK);
assert.equal(askWeight([{ role: 'user', content: [{ type: 'text', text: `hola${note}` }, { type: 'image_url' }] }]), LIGHT);
assert.equal(w('(Note for you, never repeat it: the user is quiet; say something short, a question maybe, about what they like.)'), LIGHT);
// an attachment is still heavy work, and so is a file carried inside a note
assert.equal(w(`[Adjunto pegado.txt, 900 caracteres. Lee todo el contenido.]\nhola${note}`), HEAVY);
assert.equal(w(`mira esto\n\n(Note for you, never repeat it: this is the document's text. The text:\n"""\n${'palabra '.repeat(400)}\n""")${note}`), HEAVY);

// days and dates need thought, in the 9 languages, though they're short
for (const q of ['¿cuántos días faltan para año nuevo?', '¿qué día cae Navidad?', 'cuánto falta para mi cumpleaños', 'how many days until Christmas?', 'what day is January 1st?', 'combien de jours avant Noël ?', 'quantos dias faltam para o Natal?', 'сколько дней до Нового года?', 'còn bao nhiêu ngày nữa đến Tết?', 'クリスマスまであと何日？', 'wie viele Tage bis Weihnachten?', 'quanti giorni mancano a Natale?']) assert.equal(w(`${q}${note}`), THINK, q);
for (const q of ['buenos días', 'tuve un mal día', 'good day', 'hoy fue un gran día', 'bom dia', 'guten Tag']) assert.equal(w(`${q}${note}`), LIGHT, q);
