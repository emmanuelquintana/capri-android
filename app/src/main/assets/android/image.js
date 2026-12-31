// Pictures from chat (1.17.0): "dibuja un círculo azul", "crea una imagen de un dragón para ibisPaint".
// A simple shape she draws herself (image-core.js, no AI, no connection). Anything elaborate goes to a picture AI with the
// key you gave her (host.js imageGenerate). The picture is saved to the gallery (Pictures/Capri) as PNG, and as a layered
// PSD when ibisPaint or layers are mentioned, and the Chat tab opens it in ibisPaint on tap (ImageFiles.kt).

import { call } from './native.js';
import * as core from './image-core.js';

const T = {
  es: {
    shape: 'Listo, la dibujé yo misma.', ai: 'Listo, te hice la imagen.', saved: 'La guardé en {path}.', kept: 'La dejé en la app (no pude guardarla en la galería).',
    psd: 'También hice un archivo con capas (.psd) en {path}.', ibis: 'Para ibisPaint: toca la imagen y elígelo, o impórtala desde su galería de fotos: está en la carpeta Capri.',
    unsafe: 'No puedo crear esa imagen. Prueba con una idea apta para todo público.', failed: 'No pude crearla ahora. Comprueba tu conexión e inténtalo otra vez.',
    needKey: 'Para dibujos elaborados necesito una IA de imágenes: pon tu clave de Gemini en Ajustes › Su IA (las claves gratis no siempre incluyen imágenes).',
  },
  en: {
    shape: 'Done, I drew it myself.', ai: 'Done, I made the picture for you.', saved: 'Saved in {path}.', kept: 'I kept it in the app (I couldn’t save it to the gallery).',
    psd: 'I also made a layered file (.psd) in {path}.', ibis: 'For ibisPaint: tap the picture and pick it, or import it from its photo gallery: it’s in the Capri folder.',
    unsafe: 'I can’t make that picture. Try a family-friendly idea.', failed: 'I couldn’t make it this time. Check your connection and try again.',
    needKey: 'For elaborate pictures I need an image AI: add your Gemini key in Settings › Her AI (free keys don’t always include images).',
  },
  fr: {
    shape: 'Voilà, je l’ai dessinée moi-même.', ai: 'Voilà, je t’ai fait l’image.', saved: 'Enregistrée dans {path}.', kept: 'Je l’ai gardée dans l’app (impossible de l’enregistrer dans la galerie).',
    psd: 'J’ai aussi fait un fichier à calques (.psd) dans {path}.', ibis: 'Pour ibisPaint : touche l’image et choisis-le, ou importe-la depuis sa galerie photo : elle est dans le dossier Capri.',
    unsafe: 'Je ne peux pas créer cette image. Essaie une idée tout public.', failed: 'Je n’ai pas pu la créer. Vérifie ta connexion et réessaie.',
    needKey: 'Pour des images élaborées, il me faut une IA d’images : ajoute ta clé Gemini dans Réglages › Son IA (les clés gratuites n’incluent pas toujours les images).',
  },
  pt: {
    shape: 'Pronto, eu mesma desenhei.', ai: 'Pronto, fiz a imagem pra você.', saved: 'Salvei em {path}.', kept: 'Deixei no app (não consegui salvar na galeria).',
    psd: 'Também fiz um arquivo com camadas (.psd) em {path}.', ibis: 'Para o ibisPaint: toque na imagem e escolha-o, ou importe pela galeria de fotos dele: está na pasta Capri.',
    unsafe: 'Não posso criar essa imagem. Tente uma ideia para todos.', failed: 'Não consegui criar agora. Confira a conexão e tente de novo.',
    needKey: 'Para imagens elaboradas preciso de uma IA de imagens: coloque sua chave do Gemini em Ajustes › A IA dela (chaves grátis nem sempre incluem imagens).',
  },
  ru: {
    shape: 'Готово, я нарисовала её сама.', ai: 'Готово, я сделала картинку.', saved: 'Сохранила в {path}.', kept: 'Оставила в приложении (не смогла сохранить в галерею).',
    psd: 'Ещё сделала файл со слоями (.psd) в {path}.', ibis: 'Для ibisPaint: нажми на картинку и выбери его или импортируй из его фотогалереи: она в папке Capri.',
    unsafe: 'Я не могу создать такую картинку. Попробуй безопасную идею.', failed: 'Не получилось создать. Проверь соединение и попробуй ещё раз.',
    needKey: 'Для сложных картинок нужен ИИ для изображений: добавь ключ Gemini в Настройках › Её ИИ (бесплатные ключи не всегда умеют картинки).',
  },
  vi: {
    shape: 'Xong rồi, mình tự vẽ đó.', ai: 'Xong rồi, mình đã tạo ảnh cho bạn.', saved: 'Đã lưu ở {path}.', kept: 'Mình giữ trong app (không lưu được vào thư viện ảnh).',
    psd: 'Mình cũng làm tệp nhiều lớp (.psd) ở {path}.', ibis: 'Với ibisPaint: chạm vào ảnh rồi chọn nó, hoặc nhập từ thư viện ảnh của nó: nằm trong thư mục Capri.',
    unsafe: 'Mình không thể tạo ảnh đó. Hãy thử ý tưởng phù hợp mọi người.', failed: 'Mình chưa tạo được. Kiểm tra mạng rồi thử lại nhé.',
    needKey: 'Ảnh phức tạp cần AI tạo ảnh: thêm khóa Gemini trong Cài đặt › AI của cô ấy (khóa miễn phí không phải lúc nào cũng có ảnh).',
  },
  ja: {
    shape: 'できたよ、自分で描いたの。', ai: 'できたよ。画像を作ったの。', saved: '{path} に保存したよ。', kept: 'アプリの中に置いたよ（ギャラリーには保存できなかった）。',
    psd: 'レイヤー付きファイル（.psd）も {path} に作ったよ。', ibis: 'ibisPaintなら、画像をタップして選ぶか、写真ギャラリーからインポートしてね。Capriフォルダにあるよ。',
    unsafe: 'その画像は作れないよ。みんな向けの案を試してね。', failed: '今は作れなかった。接続を確認してもう一度試してね。',
    needKey: '凝った画像には画像AIが必要。設定 › 彼女のAI にGeminiキーを入れてね（無料キーは画像に対応しないこともあるよ）。',
  },
  de: {
    shape: 'Fertig, ich habe es selbst gezeichnet.', ai: 'Fertig — ich habe das Bild erstellt.', saved: 'Gespeichert in {path}.', kept: 'Ich habe es in der App behalten (Galerie ging nicht).',
    psd: 'Ich habe auch eine Datei mit Ebenen (.psd) in {path} gemacht.', ibis: 'Für ibisPaint: tippe aufs Bild und wähle es aus, oder importiere es aus seiner Fotogalerie: es liegt im Ordner Capri.',
    unsafe: 'Dieses Bild kann ich nicht erstellen. Versuch eine jugendfreie Idee.', failed: 'Ich konnte es gerade nicht erstellen. Prüfe die Verbindung und versuch es erneut.',
    needKey: 'Für aufwendige Bilder brauche ich eine Bild-KI: trag deinen Gemini-Schlüssel in Einstellungen › Ihre KI ein (Gratis-Schlüssel können nicht immer Bilder).',
  },
  it: {
    shape: 'Fatto, l’ho disegnata io.', ai: 'Fatto: ho preparato l’immagine.', saved: 'Salvata in {path}.', kept: 'L’ho tenuta nell’app (non sono riuscita a salvarla in galleria).',
    psd: 'Ho fatto anche un file a livelli (.psd) in {path}.', ibis: 'Per ibisPaint: tocca l’immagine e sceglilo, oppure importala dalla sua galleria foto: è nella cartella Capri.',
    unsafe: 'Non posso creare quell’immagine. Prova un’idea adatta a tutti.', failed: 'Non sono riuscita a crearla. Controlla la connessione e riprova.',
    needKey: 'Per immagini elaborate mi serve un’IA di immagini: metti la tua chiave Gemini in Impostazioni › La sua IA (le chiavi gratuite non sempre includono le immagini).',
  },
};

