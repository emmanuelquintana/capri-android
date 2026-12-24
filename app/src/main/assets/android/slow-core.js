// «¿Por qué va lenta mi compu / mi celular?» (1.17.0): what is using the machine, said plainly, and what to do about it. She never closes
// anything by herself: the tip is «dime "cierra X"» and the usual question comes first. Pure: no window, no bridge, so it runs in Node too
// (tools/tests/slow-core.test.mjs). slow.js asks the device (pc:do info) and says the line.
//   SLOW_ASK:            the question, in her 9 languages.
//   slowLine(lang, d):   d = { cpu: [{name, percent}], mem: [{name, bytes}], ram: {used, total}, disk: {free, total}, battery: {percent, charging} }

export const SLOW_ASK = /(?:por qu[eé]|porque) (?:va|est[aá]|anda) (?:tan )?(?:lent[oa]|pesad[oa]|trabad[oa]) (?:mi |el |la )?(?:compu\w*|pc|ordenador|laptop|port[aá]til|celular|tel[eé]fono|m[oó]vil)|(?:mi |la |el )?(?:compu\w*|pc|ordenador|laptop|port[aá]til|celular|tel[eé]fono|m[oó]vil) (?:va|est[aá]|anda) (?:muy |tan )?(?:lent[oa]|pesad[oa]|trabad[oa])|qu[eé] (?:gasta|consume|usa) (?:m[aá]s )?(?:memoria|ram|cpu|recursos)|why is my (?:pc|computer|laptop|phone|mac) (?:so )?(?:slow|laggy|lagging)|my (?:pc|computer|laptop|phone) is (?:so )?(?:slow|laggy)|what(?:'s| is) (?:using|eating) (?:my )?(?:memory|ram|cpu)|pourquoi mon (?:pc|ordinateur|t[ée]l[ée]phone|portable) (?:est|va) (?:si )?lent|mon (?:pc|ordinateur|t[ée]l[ée]phone) est lent|por que (?:meu|o) (?:pc|computador|celular|notebook) (?:est[aá]|fica) (?:t[aã]o )?lent[oa]|meu (?:pc|computador|celular) est[aá] lent[oa]|warum ist mein (?:pc|computer|laptop|handy) (?:so )?langsam|mein (?:pc|computer|laptop|handy) ist langsam|perch[eé] il mio (?:pc|computer|telefono|portatile) (?:[eè]|va) (?:cos[iì] )?lent[oa]|il mio (?:pc|computer|telefono) [eè] lent[oa]|почему (?:мой )?(?:компьютер|пк|ноутбук|телефон) тормозит|(?:компьютер|пк|ноутбук|телефон) тормозит|tại sao (?:máy tính|điện thoại|laptop) (?:của tôi )?(?:chậm|lag)|(?:máy tính|điện thoại) (?:của tôi )?(?:chậm|lag)|(?:パソコン|PC|スマホ|携帯)が(?:遅い|重い)/iu;

const T = {
  es: { cpu: 'Lo que más procesador usa ahora es {n} ({p} %).', mem: 'En memoria, {n} se lleva {g} GB.', ram: 'Tienes {f} GB libres de {t} GB de memoria.', lowRam: 'Está bastante justa.', disk: 'Al disco le quedan {f} GB de {t} GB.', lowDisk: 'Libera espacio: eso también la frena.', bat: 'La batería está en {p} %.', tip: 'Si quieres, dime «cierra {n}» y te pregunto antes de cerrarlo.', none: 'No pude leer cómo va tu equipo ahora.', ok: 'Se ve tranquilo.' },
  en: { cpu: 'The most processor use right now is {n} ({p}%).', mem: 'In memory, {n} takes {g} GB.', ram: 'You have {f} GB free of {t} GB memory.', lowRam: "That's quite tight.", disk: 'The disk has {f} GB left of {t} GB.', lowDisk: 'Free some space: that slows it down too.', bat: 'The battery is at {p}%.', tip: 'If you like, say "close {n}" and I will ask before closing it.', none: "I couldn't read how your device is doing.", ok: 'It looks calm.' },
  fr: { cpu: 'Ce qui utilise le plus le processeur, c’est {n} ({p} %).', mem: 'En mémoire, {n} prend {g} Go.', ram: 'Il te reste {f} Go libres sur {t} Go de mémoire.', lowRam: 'C’est assez juste.', disk: 'Le disque a encore {f} Go sur {t} Go.', lowDisk: 'Libère de la place : ça le ralentit aussi.', bat: 'La batterie est à {p} %.', tip: 'Si tu veux, dis « ferme {n} » et je te demande avant de le fermer.', none: 'Je n’ai pas pu lire l’état de ton appareil.', ok: 'Tout a l’air calme.' },
  pt: { cpu: 'Quem mais usa o processador agora é {n} ({p}%).', mem: 'Na memória, {n} usa {g} GB.', ram: 'Você tem {f} GB livres de {t} GB de memória.', lowRam: 'Está bem apertada.', disk: 'O disco tem {f} GB livres de {t} GB.', lowDisk: 'Libere espaço: isso também deixa lento.', bat: 'A bateria está em {p}%.', tip: 'Se quiser, diga «fecha {n}» e eu pergunto antes de fechar.', none: 'Não consegui ler como seu aparelho está.', ok: 'Parece tranquilo.' },
  ru: { cpu: 'Больше всего процессор сейчас занимает {n} ({p} %).', mem: 'По памяти {n} занимает {g} ГБ.', ram: 'Свободно {f} ГБ из {t} ГБ памяти.', lowRam: 'Это совсем немного.', disk: 'На диске осталось {f} ГБ из {t} ГБ.', lowDisk: 'Освободи место: это тоже тормозит.', bat: 'Заряд батареи {p} %.', tip: 'Если хочешь, скажи «закрой {n}», и я спрошу перед закрытием.', none: 'Не получилось узнать состояние устройства.', ok: 'Всё спокойно.' },
  vi: { cpu: 'Hiện {n} đang dùng nhiều CPU nhất ({p} %).', mem: 'Về bộ nhớ, {n} chiếm {g} GB.', ram: 'Còn trống {f} GB trên {t} GB bộ nhớ.', lowRam: 'Khá sát rồi.', disk: 'Ổ đĩa còn {f} GB trên {t} GB.', lowDisk: 'Hãy dọn bớt chỗ: nó cũng làm máy chậm.', bat: 'Pin còn {p} %.', tip: 'Nếu muốn, nói «đóng {n}» và mình sẽ hỏi trước khi đóng.', none: 'Mình không đọc được tình trạng thiết bị.', ok: 'Trông ổn định.' },
  ja: { cpu: '今いちばんCPUを使っているのは{n}（{p}%）だよ。', mem: 'メモリでは{n}が{g}GB使ってるよ。', ram: 'メモリは{t}GB中{f}GBが空いてるよ。', lowRam: 'かなりきついね。', disk: 'ディスクは{t}GB中{f}GB残ってるよ。', lowDisk: '空き容量を作ってね。それも遅くなる原因だよ。', bat: 'バッテリーは{p}%だよ。', tip: '「{n}を閉じて」と言ってくれたら、閉じる前に聞くよ。', none: '今の状態は読み取れなかったよ。', ok: '落ち着いてるみたい。' },
  de: { cpu: 'Am meisten Prozessor braucht gerade {n} ({p} %).', mem: 'Beim Speicher belegt {n} {g} GB.', ram: 'Du hast {f} GB frei von {t} GB Speicher.', lowRam: 'Das ist ziemlich knapp.', disk: 'Auf der Platte sind noch {f} GB von {t} GB frei.', lowDisk: 'Schaff Platz: auch das bremst.', bat: 'Der Akku steht bei {p} %.', tip: 'Wenn du willst, sag „schließe {n}“, dann frage ich vorher nach.', none: 'Ich konnte nicht lesen, wie es deinem Gerät geht.', ok: 'Sieht ruhig aus.' },
  it: { cpu: 'Chi usa più processore ora è {n} ({p}%).', mem: 'In memoria, {n} occupa {g} GB.', ram: 'Hai {f} GB liberi su {t} GB di memoria.', lowRam: 'È piuttosto al limite.', disk: 'Il disco ha ancora {f} GB su {t} GB.', lowDisk: 'Libera spazio: rallenta anche quello.', bat: 'La batteria è al {p}%.', tip: 'Se vuoi, dì «chiudi {n}» e ti chiedo prima di chiuderlo.', none: 'Non sono riuscita a leggere lo stato del dispositivo.', ok: 'Sembra tranquillo.' },
};
const GB = 1024 ** 3;
const gb = (n) => (n / GB >= 10 ? String(Math.round(n / GB)) : (Math.round((n / GB) * 10) / 10).toString());
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
// the machine's own helpers are not worth naming
const SKIP = /^(?:system|system idle process|idle|registry|memory compression|kernel_task|launchd|capri|capri-desktop|msedgewebview2)/iu;
const clean = (n) => String(n || '').replace(/\.(?:exe|app)$/i, '').trim();

export function slowLine(lang, d) {
  const t = T[lang] || T.en;
  const out = [];
  const cpu = (d?.cpu || []).filter((p) => p?.name && !SKIP.test(p.name)).sort((a, b) => b.percent - a.percent)[0];
  const mem = (d?.mem || []).filter((p) => p?.name && !SKIP.test(p.name)).sort((a, b) => b.bytes - a.bytes)[0];
  if (cpu && cpu.percent >= 10) out.push(fill(t.cpu, { n: clean(cpu.name), p: Math.round(cpu.percent) }));
  if (mem && mem.bytes >= 0.5 * GB) out.push(fill(t.mem, { n: clean(mem.name), g: gb(mem.bytes) }));
  if (d?.ram?.total) {
    const free = d.ram.total - d.ram.used;
    out.push(fill(t.ram, { f: gb(free), t: gb(d.ram.total) }) + (free / d.ram.total < 0.15 ? ` ${t.lowRam}` : ''));
  }
  if (d?.disk?.total) out.push(fill(t.disk, { f: gb(d.disk.free), t: gb(d.disk.total) }) + (d.disk.free / d.disk.total < 0.1 ? ` ${t.lowDisk}` : ''));
  if (d?.battery && typeof d.battery.percent === 'number' && d.battery.percent <= 20 && !d.battery.charging) out.push(fill(t.bat, { p: d.battery.percent }));
  if (!out.length) return t.none;
  const heavy = (cpu && cpu.percent >= 30) ? cpu : (mem && mem.bytes >= 2 * GB ? mem : null);
  if (heavy) out.push(fill(t.tip, { n: clean(heavy.name) }));
  else if (out.length <= 2) out.push(t.ok);
  return out.join(' ');
}
