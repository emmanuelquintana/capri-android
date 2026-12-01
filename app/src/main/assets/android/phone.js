// "Capri, llama a mamá" (1.13.0): the phone app opens with the number written (you press call: she never calls by
// herself). A number said is dialed as is; a name is looked up in your contacts if you turned them on in Ajustes
// (Contacts.kt, read only, never sent to her AI). phone-core.js understands the sentence (and runs in Node, tested).

import { parseCall } from './phone-core.js';
import { call, send } from './native.js';

const T = {
  es: { dial: 'Te abro el teléfono con {name}. Toca llamar.', number: 'Te abro el teléfono con el {name}. Toca llamar.', blank: 'Te abro el teléfono.', off: 'Para llamar por nombre activa «Tus contactos» en Ajustes › Tú. Mientras, te abro el teléfono.', none: 'No encontré a {name} en tus contactos. Te abro el teléfono.', many: 'Tengo varios: {names}. Dime cuál.' },
  en: { dial: 'Opening the phone with {name}. Tap call.', number: 'Opening the phone with {name}. Tap call.', blank: 'Opening your phone app.', off: 'To call by name, turn on “Your contacts” in Settings › You. For now I’ll open the phone.', none: 'I couldn’t find {name} in your contacts. Opening the phone.', many: 'I found several: {names}. Tell me which one.' },
  fr: { dial: 'J’ouvre le téléphone avec {name}. Touche appeler.', number: 'J’ouvre le téléphone avec {name}. Touche appeler.', blank: 'J’ouvre le téléphone.', off: 'Pour appeler par nom, active « Tes contacts » dans Réglages › Toi. En attendant, j’ouvre le téléphone.', none: 'Je n’ai pas trouvé {name} dans tes contacts. J’ouvre le téléphone.', many: 'J’en ai plusieurs : {names}. Dis-moi lequel.' },
  pt: { dial: 'Abrindo o telefone com {name}. Toque em ligar.', number: 'Abrindo o telefone com {name}. Toque em ligar.', blank: 'Abrindo o telefone.', off: 'Para ligar pelo nome, ative «Seus contatos» em Ajustes › Você. Por enquanto abro o telefone.', none: 'Não achei {name} nos seus contatos. Abrindo o telefone.', many: 'Achei vários: {names}. Diz qual.' },
  ru: { dial: 'Открываю звонилку с номером {name}. Нажми «позвонить».', number: 'Открываю звонилку с номером {name}. Нажми «позвонить».', blank: 'Открываю звонилку.', off: 'Чтобы звонить по имени, включи «Твои контакты» в Настройках › Ты. Пока открою звонилку.', none: 'Не нашла {name} в твоих контактах. Открываю звонилку.', many: 'Нашла несколько: {names}. Скажи, кого именно.' },
  vi: { dial: 'Mình mở điện thoại với {name}. Bấm gọi nhé.', number: 'Mình mở điện thoại với {name}. Bấm gọi nhé.', blank: 'Mình mở ứng dụng điện thoại.', off: 'Để gọi theo tên, bật “Danh bạ của bạn” trong Cài đặt › Bạn. Giờ mình mở điện thoại trước.', none: 'Mình không thấy {name} trong danh bạ. Mở điện thoại nhé.', many: 'Mình thấy nhiều người: {names}. Nói rõ là ai nhé.' },
  ja: { dial: '{name}で電話アプリを開くね。発信をタップしてね。', number: '{name}で電話アプリを開くね。発信をタップしてね。', blank: '電話アプリを開くね。', off: '名前で電話するには、設定 › あなた の「連絡先」をオンにしてね。今は電話アプリを開くね。', none: '連絡先に{name}が見つからなかったよ。電話アプリを開くね。', many: '何人か見つかったよ：{names}。どの人か教えて。' },
  de: { dial: 'Ich öffne das Telefon mit {name}. Tipp auf Anrufen.', number: 'Ich öffne das Telefon mit {name}. Tipp auf Anrufen.', blank: 'Ich öffne deine Telefon-App.', off: 'Um nach Namen anzurufen, schalte „Deine Kontakte“ unter Einstellungen › Du ein. Bis dahin öffne ich das Telefon.', none: 'Ich habe {name} nicht in deinen Kontakten gefunden. Ich öffne das Telefon.', many: 'Ich habe mehrere gefunden: {names}. Sag mir, welchen.' },
  it: { dial: 'Apro il telefono con {name}. Tocca chiama.', number: 'Apro il telefono con {name}. Tocca chiama.', blank: 'Apro l’app Telefono.', off: 'Per chiamare per nome attiva «I tuoi contatti» in Impostazioni › Tu. Intanto apro il telefono.', none: 'Non ho trovato {name} nei tuoi contatti. Apro il telefono.', many: 'Ne ho trovati diversi: {names}. Dimmi quale.' },
};

export function phone(dev) {
  const lang = () => (T[dev?.brain?.lang] ? dev.brain.lang : 'en');
  const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const dial = (number) => send('open:url', { url: number ? `tel:${number}` : 'tel:' });
  return {
    /** { kind: 'call', who, number, names } when you asked her to call someone */
    asked(text) {
      const parsed = parseCall(text);
      return parsed ? { kind: 'call', ...parsed } : null;
    },
    /** Does it: { line, face } */
    async run(asked) {
      const t = T[lang()];
      if (asked.number) { dial(asked.number); return { line: fill(t.number, { name: asked.number }), face: 'smug' }; }
      if (!asked.names?.length) { dial(''); return { line: t.blank, face: 'smug' }; }
      const found = await call('contacts:find', { names: asked.names }).catch(() => null);
      if (found?.state === 'ok' && found.number) { dial(found.number); return { line: fill(t.dial, { name: found.name || asked.who }), face: 'smug' }; }
      if (found?.state === 'many') return { line: fill(t.many, { names: (found.names || []).join(', ') }), face: 'look' };
      dial('');
      return { line: fill(found?.state === 'none' ? t.none : t.off, { name: asked.who }), face: 'aside' };
    },
  };
}
