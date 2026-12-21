import {test} from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia = () => ({matches:false, addEventListener(){}});
const events = [], actions = [], history = [];
const tick = () => new Promise(resolve => setImmediate(resolve));
const emitted = kind => events.filter(e => e.method === kind);
const speak = (text, options={}) => window.__capri.emit('capri:heard',
  JSON.stringify({text, live:true, conv:'one', ...options}));
let resolveAI;
globalThis.window = {
  capriConv:'one',
  CapriNative: {invoke(id, method, raw) {
    events.push({method, args: JSON.parse(raw)});
    if (id) queueMicrotask(() => window.__capri.reply(id, true, 'true'));
  }},
  dev: {
    brain:{lang:'es'}, panel:{say(){}}, capri:{wake(){}},
    chat:{ history, persona:()=>'', languageNote:()=>'', listApps(){},
      asked:t => /sube el volumen/i.test(t) ? {kind:'volume'} : null,
      async doNow(order){ actions.push(order); return {line:'Listo'}; },
      remember(m){ history.push(m); }
    },
  },
  host:{chatStatus:async()=>({ok:true}), chatSend:()=>new Promise(resolve=>{resolveAI=resolve;})}
};
const {listen} = await import('../../app/src/main/assets/android/listen.js');
listen({visible:()=>true, toggleVisible(){}});
test('micrófono del chat, nombre y continuación pasan por la misma orden', async()=>{
  for (const [text,live] of [['Oye Capri, sube el volumen',false],['sube el volumen',true],['sube el volumen',false]]) {
    const before = actions.length;
    speak(text,{live,alts:[text,text]});
    await tick();
    assert.equal(actions.length,before+1);
  }
  assert.equal(emitted('appchat:spoken').length,1);
  assert.equal(emitted('voice:say').length,3);
});
test('ignora frases vacías y de otra conversación', async()=>{
  const n=events.length;
  speak('  ');
  speak('sube el volumen',{conv:'old'});
  await tick();
  assert.equal(events.length,n);
});
test('una respuesta lenta no bloquea una orden ni sobrescribe el turno nuevo',async()=>{
  const before=actions.length;
  speak('explícame cómo se forman los cristales');
  await tick();
  assert.equal(typeof resolveAI,'function');
  speak('sube el volumen');
  await tick();
  assert.equal(actions.length,before+1);
  const n=events.length;
  resolveAI({ok:true,text:'respuesta obsoleta'});
  await tick();
  assert.equal(events.length,n);
  assert.deepEqual(history,[]);
});
test('terminar la sesión invalida la respuesta pendiente',async()=>{
  resolveAI=null;
  speak('explícame cómo se forman los cristales');
  await tick();
  window.__capri.emit('live:call','{"on":false}');
  const n=events.length;
  resolveAI({ok:true,text:'respuesta obsoleta'});
  await tick();
  assert.equal(events.length,n);
  assert.deepEqual(history,[]);
});
test('una pregunta respondida llega al historial, al chat y a la voz una sola vez',async()=>{
  resolveAI=null;
  const count=emitted('appchat:spoken').length, said=emitted('voice:say').length;
  speak('explícame cómo se forman los cristales');
  await tick();
  resolveAI({ok:true,text:'Por cristalización.'});
  await tick();
  assert.equal(history.length,2);
  assert.equal(emitted('appchat:spoken').length,count+1);
  assert.equal(emitted('voice:say').length,said+1);
});
