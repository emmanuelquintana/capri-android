#!/usr/bin/env python3
"""
Frases de Capri 9.7.0 (1.17.0): parte de las frases 9.6.0 ya publicadas (se copian tal cual, mismos bytes) y suma las
6 de la configuración guiada de voz (setup: setup.s1 … setup.s6, es y en), con la voz de Fish Audio.
Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114
import frases_9_5_0 as p95
import frases_9_6_0 as p96

f.VERSION = "9.7.0"
GENERAL = [
    # configuración guiada de voz (1.17.0): una frase por paso, en primera persona, como Capri
    ("setup.s1", "happy", "setup", 'Revisé tu teléfono y preparé los ajustes que mejor le van.', "I checked your phone and picked the settings that suit it best."),
    ("setup.s2", "happy", "setup", 'Listo, apliqué los ajustes recomendados. Los puedes cambiar en Ajustes.', "Done, I applied the recommended settings. You can change them in Settings."),
    ("setup.s3", "soft", "setup", 'Vale, los dejo como están. Si me ves lenta, prueba los recomendados en Ajustes.', "Okay, I'll leave them as they are. If I feel slow, try the recommended ones in Settings."),
    ("setup.s4", "playful", "setup", 'Voy a bajar todo lo que necesito para oírte bien. Puede tardar un poquito.', "I'll download everything I need to hear you well. It might take a little while."),
    ("setup.s5", "happy", "setup", 'Listo, ya te escucho. Di Oye Capri y lo que quieras.', "All set, I can hear you now. Say hey Capri and whatever you like."),
    ("setup.s6", "sad", "setup", 'No pude bajar todo. Revisa tu conexión y vuelve a intentarlo.', "I couldn't download everything. Check your connection and try again."),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*, recap.*, tour.*, setup.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap", "tour", "setup"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD
              + p95.GENERAL + p95.NAVIDAD + p96.GENERAL + p96.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1/9.2/9.5/9.6: {cid}")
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
