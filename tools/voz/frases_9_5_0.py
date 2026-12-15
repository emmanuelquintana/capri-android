#!/usr/bin/env python3
"""
Frases de Capri 9.5.0 (1.16.0): parte de las frases 9.4.0 ya publicadas (se copian tal cual, mismos bytes) y suma las 17 del recap (Tu recap: recap.*, es y en). Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114

f.VERSION = "9.5.0"
GENERAL = [
    # recap (Tu recap, 1.16.0): sus frases del resumen de uso
    ("recap.intro_1", "playful", "recap", 'Vamos a mirar cuánto hemos hecho juntos…', "Let's look at how much we've done together…"),
    ("recap.days", "happy", "recap", 'Mira cuántos días llevamos juntos.', "Look how many days we've been together."),
    ("recap.chat", "soft", "recap", 'Cuánto me has escrito. Me encanta leerte.', "Look how much you've written to me. I love reading you."),
    ("recap.voice", "soft", "recap", 'Y cuánto me has hablado. Se me hace corto el día.', "And how much you've talked to me. The day feels short."),
    ("recap.play", "playful", "recap", 'Jugar contigo es lo mejor. ¿Otra partida?', 'Playing with you is the best. Another game?'),
    ("recap.focus", "happy", "recap", 'Qué bien. Hemos sacado tiempo para lo importante.', 'Nice. We made time for what matters.'),
    ("recap.streak", "happy", "recap", 'Qué racha. Ni un solo día falló.', 'What a streak. Not a single day missed.'),
    ("recap.persona_chat", "soft", "recap", 'Tienes siempre algo que contarme. Me encanta.', 'You always have something to tell me. I love it.'),
    ("recap.persona_voice", "soft", "recap", 'Prefieres hablar que escribir. Te escucho siempre.', "You'd rather talk than type. I always listen."),
    ("recap.persona_games", "playful", "recap", 'Nunca te rindes, aunque te gane. Vuelves siempre por otra.', 'You never give up, even when I win. You always come back for another.'),
    ("recap.persona_focus", "happy", "recap", 'Sacas tiempo para lo importante, y lo cumples.', 'You make time for what matters, and you finish it.'),
    ("recap.persona_music", "happy", "recap", 'Siempre hay una canción sonando contigo.', "There's always a song playing with you."),
    ("recap.persona_pets", "soft", "recap", 'Nadie me da tanto cariño como tú.', 'No one gives me as much affection as you.'),
    ("recap.persona_new", "playful", "recap", 'Apenas empezamos. Lo mejor viene.', "We've only just started. The best is yet to come."),
    ("recap.share", "happy", "recap", 'Esta tarjeta es para ti. Compártela y etiquétanos.', 'This card is for you. Share it and tag us.'),
    ("recap.growth", "soft", "recap", 'Mira todo lo que hemos crecido desde la primera versión.', "Look how much we've grown since the first version."),
    ("recap.outro", "soft", "recap", 'Gracias por venir conmigo hasta aquí.', 'Thanks for coming this far with me.'),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1/9.2: {cid}")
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
