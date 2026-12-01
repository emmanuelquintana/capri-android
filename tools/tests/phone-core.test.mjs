// "Capri, llama a mamá": what phone-core.js reads as a call, in her 9 languages, and what it leaves alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCall, numberOf } from '../../app/src/main/assets/android/phone-core.js';

const NUMBER = [
  ['llama al 555 123 4567', '5551234567'], ['marca el 911', '911'], ['call 555-123-4567', '5551234567'], ['dial 112', '112'],
  ['llama al +52 55 1234 5678', '+525512345678'], ['llama al cinco cinco uno dos tres cuatro cinco seis siete ocho', '5512345678'],
  ['appelle le 01 23 45 67 89', '0123456789'], ['liga para 11 98765 4321', '11987654321'], ['позвони 8 800 555 35 35', '88005553535'],
  ['gọi cho 0912 345 678', '0912345678'], ['ruf 030 123456 an', '030123456'], ['chiama il 06 1234 5678', '0612345678'],
];
for (const [said, number] of NUMBER) test(`number: ${said}`, () => assert.equal(parseCall(said)?.number, number));

const NAME = [
  ['llama a Juan', 'Juan'], ['llámale a Juan Pérez por favor', 'Juan Pérez'], ['hazme una llamada a mi abuela', 'abuela'],
  ['quiero llamar a Ana', 'Ana'], ['llama por teléfono a Pedro', 'Pedro'], ['necesito llamar por teléfono a mi jefe', 'jefe'],
  ['márcale a Luis', 'Luis'], ['comunícame con Rosa', 'Rosa'], ['call John', 'John'], ['can you call John please', 'John'],
  ['make a phone call to Sarah', 'Sarah'], ['give Sarah a call', 'Sarah'], ['I want to call my brother', 'brother'], ['ring Tom', 'Tom'],
  ['appelle Paul', 'Paul'], ['passe un appel à Paul', 'Paul'], ['je veux appeler Marie', 'Marie'], ['liga para o João', 'João'],
  ['faz uma ligação para a Maria', 'Maria'], ['позвони Ивану', 'Ивану'], ['gọi điện cho Lan', 'Lan'], ['ママに電話して', 'ママ'],
  ['田中さんに電話をかけて', '田中'], ['ruf Anna an', 'Anna'], ['ruf mal bitte Anna an', 'Anna'], ['telefoniere mit Paul', 'Paul'],
  ['chiama Luca', 'Luca'], ['fai una chiamata a Luca', 'Luca'],
];
for (const [said, who] of NAME) test(`name: ${said}`, () => {
  const got = parseCall(said);
  assert.ok(got, said);
  assert.equal(got.number, '');
  assert.equal(got.who, who);
});

test('family names also try how a contact is saved', () => {
  assert.ok(parseCall('llama a mamá').names.includes('mom'));
  assert.ok(parseCall('call my dad').names.includes('papá'));
});

test('the phone, no one yet', () => {
  for (const said of ['quiero hacer una llamada', 'llama a', 'haz una llamada']) assert.deepEqual(parseCall(said)?.names, [], said);
});

test('not a call', () => {
  for (const said of ['cómo se llama esta canción', 'llámame Emma', 'call me Emma', 'call of duty is fun', 'pon música', 'qué hora es', 'abre el chat',
    'appelle-moi Emma', 'ruf mich nicht an', 'how is the weather', 'llama', 'se llama Juan mi perro']) assert.equal(parseCall(said), null, said);
});

test('numberOf', () => {
  assert.equal(numberOf('hola'), '');
  assert.equal(numberOf('12'), '');
  assert.equal(numberOf('más 52 55 1234 5678'), '+525512345678');
});
