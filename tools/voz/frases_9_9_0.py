#!/usr/bin/env python3
"""
Frases de Capri 9.9.0 (1.17.0): parte de las frases 9.8.0 ya publicadas (se copian tal cual, mismos bytes) y suma las
frases FIJAS que la app decía con la voz del teléfono por no tener grabación: comandos de voz (cmd.*), modo streaming
(stream.*) y modo sueño (sleepmode.*), es y en. Cada texto es EXACTAMENTE el de la app (listen.js, stream.js, sleep.js):
Ears.kt reproduce una frase grabada cuando el texto coincide palabra por palabra, así que no hay que cambiar nada más.
Con la voz de Fish Audio, comprobadas con Whisper. Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114
import frases_9_5_0 as p95
import frases_9_6_0 as p96
import frases_9_7_0 as p97
import frases_9_8_0 as p98

f.VERSION = "9.9.0"
GENERAL = [
    ('cmd.yes.3', 'happy', 'cmd', 'Aquí estoy.', 'Right here.'),
    ('cmd.yes.4', 'happy', 'cmd', '¿Qué se te ofrece, choom?', 'What do you need, choom?'),
    ('cmd.torchon', 'happy', 'cmd', 'Linterna encendida.', 'Flashlight on.'),
    ('cmd.torchoff', 'neutral', 'cmd', 'Linterna apagada.', 'Flashlight off.'),
    ('cmd.notorch', 'sad', 'cmd', 'Este teléfono no me deja usar la linterna.', "This phone won't let me use the flashlight."),
    ('cmd.iconon', 'playful', 'cmd', 'Me hago ícono. Desde aquí te sigo hablando.', "I'll be an icon. I'll keep talking from here."),
    ('cmd.iconoff', 'playful', 'cmd', '¡Ya salí!', "I'm out!"),
    ('cmd.bye', 'soft', 'cmd', 'Me escondo. Dime «Capri, ven» y regreso.', "I'll hide. Say “Capri, come back” and I'm here."),
    ('cmd.deaf', 'soft', 'cmd', 'Dejo de escuchar. Lo vuelves a activar en Ajustes.', "I'll stop listening. Turn it back on in Settings."),
    ('cmd.wait.1', 'soft', 'cmd', 'Déjame pensarlo…', 'Let me think…'),
    ('cmd.wait.2', 'soft', 'cmd', 'Ya casi, la IA va lenta ahorita.', 'Almost there, the AI is slow right now.'),
    ('cmd.failed', 'sad', 'cmd', 'No pude contestarte ahora.', "I couldn't answer you right now."),
    ('cmd.late', 'soft', 'cmd', 'Ya es tarde, ¿no deberías dormir?', "It's late, shouldn't you sleep?"),
    ('cmd.moves.1', 'playful', 'cmd', '¡Mira esto!', 'Watch this!'),
    ('cmd.moves.3', 'playful', 'cmd', 'Tú pediste show.', 'You asked for a show.'),
    ('cmd.dance', 'playful', 'cmd', '¡A bailar!', "Let's dance!"),
    ('cmd.sleepy', 'soft', 'cmd', 'Me echo una siestita. Tócame para despertarme.', 'Taking a little nap. Tap me to wake me up.'),
    ('cmd.awake', 'happy', 'cmd', '¡Ya desperté!', "I'm up!"),
    ('cmd.play', 'happy', 'cmd', 'Le doy play.', 'Hitting play.'),
    ('cmd.weather', 'happy', 'cmd', 'Te abro el clima de hoy.', "Opening today's weather."),
    ('cmd.shot', 'neutral', 'cmd', 'Para una captura: botón de encendido + bajar volumen a la vez. Yo me quito de en medio.', "For a screenshot: power + volume down together. I'll get out of the way."),
    ('cmd.radio', 'neutral', 'cmd', 'Android no deja que las apps prendan o apaguen eso solas: te abro el panel, es un toque.', "Android doesn't let apps switch that on their own: here's its panel, one tap."),
    ('cmd.settings', 'neutral', 'cmd', 'Te abro los ajustes.', 'Opening the settings.'),
    ('cmd.closet', 'playful', 'cmd', 'Te abro mi vestuario. ¿Qué me pongo?', "Here's my wardrobe. What should I wear?"),
    ('cmd.cant', 'sad', 'cmd', 'Eso no lo pude hacer en tu teléfono.', "I couldn't do that on your phone."),
    ('cmd.namefirst', 'soft', 'cmd', 'Di mi nombre primero, «Capri, …», y lo hago.', "Say my name first, “Capri, …”, and I'll do it."),
    ('stream.on', 'happy', 'stream', '¡Modo streaming! Leo los comentarios de tu live y les contesto. Saluden, chooms', 'Streaming mode! I’ll read your live’s comments and answer them. Say hi, chooms'),
    ('stream.off', 'happy', 'stream', 'Se acabó el stream. ¡Buen live!', 'Stream’s over. Great live!'),
    ('stream.blind', 'soft', 'stream', 'Para leer tu chat necesito ver tu pantalla: acepta compartirla.', 'To read your chat I need to see your screen: allow sharing it.'),
    ('sleepmode.night.2', 'soft', 'sleepmode', 'A dormir. Yo vigilo la pantalla… y a ti.', 'Bedtime. I’ll guard the screen… and you.'),
    ('sleepmode.night.3', 'soft', 'sleepmode', 'Apago luces. Si prendes el celular, me entero.', 'Lights out. If you pick up the phone, I’ll know.'),
    ('sleepmode.peek.3', 'soft', 'sleepmode', 'Shh. Es de noche. Ciérralo y duerme.', 'Shh. It’s night. Close it and sleep.'),
    ('sleepmode.ring.2', 'playful', 'sleepmode', '¡Despierta! Apaga la alarma, que no me voy a callar.', 'Wake up! Turn off the alarm, I’m not going to shut up.'),
    ('sleepmode.ring.3', 'playful', 'sleepmode', '¡Buenos días! La alarma no se apaga sola, choom.', 'Good morning! The alarm won’t turn itself off, choom.'),
    ('sleepmode.ring.4', 'playful', 'sleepmode', 'Vamos, vamos, ¡fuera de la cama!', 'Come on, come on, out of bed!'),
    ('sleepmode.snooze.1', 'playful', 'sleepmode', 'Cinco minutos. Ni uno más.', 'Five minutes. Not one more.'),
    ('sleepmode.snooze.2', 'playful', 'sleepmode', 'Ok… cinco. Te estoy contando.', 'Okay… five. I’m counting.'),
    ('sleepmode.good.1', 'happy', 'sleepmode', 'Dormiste bien. Eso me gusta.', 'You slept well. I like that.'),
    ('sleepmode.good.2', 'happy', 'sleepmode', 'Así se duerme. Preem.', 'That’s how you sleep. Preem.'),
    ('sleepmode.bad.1', 'soft', 'sleepmode', 'Dormiste poquito… hoy tómalo con calma.', 'You barely slept… take it easy today.'),
    ('sleepmode.noscreen', 'neutral', 'sleepmode', 'No prendiste la pantalla en toda la noche.', 'You didn’t turn on the screen all night.'),
    ('sleepmode.stop', 'happy', 'sleepmode', 'Listo, ya despertaste. Buenos días.', 'Done, you’re up. Good morning.'),
    ('sleepmode.noton', 'playful', 'sleepmode', 'No estábamos en modo sueño… pero buenos días.', 'We weren’t in sleep mode… but good morning.'),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*, recap.*, tour.*, setup.*, guide.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap", "tour", "setup", "guide", "cmd", "stream", "sleepmode"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD
              + p95.GENERAL + p95.NAVIDAD + p96.GENERAL + p96.NAVIDAD + p97.GENERAL + p97.NAVIDAD + p98.GENERAL + p98.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1/9.2/9.5/9.6/9.7/9.8: {cid}")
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
