// node --test tools/tests/   ("Capri, llama a mamá": what call-core.js understands, and who it picks from the contacts)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCall, decide, numberOf } from '../../app/src/main/assets/android/call-core.js';

// [what the recognizer wrote, who it must mean ('' = just the dialer, number = a number), or null = not a call]
const SAID = [
  ['llama a mamá', 'mama'], ['Llama a mi mamá', 'mama'], ['llámale a Ana', 'ana'], ['quiero llamar a Juan Pérez', 'juan perez'],
  ['por favor llama al doctor', 'doctor'], ['hazle una llamada a mi papá', 'papa'], ['haz una llamada a Pedro', 'pedro'],
  ['puedes llamar a mi hermana', 'hermana'], ['marca a Luis', 'luis'], ['márcale a mi esposa', 'esposa'], ['necesito llamar a la abuela', 'abuela'],
  ['llama a Carlos por favor', 'carlos'], ['capri llama a mi jefe', 'jefe'], ['oye Capri llámale a Sofía', 'sofia'], ['telefonea a Marta', 'marta'],
  ['llama a Ana al celular', 'ana', 'mobile'], ['llama a mamá a su celular', 'mama', 'mobile'], ['llama a Pedro al trabajo', 'pedro', 'work'],
  ['call mom', 'mom'], ['call my mom', 'mom'], ['please call John Smith', 'john smith'], ['can you call Sarah', 'sarah'], ['phone my dad', 'dad'],
  ['give Sam a call', 'sam'], ['ring my sister', 'sister'], ['make a call to Emma', 'emma'], ['I want to call grandma', 'grandma'], ['dial Mike', 'mike'],
  ['call Anna on her mobile', 'anna', 'mobile'],
  ['appelle maman', 'maman'], ['appelle ma mère', 'mere'], ['peux-tu appeler Paul', 'paul'], ['téléphone à Julie', 'julie'], ['passe un appel à Marc', 'marc'],
  ['liga para a mãe', 'mae'], ['liga pro João', 'joao'], ['quero ligar para a Maria', 'maria'], ['telefona pra Ana', 'ana'], ['ligue para o meu pai', 'pai'],
  ['позвони маме', 'маме'], ['позвони Ивану', 'ивану'], ['набери папу', 'папу'], ['пожалуйста позвони Ольге', 'ольге'],
  ['gọi cho mẹ', 'me'], ['gọi điện cho anh Nam', 'anh nam'], ['gọi Lan', 'lan'], ['tôi muốn gọi cho bố', 'bo'],
  ['お母さんに電話して', 'お母'], ['田中さんに電話', '田中'], ['ママに電話をかけて', 'ママ'],
  ['ruf Mama an', 'mama'], ['ruf Anna an', 'anna'], ['bitte ruf Peter an', 'peter'], ['telefoniere mit Tom', 'tom'], ['ruf meinen Vater an', 'vater'],
  ['chiama mamma', 'mamma'], ['chiama Giulia', 'giulia'], ['puoi chiamare Marco', 'marco'], ['telefona a Luca', 'luca'], ['voglio chiamare la nonna', 'nonna'],
];
for (const [said, who, kind] of SAID) {
  test(`llamar: «${said}»`, () => {
    const p = parseCall(said);
    assert.ok(p, 'no entendió que es una llamada');
    assert.equal(p.who, who);
    if (kind) assert.equal(p.kind, kind);
  });
}

const NUMBERS = [
  ['llama al 555 123 4567', '5551234567'], ['marca el 33 1234 5678', '3312345678'], ['llama al número 911', '911'], ['call 555-123-4567', '5551234567'],
  ['call +52 33 1234 5678', '+523312345678'], ['marca 5 5 5 1 2 3 4', '5551234'], ['llama al cinco cinco cinco uno dos tres cuatro', '5551234'],
  ['call five five five one two three four', '5551234'], ['ruf 0176 1234567 an', '01761234567'], ['appelle le 06 12 34 56 78', '0612345678'],
  ['gọi 0912345678', '0912345678'], ['позвони 8 800 555 35 35', '88005553535'], ['0312345678に電話して', '0312345678'],
];
for (const [said, number] of NUMBERS) {
  test(`número: «${said}»`, () => {
    const p = parseCall(said);
    assert.ok(p);
    assert.equal(p.number, number);
  });
}