const fill = (line, vars) => String(line || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const WHITE_CAP = 4_000_000; // pixels: a bigger picture is not turned into a PSD (the phone's memory)

export function imageMaker({ lang, preview = false }) {
  const t = () => T[lang()] || T.en;

  /** The request, or null when the message is not asking for a picture. */
  const ask = (text) => core.parse(text);

  // a picture from an AI (PNG / JPG / WebP bytes) as pixels, for the PSD; null if this WebView cannot
  async function pixelsOf(bytes, kind) {
    try {
      const bmp = await createImageBitmap(new Blob([bytes], { type: kind === 'jpg' ? 'image/jpeg' : `image/${kind}` }));
      if (bmp.width * bmp.height > WHITE_CAP) return null;
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      const data = ctx.getImageData(0, 0, bmp.width, bmp.height);
      return { width: bmp.width, height: bmp.height, rgba: new Uint8Array(data.data.buffer) };
    } catch {
      return null;
    }
  }

  async function keep(name, bytes) {
    const saved = await call('image:save', { name, b64: core.toBase64(bytes) }).catch(() => null);
    return { ok: Boolean(saved?.ok), name: saved?.file || name, path: saved?.saved ? saved.path : '' };
  }

  /** Do it: { line, spoken, face, image }. */
  async function run(want) {
    const w = t();
    const files = [];
    let png = null;
    let psdLayers = null;
    let size = null;
    let kind = 'png';
    if (want.simple) {
      const d = core.draw(want.shape, want.color, { transparent: want.transparent });
      size = [d.width, d.height];
      png = await core.encodePng(d.width, d.height, d.rgba);
      if (want.psd) {
        psdLayers = [];
        if (d.background) {
          const bg = new Uint8Array(d.width * d.height * 4);
          for (let i = 0; i < bg.length; i += 4) { bg[i] = d.background[0]; bg[i + 1] = d.background[1]; bg[i + 2] = d.background[2]; bg[i + 3] = 255; }
          psdLayers.push({ name: 'Fondo', rgba: bg });
        }
        psdLayers.push({ name: 'Capri', rgba: d.layer });
      }
    } else {
      const made = await window.host.imageGenerate(want.prompt).catch(() => ({ ok: false, code: 'offline' }));
      if (!made?.ok) {
        if (made?.code === 'unsafe') return { line: w.unsafe, face: 'aside' };
        return { line: made?.needKey ? `${w.failed} ${w.needKey}` : w.failed, face: 'aside' };
      }
      png = core.fromBase64(made.b64);
      kind = made.kind || core.sniff(png) || 'png';
      if (want.psd) {
        const px = await pixelsOf(png, kind);
        if (px) { size = [px.width, px.height]; psdLayers = [{ name: 'Capri', rgba: px.rgba }]; }
      }
    }
    const main = await keep(core.fileName(want, kind), png);
    if (!main.ok) return { line: w.failed, face: 'aside' };
    files.push(main);
    let psd = null;
    if (psdLayers && size) {
      const bytes = core.encodePsd(size[0], size[1], psdLayers);
      psd = await keep(main.name.replace(/\.\w+$/, '.psd'), bytes);
    }
    const parts = [want.simple ? w.shape : w.ai, main.path ? fill(w.saved, { path: main.path }) : w.kept];
    if (psd?.ok && psd.path) parts.push(fill(w.psd, { path: psd.path }));
    if (want.ibis) parts.push(w.ibis);
    const mime = kind === 'jpg' ? 'image/jpeg' : `image/${kind}`;
    return {
      line: parts.join(' '), spoken: want.simple ? w.shape : w.ai, face: 'laugh', image: `file:${main.name}`, path: main.path,
      // the PC page shows the picture itself (a data: URL); the phone's Chat tab reads the file from her cache
      ...(preview ? { preview: `data:${mime};base64,${core.toBase64(png)}` } : {}),
    };
  }

  return { ask, run };
}
