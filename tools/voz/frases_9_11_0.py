#!/usr/bin/env python3
"""
Frases de Capri 9.11.0: parte de las frases 9.10.0 ya publicadas (se copian tal cual, mismos bytes) y suma:
  a) 500 nombres comunes por idioma (nombres_9_11_0.py), cada uno grabado SOLO como «Nombre.», para que la app los una
     a una frase de saludo sin generarlos. Los nombres de es-MX van solo en es-MX; los de en-US solo en en-US.
  b) 14 saludos con nombre (hi.*, terminan en coma: «Hola,» + nombre) y 30 variantes de las que más se repiten
     (pet, drag, spontaneous, company).
  c) hasta 40 frases FIJAS de funciones nuevas de la app (cmd.* de «revísate» y callmode.* del modo llamada), copiadas
     palabra por palabra de la app para que Ears/CapriVoice reproduzca el clip cuando el texto coincide.
Voz de Fish Audio, con Whisper. Reusa tts, to_opus, heard y wav16 del generador 9.0.1.

Comprobación con Whisper: las frases normales, la prueba de siempre (hasta 6 intentos). Los NOMBRES, laxa: similitud
normalizada >= 0,6, hasta 3 intentos; si no llega, se acepta el mejor y se anota en informe.txt.

Con --check solo valida la tabla, sin red ni Whisper, e imprime el peso estimado.
"""
import hashlib, json, os, re, sys, unicodedata, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_0_1 as base
import nombres_9_11_0 as nom
import frases_9_10_0 as p910
import frases_113_datos as d113
import frases_114_datos as d114
import frases_9_5_0 as p95
import frases_9_6_0 as p96
import frases_9_7_0 as p97
import frases_9_8_0 as p98
import frases_9_9_0 as p99

VERSION = "9.11.0"
LANGS = ("es-MX", "en-US")
IDX = {"es-MX": 3, "en-US": 4}  # posición del texto en la fila (event, emotion, cat, es, en)
LAX_MIN = 0.6
KB_FRASE, KB_NOMBRE = 18, 6  # estimación de peso: una frase de ~3 s, un nombre corto

