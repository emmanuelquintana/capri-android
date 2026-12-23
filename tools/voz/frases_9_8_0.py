#!/usr/bin/env python3
"""
Frases de Capri 9.8.0 (1.17.0): parte de las frases 9.7.0 ya publicadas (se copian tal cual, mismos bytes) y suma una
frase por paso de las guías de configuración (guide.<guía>.sN, es y en), tomadas del campo "say" de
assets/android/guides.json, con la voz de Fish Audio. Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114
import frases_9_5_0 as p95
import frases_9_6_0 as p96
import frases_9_7_0 as p97

f.VERSION = "9.8.0"
GUIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "app", "src", "main", "assets", "android", "guides.json")
# emoción por guía: la de permisos es más seria, la de música más alegre
EMO = {"permisos": "soft", "musica": "playful"}


def _rows():
    with open(GUIDES, encoding="utf-8") as fh:
        data = json.load(fh)
    rows = []
    for g in data["guides"]:
        for n, step in enumerate(g["steps"], 1):
            rows.append((f"guide.{g['id']}.s{n}", EMO.get(g["id"], "happy"), "guide",
                         step["say"]["es"], step["say"]["en"]))
    return rows


# frases de la bienvenida de Android (guide.ob.sN: IA, su voz, permisos) y del primer arranque de PC (guide.keys.sN: IA, Fish, listo)
EXTRA = [
    ("guide.ob.s1", "happy", "guide", "Elige con qué IA hablo. La gratis no pide clave; la tuya es opcional y más rápida.", "Pick which AI I use. The free one needs no key; yours is optional and faster."),
    ("guide.ob.s2", "happy", "guide", "Para oírme con mi voz, pega tu clave de Fish. Es opcional: sin ella uso mi voz local.", "To hear my voice, paste your Fish key. It's optional: without it I use my local voice."),
    ("guide.ob.s3", "soft", "guide", "Estos permisos me dejan aparecer en tu pantalla. Solo el primero es necesario.", "These let me appear on your screen. Only the first one is required."),
    ("guide.keys.s1", "happy", "guide", "Elige tu IA. La gratis no pide clave; la tuya es opcional y más rápida.", "Choose your AI. The free one needs no key; yours is optional and faster."),
    ("guide.keys.s2", "happy", "guide", "Pega tu clave de Fish para oírme con mi voz. Es opcional.", "Paste your Fish key to hear me in my own voice. It's optional."),
    ("guide.keys.s3", "playful", "guide", "Listo, ya quedó todo. Puedes cambiarlo cuando quieras en Ajustes.", "All set. You can change it any time in Settings."),
]
GENERAL = _rows() + EXTRA
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*, recap.*, tour.*, setup.*, guide.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap", "tour", "setup", "guide"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD
              + p95.GENERAL + p95.NAVIDAD + p96.GENERAL + p96.NAVIDAD + p97.GENERAL + p97.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1/9.2/9.5/9.6/9.7: {cid}")
        ids.add(cid)
        if not any(event == fam or event.startswith(fam + ".") for fam in FAMILIAS):
            errores.append(f"{cid}: familia de evento desconocida")
        if emotion not in EMOCIONES: errores.append(f"{cid}: emoción desconocida «{emotion}»")
        for lang, text in (("es-MX", es), ("en-US", en)):
            if not text or not text.strip(): errores.append(f"{cid} {lang}: texto vacío")
            if len(text) > MAX_CHARS: errores.append(f"{cid} {lang}: {len(text)} caracteres (máx {MAX_CHARS})")
            if EMOJI.search(text): errores.append(f"{cid} {lang}: tiene emoji")
            if "  " in text: errores.append(f"{cid} {lang}: espacios dobles")
        fam = next(fa for fa in sorted(FAMILIAS, key=len, reverse=True) if event == fa or event.startswith(fa + "."))
        familias[fam] = familias.get(fam, 0) + 1
    print("familias:", ", ".join(f"{k} {v}" for k, v in sorted(familias.items())))
    print(f"frases nuevas por idioma: {len(GENERAL + NAVIDAD)}")
    for e in errores: print("ERROR:", e)
    if errores:
        sys.exit(1)
    print("OK: tabla válida")


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
    else:
        f.main()