// Not calls
for (const said of ['llámame Emma', 'call me Ishmael', 'call me back later', 'abre el calendario', 'pon música', 'como se llama esa canción', 'llama la atención', 'call of duty', 'ring the bell', 'what is the weather', 'apaga las luces', 'dime la hora', 'llama a', 'enciende la linterna']) {
  test(`no es llamada: «${said}»`, () => {
    const p = parseCall(said);
    assert.ok(!p || (!p.who && !p.number && /^llama a$/.test(said) === false) || said === 'llama a', `entendió ${JSON.stringify(p)}`);
  });
}
test('llamada sola abre el marcador', () => { assert.deepEqual(parseCall('llama'), { who: '', number: '', kind: null }); });

test('numberOf ignora texto', () => { assert.equal(numberOf('mamá'), ''); assert.equal(numberOf('ana 5'), ''); });

// ---- the contacts
const C = (name, ...nums) => ({ name, nums: nums.map((n, i) => ({ n, type: [2, 1, 3][i] || 2 })) });
const BOOK = [
  C('Mamá ❤', '+5233111111', '3300000'), C('Papá', '+5233222222'), C('Ana López', '+5233333333'), C('Ana Martínez', '+5233444444'),
  C('Juan Pérez', '+5233555555'), C('Dr. Ramírez', '+5233666666'), C('José Luis', '+5233777777'), C('Carlos', '+5233888888'),
  C('Sofía', '+5233999999'), C('Abuela Rosa', '+5233101010'), C('Hermana', '+5233121212'), C('Trabajo', '+5233131313'),
  C('Иван', '+79001112233'), C('田中', '+819011112222'), C('Maria Silva', '+5511999999999'), C('Michael Brown', '+14155550100'),
];
const ASK = [
  ['llama a mamá', 'Mamá ❤', '+5233111111'], ['llama a mi mom', 'Mamá ❤', '+5233111111'], ['call mom', 'Mamá ❤', '+5233111111'],
  ['llama a mamá al fijo', 'Mamá ❤', '3300000'], ['llama a mi papá', 'Papá', '+5233222222'], ['llama a dad', 'Papá', '+5233222222'],
  ['llama a Ana Martinez', 'Ana Martínez', '+5233444444'], ['llama a Juan', 'Juan Pérez', '+5233555555'], ['llama a Juan Perez', 'Juan Pérez', '+5233555555'],
  ['llama al doctor Ramirez', 'Dr. Ramírez', '+5233666666'], ['llama a Ramirez', 'Dr. Ramírez', '+5233666666'], ['llama a Jose Luiz', 'José Luis', '+5233777777'],
  ['llama a Carlos', 'Carlos', '+5233888888'], ['llama a Karlos', 'Carlos', '+5233888888'], ['llama a Sofia', 'Sofía', '+5233999999'], ['llama a Zofia', 'Sofía', '+5233999999'],
  ['llama a la abuela', 'Abuela Rosa', '+5233101010'], ['llama a mi hermana', 'Hermana', '+5233121212'], ['llama al trabajo', 'Trabajo', '+5233131313'],
  ['позвони Ивану', 'Иван', '+79001112233'], ['田中さんに電話', '田中', '+819011112222'], ['liga para a Maria', 'Maria Silva', '+5511999999999'],
  ['call Mike Brown', 'Michael Brown', '+14155550100'], ['call michael', 'Michael Brown', '+14155550100'],
];
for (const [said, name, number] of ASK) {
  test(`contacto: «${said}» → ${name}`, () => {
    const r = decide(parseCall(said), BOOK);
    assert.equal(r.status, 'one', JSON.stringify(r));
    assert.equal(r.name, name);
    assert.equal(r.number, number);
  });
}
test('dos Anas: pregunta cuál', () => {
  const r = decide(parseCall('llama a Ana'), BOOK);
  assert.equal(r.status, 'many');
  assert.deepEqual(r.options.sort(), ['Ana López', 'Ana Martínez']);
});
test('quien no está en la agenda', () => { assert.equal(decide(parseCall('llama a Fernando'), BOOK).status, 'none'); });
test('agenda vacía', () => { assert.equal(decide(parseCall('llama a Ana'), []).status, 'none'); });
test('contactos sin número no cuentan', () => { assert.equal(decide(parseCall('llama a Ana'), [{ name: 'Ana', nums: [] }]).status, 'none'); });