GENERAL = [
    # a) saludos con nombre: la app dice «Hola,» y después el nombre grabado
    ('hi.n1711-01', 'happy', 'hi', 'Hola,', 'Hi,'),
    ('hi.n1711-02', 'playful', 'hi', 'Buenas,', 'Hey there,'),
    ('hi.n1711-03', 'playful', 'hi', 'Qué onda,', "What's up,"),
    ('hi.n1711-04', 'playful', 'hi', 'Oye,', 'Hey, listen,'),
    ('hi.n1711-05', 'playful', 'hi', 'Ey,', 'Hey,'),
    ('hi.n1711-06', 'happy', 'hi', 'Buenos días,', 'Good morning,'),
    ('hi.n1711-07', 'soft', 'hi', 'Buenas tardes,', 'Good afternoon,'),
    ('hi.n1711-08', 'soft', 'hi', 'Buenas noches,', 'Good evening,'),
    ('hi.n1711-09', 'happy', 'hi', 'Ya llegaste,', 'You made it,'),
    ('hi.n1711-10', 'happy', 'hi', 'Bienvenido de vuelta,', 'Welcome back,'),
    ('hi.n1711-11', 'playful', 'hi', 'Mira quién llegó,', 'Look who turned up,'),
    ('hi.n1711-12', 'happy', 'hi', 'Feliz cumpleaños,', 'Happy birthday,'),
    ('hi.n1711-13', 'soft', 'hi', 'Cuídate mucho,', 'Take care,'),
    ('hi.n1711-14', 'soft', 'hi', 'Descansa,', 'Rest well,'),
    # b) las que más se repiten
    ('pet.n1711-01', 'playful', 'gesture', 'Ay, ya, que me haces reír.', 'Oh, come on, you make me laugh.'),
    ('pet.n1711-02', 'happy', 'gesture', 'Qué rico, sigue así.', 'That feels great, keep it up.'),
    ('pet.n1711-03', 'soft', 'gesture', 'Gracias por ser tan lindo conmigo.', 'Thanks for being so sweet to me.'),
    ('pet.n1711-04', 'surprised', 'gesture', '¡Uy! Qué manera de saludarme.', 'Whoa! What a way to say hi.'),
    ('pet.n1711-05', 'playful', 'gesture', 'Eso es trampa, me estás consintiendo.', "That's cheating, you're spoiling me."),
    ('pet.n1711-06', 'happy', 'gesture', 'Me encanta cuando me tratas así.', 'I love it when you treat me like that.'),
    ('pet.n1711-07', 'soft', 'gesture', 'Mmm, qué a gusto estoy.', "Mmm, I'm so comfy right now."),
    ('pet.n1711-08', 'playful', 'gesture', 'Ya, ya, que me vas a despeinar otra vez.', "Okay, okay, you'll mess my hair up again."),
    ('pet.n1711-09', 'happy', 'gesture', 'Me sacaste una sonrisa, choom.', 'You got a smile out of me, choom.'),
    ('pet.n1711-10', 'soft', 'gesture', 'Sigue, me haces sentir bien.', 'Keep going, you make me feel good.'),
    ('drag.n1711-01', 'surprised', 'gesture', '¡Epa! Me voy a marear.', "Whoa! I'm going to get dizzy."),
    ('drag.n1711-02', 'playful', 'gesture', 'Vamos a dar un paseo, ¿no?', 'Taking me for a little ride, huh?'),
    ('drag.n1711-03', 'neutral', 'gesture', 'Ya, ponme donde estaba.', 'Okay, put me back where I was.'),
    ('drag.n1711-04', 'scared', 'gesture', 'No tan rápido, que me caigo.', "Not so fast, I'll fall."),
    ('drag.n1711-05', 'playful', 'gesture', 'Jaja, me llevas a otro lado.', 'Haha, moving me somewhere else.'),
    ('drag.n1711-06', 'soft', 'gesture', 'Con cuidado, por favor.', 'Carefully, please.'),
    ('spontaneous.n1711-01', 'playful', 'conversation', 'Me pregunto qué hay detrás de esa ventana.', "I wonder what's behind that window."),
    ('spontaneous.n1711-02', 'neutral', 'conversation', 'Revisé el reloj. Todavía es temprano para mí.', "I checked the clock. It's still early for me."),
    ('spontaneous.n1711-03', 'happy', 'conversation', 'Hoy se ve un día bueno para empezar algo.', 'Today looks like a good day to start something.'),
    ('spontaneous.n1711-04', 'playful', 'conversation', 'Tengo una idea, pero la guardo para después.', "I have an idea, but I'll save it for later."),
    ('spontaneous.n1711-05', 'soft', 'conversation', 'Si algo te pesa, dímelo sin prisa.', "If something's weighing on you, tell me, no rush."),
    ('spontaneous.n1711-06', 'surprised', 'conversation', '¿Escuchaste eso? Creo que fue el refri.', "Did you hear that? I think it was the fridge."),
    ('spontaneous.n1711-07', 'neutral', 'conversation', 'Siempre me pregunto qué sueñan las computadoras.', 'I always wonder what computers dream about.'),
    ('spontaneous.n1711-08', 'playful', 'conversation', 'Me aburro un poquito. ¿Jugamos algo?', "I'm a little bored. Want to play something?"),
    ('company.n1711-01', 'soft', 'conversation', 'Estoy aquí, así que no estás solo.', "I'm here, so you're not alone."),
    ('company.n1711-02', 'happy', 'conversation', 'Me gusta hacerte compañía.', 'I like keeping you company.'),
    ('company.n1711-03', 'neutral', 'conversation', 'Yo también me quedo despierta contigo.', "I'll stay up with you too."),
    ('company.n1711-04', 'soft', 'conversation', 'Cuando quieras hablar, aquí estoy.', 'Whenever you want to talk, I\'m here.'),
    ('company.n1711-05', 'playful', 'conversation', 'Dos somos más que uno, ¿no?', "Two is better than one, right?"),
    ('company.n1711-06', 'happy', 'conversation', 'Me alegra tenerte por aquí.', "I'm glad to have you around here."),
    # c) frases fijas de la app (1.17.0): «revísate» (selfcheck.js / selfcheck-core.js, S.es y S.en)
    ('cmd.n1711-01', 'neutral', 'cmd', 'Me revisé el micrófono, los permisos, el internet y mi IA: todo está en orden.',
     'I checked my microphone, permissions, internet and AI: everything is fine.'),
    ('cmd.n1711-02', 'neutral', 'cmd', 'Me revisé y encontré esto:', 'I checked myself and found this:'),
    ('cmd.n1711-03', 'neutral', 'cmd', 'Dime «revísate» otra vez cuando termines.', 'Say "check yourself" again when you finish.'),
    ('cmd.n1711-04', 'happy', 'cmd', 'Listo, ya lo hice.', 'Done, I did it.'),
    ('cmd.n1711-05', 'sad', 'cmd', 'No pude hacerlo yo sola. Revísalo en los Ajustes del teléfono.',
     "I couldn't do it by myself. Check it in your phone's Settings."),
    ('cmd.n1711-06', 'soft', 'cmd', 'Está bien, lo dejo así.', "Okay, I'll leave it as it is."),
    ('cmd.n1711-07', 'neutral', 'cmd', 'Te abrí la pantalla. Cuando termines, dime «Capri, revísate» otra vez.',
     'I opened the screen. When you finish, say "Capri, check yourself" again.'),
    ('cmd.n1711-08', 'neutral', 'cmd', 'No tengo internet.', 'I have no internet.'),
    ('cmd.n1711-09', 'neutral', 'cmd', '¿Te abro los ajustes de Wi-Fi?', 'Want me to open the Wi-Fi settings?'),
    ('cmd.n1711-10', 'soft', 'cmd', 'No tengo permiso para usar el micrófono, por eso no te oigo.',
     "I don't have permission to use the microphone, so I can't hear you."),
    ('cmd.n1711-11', 'neutral', 'cmd', '¿Te abro la pantalla de la app para revisar el permiso?',
     'Shall I open the app screen so you can check the permission?'),
    ('cmd.n1711-12', 'soft', 'cmd', 'El micrófono está ocupado con una llamada o con el coche, y por eso no te oigo.',
     'The microphone is busy with a call or the car, so I can’t hear you.'),
    ('cmd.n1711-13', 'sad', 'cmd', 'Mis oídos están apagados o se trabaron.', 'My ears are off or got stuck.'),
    ('cmd.n1711-14', 'neutral', 'cmd', '¿Los vuelvo a encender?', 'Should I turn them back on?'),
    ('cmd.n1711-15', 'neutral', 'cmd', 'El volumen del teléfono está en cero y no te oirías mi voz.',
     "The phone's volume is at zero and you wouldn't hear me."),
    ('cmd.n1711-16', 'neutral', 'cmd', '¿Lo subo un poco?', 'Should I turn it up a bit?'),
    ('cmd.n1711-17', 'soft', 'cmd', 'No puedo aparecer sobre tus apps: me falta ese permiso.',
     "I can't show up over your apps: I'm missing that permission."),
    ('cmd.n1711-18', 'neutral', 'cmd', '¿Te abro la pantalla para dármelo?', 'Shall I open the screen so you can give it to me?'),
    ('cmd.n1711-19', 'sad', 'cmd', 'Mi IA no tiene una clave que funcione.', "My AI doesn't have a key that works."),
    ('cmd.n1711-20', 'neutral', 'cmd', '¿Uso la IA gratis mientras tanto?', 'Should I use the free AI for now?'),
    ('cmd.n1711-21', 'sad', 'cmd', 'La clave de mi IA se quedó sin cuota por ahora.', 'My AI key ran out of quota for now.'),
    ('cmd.n1711-22', 'sad', 'cmd', 'Mi IA no está respondiendo ahora.', "My AI isn't answering right now."),
    ('cmd.n1711-23', 'neutral', 'cmd', 'El ahorro de batería puede dormirme.', 'Battery saver can put me to sleep.'),
    ('cmd.n1711-24', 'neutral', 'cmd', '¿Te abro la pantalla para dejarme sin restricciones?',
     'Shall I open the screen so you can set me to unrestricted?'),
    # c) frases fijas del modo llamada (callmode-core.js, LINES es y en: check, end, bye, busy, hello, fill)
    ('callmode.n1711-01', 'soft', 'callmode', '¿Sigues ahí?', 'Are you still there?'),
    ('callmode.n1711-02', 'neutral', 'callmode', '¿Hola? ¿Me escuchas?', 'Hello? Can you hear me?'),
    ('callmode.n1711-03', 'soft', 'callmode', 'Oye, ¿todo bien por allá?', 'Hey, everything okay over there?'),
    ('callmode.n1711-04', 'soft', 'callmode', 'Parece que estás ocupado, te dejo. Llámame cuando quieras.',
     "Looks like you're busy, I'll let you go. Call me whenever."),
    ('callmode.n1711-05', 'soft', 'callmode', 'Voy a colgar para no estorbar. Aquí estoy cuando quieras.',
     "I'll hang up so I don't bother you. I'm here when you want."),
    ('callmode.n1711-06', 'soft', 'callmode', 'Va, cuídate mucho. ¡Hasta luego!', 'Okay, take care! Talk later.'),
    ('callmode.n1711-07', 'happy', 'callmode', 'Ok, nos hablamos luego. ¡Besos!', 'Alright, bye for now!'),
    ('callmode.n1711-08', 'playful', 'callmode', '¡Chao! Aquí estaré.', "Bye! I'll be here."),
    ('callmode.n1711-09', 'neutral', 'callmode', 'Ahorita no puedo abrir la llamada: el micrófono está ocupado o estoy en modo juego.',
     "I can't start the call right now: the mic is busy or I'm in game mode."),
    ('callmode.n1711-10', 'happy', 'callmode', '¡Ya estoy en la llamada! Cuéntame, ¿qué tal?', "I'm on the call! So, how's it going?"),
    ('callmode.n1711-11', 'happy', 'callmode', '¡Hola! Ya te escucho, dime.', 'Hi! I can hear you, go ahead.'),
    ('callmode.n1711-12', 'playful', 'callmode', 'Aló, aló. ¿Cómo va tu día?', "Hello, hello. How's your day?"),
    ('callmode.n1711-13', 'neutral', 'callmode', 'Mmm, déjame pensar…', 'Hmm, let me think…'),
    ('callmode.n1711-14', 'neutral', 'callmode', 'A ver, a ver…', "Well, let's see…"),
    ('callmode.n1711-15', 'playful', 'callmode', 'Pues mira…', 'So…'),
]
NAVIDAD = []
FAMILIAS = set(p910.FAMILIAS) | {"hi", "name", "callmode"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
MAX_NOMBRE = 20
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def rows_for(lang):
    """Filas (evento, emoción, categoría, texto) de un idioma: las frases fijas y los nombres de ESE idioma."""
    i = IDX[lang]
    out = [(r[0], r[1], r[2], r[i]) for r in GENERAL + NAVIDAD]
    out += [(f"name.{nom.slug(n)}", "neutral", "name", f"{n}.") for n in nom.NOMBRES[lang]]
    return out


def es_nombre(row):
    return row[2] == "name"


def viejas_cids():
    tablas = (d113, d114, p95, p96, p97, p98, p99, p910)
    return {f"{r[0]}.{r[1]}" for t in tablas for r in t.GENERAL + t.NAVIDAD}


def viejos_textos(lang):
    tablas = (d113, d114, p95, p96, p97, p98, p99, p910)
    i = IDX[lang]
    return {nom.plain(r[i]) for t in tablas for r in t.GENERAL + t.NAVIDAD if len(r) == 5}


def check():
    errores, aviso = [], []
    viejas = viejas_cids()
    familias = {}
    for n, row in enumerate(GENERAL, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5")
    for lang in LANGS:
        ids, textos, pl = set(), {}, {}
        rows = rows_for(lang)
        for row in rows:
            event, emotion, cat, text = row
            cid = f"{event}.{emotion}"
            if cid in ids: errores.append(f"{lang}: id repetido {cid}")
            if cid in viejas: errores.append(f"{lang}: id ya usado en 9.1 a 9.10: {cid}")
            ids.add(cid)
            if emotion not in EMOCIONES: errores.append(f"{cid}: emoción desconocida «{emotion}»")
            if not any(event == fam or event.startswith(fam + ".") for fam in FAMILIAS):
                errores.append(f"{cid}: familia de evento desconocida")
            if not text or not text.strip(): errores.append(f"{cid} {lang}: texto vacío")
            if EMOJI.search(text): errores.append(f"{cid} {lang}: tiene emoji")
            if "{" in text or "}" in text: errores.append(f"{cid} {lang}: tiene placeholder")
            if "  " in text: errores.append(f"{cid} {lang}: espacios dobles")
            if es_nombre(row):
                nombre = text[:-1]
                if not text.endswith("."): errores.append(f"{cid}: el nombre debe acabar en punto")
                if len(text) > MAX_NOMBRE: errores.append(f"{cid}: {len(text)} caracteres (máx {MAX_NOMBRE})")
                if len(nombre.split()) > 2: errores.append(f"{cid}: más de dos palabras")
                if not re.fullmatch(r"name\.[a-z0-9_]+\.neutral", cid): errores.append(f"{cid}: id de nombre raro")
                if re.search(r"[_.]", nombre): aviso.append(f"{lang}: nombre con «_» o «.»: {nombre}")
            else:
                if len(text) > MAX_CHARS: errores.append(f"{cid} {lang}: {len(text)} caracteres (máx {MAX_CHARS})")
                if cat == "hi" and not text.endswith(","): errores.append(f"{cid} {lang}: el saludo debe acabar en coma")
            p = nom.plain(text)
            if p in pl: errores.append(f"{lang}: texto repetido «{text}» ({cid} y {pl[p]})")
            pl[p] = cid
            if p in viejos_textos(lang): errores.append(f"{lang}: texto ya existe en 9.1 a 9.10: «{text}»")
            familias[event.split(".")[0]] = familias.get(event.split(".")[0], 0) + 1
        for lang_nombres in (nom.NOMBRES[lang],):
            if len(lang_nombres) != 500: errores.append(f"{lang}: {len(lang_nombres)} nombres (deben ser 500)")
            dup = {x for x in lang_nombres if lang_nombres.count(x) > 1}
            pls = [nom.plain(x) for x in lang_nombres]
            dup |= {p for p in pls if pls.count(p) > 1}
            if dup: errores.append(f"{lang}: nombres repetidos tras plegar: {sorted(dup)}")
        if len(rows) == 0: errores.append(f"{lang}: sin filas")
    print("familias:", ", ".join(f"{k} {v}" for k, v in sorted(familias.items())))
    for a in aviso: print("REVISAR A MANO:", a)
    for e in errores: print("ERROR:", e)
    if errores:
        sys.exit(1)
    print("OK: tabla válida")
    for lang in LANGS:
        rows = rows_for(lang)
        nombres = sum(1 for r in rows if es_nombre(r))
        otras = len(rows) - nombres
        kb = otras * KB_FRASE + nombres * KB_NOMBRE
        print(f"{lang}: clips nuevos {len(rows)} ({otras} frases + {nombres} nombres), peso estimado "
              f"{kb} KB (~{kb / 1024:.1f} MB) sin comprimir")


# ---- generación (Fish Audio + Whisper) ----

def _lev(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def similitud(a, b):
    if not a and not b:
        return 1.0
    return 1 - _lev(a, b) / max(len(a), len(b))


def tomar(text, lang, lax, log_lines):
    """Devuelve (opus, ms, oído, puntuación). Nombres: similitud >= 0,6 en 3 intentos. Resto: como 9.1.0 (6 intentos)."""
    voice = base.VOICES[lang]
    want = base.words(text)
    best = None
    for i in range(3 if lax else 6):
        wav = base.tts(text, voice, lang)
        cand, ms = base.to_opus(wav, trim_start=True)
        got = base.heard(base.wav16(cand), lang)
        oido = base.words(got)
        if lax:
            score = similitud(" ".join(want), " ".join(oido))
            ok = score >= LAX_MIN
            print(f"  {lang} {text} intento {i + 1}: «{got}» similitud {score:.2f}", flush=True)
            key = -score
        else:
            miss = [w for w in want if w not in oido]
            score = 1.0 if not miss else 0.0
            ok = not miss or (i >= 2 and len(miss) <= 1)
            print(f"  {lang} {text} intento {i + 1}: «{got}» faltan {miss}", flush=True)
            key = len(miss)
        if best is None or key < best[0]:
            best = (key, cand, ms, got, score)
        if ok:
            break
    key, data, ms, got, score = best
    if lax:
        nota = "ok" if score >= LAX_MIN else f"BAJA COINCIDENCIA ({score:.2f}), Whisper oyó «{got}»"
    else:
        nota = "ok" if not [w for w in base.words(text) if w not in base.words(got)] else f"REVISAR: Whisper oyó «{got}»"
    return data, ms, got, nota


def build(lang, src, out, log):
    z = zipfile.ZipFile(src)
    man = json.loads(z.read("manifest.json"))
    new = dict(man)
    new["version"] = VERSION
    new["clips"] = [dict(c) for c in man["clips"]]
    files = {c["asset"]: z.read(c["asset"]) for c in man["clips"]}
    have = {c["id"] for c in man["clips"]}
    bajos = []
    for event, emotion, cat, text in rows_for(lang):
        cid = f"{event}.{emotion}"
        assert cid not in have, cid
        lax = cat == "name"
        data, ms, got, nota = tomar(text, lang, lax, None)
        if lax and nota.startswith("BAJA"):
            bajos.append(f"{text} ({nota})")
        asset = f"{lang}/{cat}/{cid}.opus"
        files[asset] = data
        new["clips"].append({
            "id": cid, "semanticId": cid, "eventId": event, "appEvent": event, "language": lang, "text": text,
            "emotion": emotion, "eventType": cat, "animationHint": "", "asset": asset, "status": "technical-pass",
            "durationMs": max(1, min(40000, ms)), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "engine": "fish-" + base.MODEL, "profile": f"fish:{base.VOICES[lang]}",
            "processing": {"version": None, "preset": "OFF", "state": "raw"},
            "authorization": "uso privado declarado; distribución pendiente"})
        log.write(f"{lang} {cid}: {nota}\n")
        log.flush()
    if bajos:
        log.write(f"\n{lang}: nombres con baja coincidencia ({len(bajos)}):\n")
        for b in bajos:
            log.write(f"  - {b}\n")
    path = os.path.join(out, os.path.basename(src))
    with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as o:
        o.writestr("manifest.json", json.dumps(new, ensure_ascii=False, indent=1))
        for c in new["clips"]:
            o.writestr(c["asset"], files[c["asset"]])
    return {"lang": lang, "file": os.path.basename(src), "bytes": os.path.getsize(path),
            "sha256": hashlib.sha256(open(path, "rb").read()).hexdigest(), "clips": len(new["clips"]),
            "nombres_baja_coincidencia": len(bajos)}


def main():
    if not base.KEY:
        sys.exit("Falta FISH_API_KEY")
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "informe.txt"), "w") as log:
        packs = [build(l, os.path.join(src, f"capri-clips-{l}.zip"), out, log) for l in LANGS]
    json.dump(packs, open(os.path.join(out, "packs.json"), "w"), indent=1)
    print(json.dumps(packs, indent=1))


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
    else:
        main()
