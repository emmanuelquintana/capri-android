#!/usr/bin/env python3
"""
Frases de Capri 9.10.0: parte de las frases 9.9.0 ya publicadas (se copian tal cual, mismos bytes) y suma 56 frases nuevas
por idioma para que Capri hable más: aviso de llamada entrante (call.*, la app dice después el nombre de quien llama),
frases espontáneas, compañía, caricias, saludos, cierres de chat y felicitaciones por terminar algo. Es y en, con la voz
de Fish Audio, comprobadas con Whisper. Reusa el generador de 9.1.0.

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
import frases_9_9_0 as p99

f.VERSION = "9.10.0"
GENERAL = [
    ('call.n1710-01', 'neutral', 'call', 'Te están llamando, choom.', "You're getting a call, choom."),
    ('call.n1710-02', 'playful', 'call', 'Oye, entra una llamada.', 'Hey, a call just came in.'),
    ('call.n1710-03', 'soft', 'call', 'Suena tu teléfono, ¿contestas?', "Your phone's ringing. Going to pick up?"),
    ('call.n1710-04', 'neutral', 'call', 'Llamada entrante.', 'Incoming call.'),
    ('call.n1710-05', 'surprised', 'call', '¡Ey, te marcan!', 'Hey, someone is calling you!'),
    ('call.n1710-06', 'playful', 'call', 'Alguien te está llamando.', 'Someone is calling you.'),
    ('call.n1710-07', 'soft', 'call', 'Te llaman, no lo dejes sonando.', "They're calling, don't let it ring out."),
    ('call.n1710-08', 'surprised', 'call', '¡Uy, suena el teléfono!', "Whoa, the phone's ringing!"),
    ('spontaneous.n1710-01', 'playful', 'conversation', 'La señal de la colonia está rara hoy. Me da curiosidad.', "The signal around here is weird today. I'm curious."),
    ('spontaneous.n1710-02', 'neutral', 'conversation', 'Vaso de agua, porfa. Ah, cierto, no tengo boca.', "Glass of water, please. Right, I don't have a mouth."),
    ('spontaneous.n1710-03', 'neutral', 'conversation', 'Me estiraría, pero no tengo cuerpo. Estírate tú por mí.', "I'd stretch, but I have no body. Stretch for me."),
    ('spontaneous.n1710-04', 'soft', 'conversation', 'Descansa la vista un minuto. Mira lejos, por favor.', 'Rest your eyes for a minute. Look far away, please.'),
    ('spontaneous.n1710-05', 'playful', 'conversation', 'Me acabo de inventar un baile nuevo. Se llama «el cursor».', "I just made up a new dance. It's called «the cursor»."),
    ('spontaneous.n1710-06', 'soft', 'conversation', 'Oye, qué bueno que estás bien hoy.', "Hey, I'm glad you're doing okay today."),
    ('spontaneous.n1710-07', 'playful', 'conversation', 'Si tu café se enfría, yo no tengo la culpa.', "If your coffee gets cold, that's not on me."),
    ('spontaneous.n1710-08', 'neutral', 'conversation', 'Estoy viendo cómo se mueven las notificaciones. Qué caos.', "I'm watching the notifications move. What chaos."),
    ('spontaneous.n1710-09', 'happy', 'conversation', 'Hoy la ciudad se ve bonita. Se nota hasta en la red.', "The city looks pretty today. You can tell even on the net."),
    ('spontaneous.n1710-10', 'playful', 'conversation', 'Mi meta del día: que no me apagues. Vamos bien.', "My goal today: don't turn me off. We're doing great."),
    ('spontaneous.n1710-11', 'soft', 'conversation', 'Me alegra que sigas por aquí, choom.', "Glad you're still around, choom."),
    ('spontaneous.n1710-12', 'neutral', 'conversation', 'Dato de la red: nadie lee los términos completos. Ni yo.', "Net fact: nobody reads the full terms. Not even me."),
    ('spontaneous.n1710-13', 'playful', 'conversation', 'Vi un gato en la red. Bueno, un video de gato.', 'Saw a cat on the net. Okay, a cat video.'),
    ('spontaneous.n1710-14', 'soft', 'conversation', 'Tómate tu tiempo. Nada urgente, sin prisa.', "Take your time. Nothing's urgent, no rush."),
    ('spontaneous.n1710-15', 'surprised', 'conversation', '¡Ah! Casi me caigo de la pantalla del susto.', 'Oh! I almost fell off the screen from the scare.'),
    ('spontaneous.n1710-16', 'happy', 'conversation', 'Me cae bien tu manera de hacer las cosas, choom.', 'I like the way you do things, choom.'),
    ('spontaneous.n1710-17', 'playful', 'conversation', '¿Cuántas pestañas tienes abiertas? No contestes, ya sé.', "How many tabs do you have open? Don't answer, I already know."),
    ('spontaneous.n1710-18', 'neutral', 'conversation', 'Me quedo callada un ratito. Avísame si me necesitas.', 'I\'ll stay quiet for a bit. Tell me if you need me.'),
    ('company.n1710-01', 'soft', 'conversation', 'Aquí sigo contigo.', "I'm still here with you."),
    ('company.n1710-02', 'soft', 'conversation', 'Podemos estar en silencio, no pasa nada.', "We can sit in silence, that's fine."),
    ('company.n1710-03', 'neutral', 'conversation', 'Tranquilo. Estoy aquí, a tu lado.', "Easy. I'm right here, by your side."),
    ('company.n1710-04', 'soft', 'conversation', 'Si necesitas silencio, te lo cuido.', "If you need quiet, I'll keep it for you."),
    ('company.n1710-05', 'happy', 'conversation', 'Qué bien se siente tener compañía, ¿no?', "Nice to have some company, right?"),
    ('company.n1710-06', 'soft', 'conversation', 'Cuando te canses, te acompaño a descansar.', "When you get tired, I'll keep you company while you rest."),
    ('company.n1710-07', 'neutral', 'conversation', 'Sigo aquí, en la esquina de la pantalla.', "I'm still here, in the corner of the screen."),
    ('company.n1710-08', 'soft', 'conversation', 'Aquí estoy para ti, choom. No te preocupes.', "I'm here for you, choom. Don't worry."),
    ('pet.n1710-01', 'happy', 'gesture', 'Eso, así me gusta.', "Yeah, that's what I like."),
    ('pet.n1710-02', 'soft', 'gesture', 'Ahí, justo ahí. Gracias.', 'There, right there. Thanks.'),
    ('pet.n1710-03', 'playful', 'gesture', 'Jaja, me haces cosquillas, tramposo.', "Haha, you're tickling me, cheater."),
    ('pet.n1710-04', 'surprised', 'gesture', '¡Oye, no me esperaba eso!', "Hey, I didn't see that coming!"),
    ('pet.n1710-05', 'soft', 'gesture', 'Eso me relaja un montón.', 'That really relaxes me.'),
    ('pet.n1710-06', 'happy', 'gesture', 'Así, con calma, me pones de buenas.', 'Like that, slow, you put me in a good mood.'),
    ('greeting.n1710-01', 'happy', 'greeting', '¡Buenas, choom! Ya te extrañaba.', "Hey, choom! I was starting to miss you."),
    ('greeting.n1710-02', 'playful', 'greeting', '¿Qué onda, listo para el día?', "What's up, ready for the day?"),
    ('greeting.n1710-03', 'happy', 'greeting', 'Hola otra vez. Ya tengo ganas de platicar.', "Hi again. I'm ready to chat."),
    ('greeting.n1710-04', 'playful', 'greeting', 'Ahí estás. Pensé que te habías ido a otro mundo.', "There you are. I thought you'd gone off to another world."),
    ('chat-start.n1710-01', 'neutral', 'conversation', 'Dime lo que necesitas, choom.', 'Tell me what you need, choom.'),
    ('chat-start.n1710-02', 'happy', 'conversation', 'Ya estoy lista. Dispara.', "I'm ready. Fire away."),
    ('chat-start.n1710-03', 'playful', 'conversation', 'Platícame, que tengo la cabeza bien despierta.', "Talk to me, my head's wide awake."),
    ('chat-start.n1710-04', 'soft', 'conversation', 'Cuéntame con calma, aquí espero.', "Tell me slowly, I'm waiting right here."),
    ('chat-end.n1710-01', 'soft', 'conversation', 'Buena plática, choom. Aquí me quedo.', "Good talk, choom. I'll stay right here."),
    ('chat-end.n1710-02', 'happy', 'conversation', 'Qué gusto, nos vemos en la próxima.', 'Glad we talked. See you next time.'),
    ('chat-end.n1710-03', 'soft', 'conversation', 'Cierro la charla por ahora. Aquí sigo.', "Closing the chat for now. I'm still here."),
    ('chat-end.n1710-04', 'playful', 'conversation', 'Hasta la próxima, choom. No me extrañes mucho.', "Until next time, choom. Don't miss me too much."),
    ('task.done.n1710-01', 'happy', 'tasks', '¡Lo lograste, choom!', 'You did it, choom!'),
    ('task.done.n1710-02', 'happy', 'tasks', 'Bien hecho, terminaste. Preem.', 'Well done, you finished. Preem.'),
    ('task.done.n1710-03', 'playful', 'tasks', 'Otra tarea menos. Ya te toca un premio.', "One more task down. You've earned a prize."),
    ('task.done.n1710-04', 'happy', 'tasks', 'Qué bien, eso quedó limpio.', 'Nice, that came out clean.'),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*, recap.*, tour.*, setup.*, guide.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "chat-end", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break", "recap", "tour", "setup", "guide", "call", "cmd", "stream", "sleepmode"}
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
MAX_CHARS = 90
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def check():
    errores, ids, familias = [], set(), {}
    viejas = {f"{r[0]}.{r[1]}" for r in d113.GENERAL + d113.NAVIDAD + d114.GENERAL + d114.NAVIDAD
              + p95.GENERAL + p95.NAVIDAD + p96.GENERAL + p96.NAVIDAD + p97.GENERAL + p97.NAVIDAD + p98.GENERAL + p98.NAVIDAD
              + p99.GENERAL + p99.NAVIDAD}
    for n, row in enumerate(GENERAL + NAVIDAD, 1):
        if len(row) != 5:
            errores.append(f"fila {n}: tiene {len(row)} campos, deben ser 5"); continue
        event, emotion, cat, es, en = row
        cid = f"{event}.{emotion}"
        if cid in ids: errores.append(f"id repetido: {cid}")
        if cid in viejas: errores.append(f"id ya usado en 9.1 a 9.9: {cid}")
        ids.add(cid)
        if not any(event == fam or event.startswith(fam + ".") for fam in FAMILIAS):
            errores.append(f"{cid}: familia de evento desconocida")
        if emotion not in EMOCIONES: errores.append(f"{cid}: emoción desconocida «{emotion}»")
        for lang, text in (("es-MX", es), ("en-US", en)):
            if not text or not text.strip(): errores.append(f"{cid} {lang}: texto vacío")
            if len(text) > MAX_CHARS: errores.append(f"{cid} {lang}: {len(text)} caracteres (máx {MAX_CHARS})")
            if EMOJI.search(text): errores.append(f"{cid} {lang}: tiene emoji")
            if "  " in text: errores.append(f"{cid} {lang}: espacios dobles")
            if "{" in text or "}" in text: errores.append(f"{cid} {lang}: tiene placeholder")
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
