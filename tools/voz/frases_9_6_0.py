#!/usr/bin/env python3
"""
Frases de Capri 9.6.0 (1.17.0): parte de las frases 9.5.0 ya publicadas (se copian tal cual, mismos bytes) y suma las
11 de la vista guiada (Tour: tour.s1 … tour.s11, es y en), una por paso de assets/android/tour.json.
Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114
import frases_9_5_0 as p95

f.VERSION = "9.6.0"
GENERAL = [
    # vista guiada (Tour, 1.17.0): una frase por paso, en primera persona, como Capri
    ("tour.s1", "happy", "tour", 'Mira, ahora cada botón dice su nombre.', "Look, every button now says its name."),
    ("tour.s2", "happy", "tour", 'Aquí empiezas a hablar conmigo. Si falta un permiso, te lo doy con un toque.', "Start talking to me here. If a permission is missing, I can get it with one tap."),
    ("tour.s3", "playful", "tour", 'Aquí dejo consejos de lo que puedo hacer. Cambian cada día.', "Here I leave tips on what I can do. They change every day."),
    ("tour.s4", "happy", "tour", 'Aquí está mi guardarropa, mis skins y la tienda de la comunidad.', "Here is my wardrobe, my skins and the community store."),
    ("tour.s5", "playful", "tour", 'Aquí están la música y los juegos. Cambia entre uno y otro arriba.', "Here are music and games. Switch between them at the top."),
    ("tour.s6", "soft", "tour", 'Usa la lupa y escribe lo que buscas: voz, batería o Spotify.', "Use the magnifier and type what you want: voice, battery or Spotify."),
    ("tour.s7", "neutral", "tour", 'Mis ajustes están agrupados por lo que quieres hacer. Busca el tuyo.', "My settings are grouped by what you want to do. Find yours."),
    ("tour.s8", "happy", "tour", 'Descarga mi voz una vez, di Oye Capri y elige cómo suena.', "Download my voice once, say hey Capri and pick how I sound."),
    ("tour.s9", "soft", "tour", 'La IA gratis no necesita nada. Si la quieres más rápida, pon tu clave de API.', "Free AI needs nothing. If you want it faster, add your API key."),
    ("tour.s10", "soft", "tour", 'Entra para guardar tu progreso y llevarlo a otro teléfono.', "Sign in to save your progress and take it to another phone."),
    ("tour.s11", "playful", "tour", 'Escríbeme o háblame. Si quieres saber qué hago, pregúntame.', "Write to me or talk to me. If you want to know what I do, ask me."),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*, recap.*, tour.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap", "tour"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD
              + p95.GENERAL + p95.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1/9.2/9.5: {cid}")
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
