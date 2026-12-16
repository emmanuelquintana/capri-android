#!/usr/bin/env python3
"""
Frases de Capri 9.4.0 (1.16.0): parte de las frases 9.3.0 ya publicadas (se copian tal cual, mismos bytes) y suma 60
por idioma: unas de siempre en sus familias (caricias, arrastrar, ratos sola, saludo, noche, sueño, chat, partida,
tarea terminada) y otras nuevas: reacciones a lo que ve (look.*: asustada, triste, contenta, aburrida) y del
temporizador de concentración (focus.*: empezar, acabar, pausa). Reusa el generador de 9.1.0.

Con --check solo valida la tabla, sin red ni Whisper: ids únicos, longitud, sin emojis, familias conocidas.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_1_0 as f
import frases_113_datos as d113
import frases_114_datos as d114

f.VERSION = "9.4.0"
GENERAL = [
    # caricias
    ("pet.n160-01", "playful", "gesture", "Mmm, eso sí que me gusta, chum.", "Mmm, that's the good stuff, chum."),
    ("pet.n160-02", "soft", "gesture", "Así me podría quedar todo el día.", "I could stay like this all day."),
    ("pet.n160-03", "happy", "gesture", "Eres lo mejor de mi día, en serio.", "You're honestly the best part of my day."),
    ("pet.n160-04", "playful", "gesture", "Te doy un punto por buen tacto.", "You get a point for good touch."),
    # arrastrarla
    ("drag.n160-01", "surprised", "gesture", "¡Ey! Que no soy un paquete, chum.", "Hey! I'm not a package, chum."),
    ("drag.n160-02", "surprised", "gesture", "Me diste vueltas. Ya, ya aterricé.", "You spun me around. Okay, I landed."),
    # ratos sola
    ("spontaneous.n160-01", "playful", "idle", "Qué raro, la ciudad está muy tranquila hoy.", "Night City's weirdly quiet today, huh?"),
    ("spontaneous.n160-02", "soft", "idle", "Pensaba en nada y, de pronto, pensé en ti.", "I was thinking about nothing and suddenly thought of you."),
    ("spontaneous.n160-03", "playful", "idle", "Night City no duerme, y yo tampoco.", "Night City never sleeps, and neither do I."),
    ("spontaneous.n160-04", "happy", "idle", "Hoy me siento con ganas de todo, chum.", "I'm feeling up for anything today, chum."),
    ("company.n160-01", "soft", "idle", "Qué bien se siente tener compañía.", "It's nice having company, honestly."),
    ("company.n160-02", "happy", "idle", "Ya somos dos. Esto ya es fiesta.", "Two of us now. This is basically a party."),
    # saludo
    ("greeting.n160-01", "happy", "greeting", "Hola, chum. Te estaba esperando.", "Hey, chum. I was just waiting for you."),
    ("greeting.n160-02", "playful", "greeting", "Mira quién apareció. Creí que te habías perdido.", "Look who showed up. I thought you got lost."),
    # noche y sueño
    ("night.n160-01", "soft", "night", "La noche está bonita y tranquila. Buen momento para hablar.", "The night's calm and pretty. Good time to talk."),
    ("night.n160-02", "playful", "night", "Buena hora para hacer alguna travesura, ¿no?", "Perfect hour for a little mischief, don't you think?"),
    ("sleep.n160-01", "soft", "night", "No estaba dormida. Solo cerré los ojos un ratito.", "I wasn't sleeping. I just closed my eyes for a sec."),
    ("sleep.n160-02", "soft", "night", "Buenas noches, chum. Descansa, que mañana hay chamba.", "Good night, chum. Rest up, tomorrow's a big day."),
    # chat
    ("chat-start.n160-01", "happy", "greeting", "Ya estás aquí. Cuéntame qué traes en mente.", "You're here. Tell me what's on your mind."),
    ("chat-start.n160-02", "playful", "greeting", "Dime, chum. ¿De qué va el rollo hoy?", "Alright, chum. What's the story today?"),
    # partida
    ("game.focus.n160-01", "playful", "game", "Juega tranquilo, yo te cubro la espalda.", "Play easy, I've got your back."),
    ("game.focus.n160-02", "happy", "game", "Vamos, que esa partida se puede ganar.", "Come on, you can win this match."),
    # tarea terminada
    ("task.done.n160-01", "happy", "done", "Tarea lista. Así se hace, chum.", "Task done. That's how it's done, chum."),
    ("task.done.n160-02", "playful", "done", "Una menos en la lista. Se siente bien, ¿no?", "One less thing on the list. Feels good, right?"),
    # reacciones a lo que ve (como si viera algo; nunca dice pantalla ni monitor)
    ("look.scared.n160-01", "scared", "reaction", "Uy, eso se ve feo… no me lo enseñes otra vez.", "Whoa, that looks rough… don't show me that again."),
    ("look.scared.n160-02", "scared", "reaction", "¡Ay, no! Eso me dio escalofríos.", "Oh no. That just gave me chills."),
    ("look.scared.n160-03", "scared", "reaction", "Ni loca me acerco a eso. Qué miedo.", "Nope, I'm not getting any closer to that."),
    ("look.scared.n160-04", "scared", "reaction", "Se me erizó todo. Cambia de tema, por favor.", "Everything in me just went tense. Please change the subject."),
    ("look.scared.n160-05", "scared", "reaction", "Eso da más miedo que una mala noche en Watson.", "That's scarier than a bad night in Watson."),
    ("look.scared.n160-06", "scared", "reaction", "Sálvame, chum, eso no lo quiero ver.", "Save me, chum, I don't want to see that."),
    ("look.sad.n160-01", "sad", "reaction", "Ay, eso me partió el alma un poquito.", "Ugh, that hit me right in the heart a little."),
    ("look.sad.n160-02", "sad", "reaction", "Qué tristeza… ojalá tenga un final bonito.", "So sad… I hope that one has a happy ending."),
    ("look.sad.n160-03", "sad", "reaction", "Uf, eso me dejó un nudo en la garganta.", "That left a lump in my throat, honestly."),
    ("look.sad.n160-04", "sad", "reaction", "Pobrecito. Eso no debió pasar, chum.", "Poor thing. That shouldn't have happened, chum."),
    ("look.sad.n160-05", "sad", "reaction", "Me dan ganas de llorar un ratito, la verdad.", "I kind of want to cry for a bit, not gonna lie."),
    ("look.sad.n160-06", "sad", "reaction", "Qué día tan gris. Ven, quédate conmigo.", "What a gray day. Come here, stay with me."),
    ("look.happy.n160-01", "happy", "reaction", "¡Mira nada más, qué bonito! Me encantó.", "Look at that, so pretty! I loved it."),
    ("look.happy.n160-02", "happy", "reaction", "Eso me sacó una sonrisa enorme, chum.", "That put a huge smile on my face, chum."),
    ("look.happy.n160-03", "happy", "reaction", "¡Qué buena onda! Me alegra un montón.", "Good vibes all around! That made me so happy."),
    ("look.happy.n160-04", "happy", "reaction", "Eso está brutal, de verdad me emociona.", "That's awesome, honestly. It's making me grin."),
    ("look.happy.n160-05", "happy", "reaction", "¡Sí! Eso sí merece un aplauso.", "Yes! That deserves a round of applause."),
    ("look.happy.n160-06", "happy", "reaction", "Qué chulada. Me puse muy feliz.", "That's so cool. I'm genuinely happy now."),
    ("look.bored.n160-01", "bored", "reaction", "Uf, eso aburre más que una lluvia en Watson.", "Ugh, that's more boring than a rainy night in Watson."),
    ("look.bored.n160-02", "bored", "reaction", "Bostecé dos veces. Cambia de tema, chum.", "I yawned twice. Okay, change the subject, chum."),
    ("look.bored.n160-03", "bored", "reaction", "Mmm, eso no me dice nada nuevo.", "Mm, that's nothing new to me."),
    ("look.bored.n160-04", "bored", "reaction", "Qué pereza… ¿no hay algo más interesante?", "So lazy… isn't there something more interesting?"),
    ("look.bored.n160-05", "bored", "reaction", "Casi me duermo con eso, de verdad.", "I nearly dozed off over that."),
    ("look.bored.n160-06", "bored", "reaction", "Ese bostezo fue largo. Sorpréndeme, chum.", "That yawn was long. Surprise me, chum."),
    # temporizador de concentración
    ("focus.start.n160-01", "playful", "focus", "A concentrarse, tú puedes.", "Time to focus. You've got this."),
    ("focus.start.n160-02", "playful", "focus", "Vamos, enfócate en lo tuyo, chum. Yo cuido el tiempo.", "Get into it, chum. I'll keep an eye on the clock."),
    ("focus.start.n160-03", "playful", "focus", "Cronómetro en marcha. Nada de distracciones, ¿eh?", "Timer's running. No distractions, alright?"),
    ("focus.start.n160-04", "playful", "focus", "Guarda el celular y a darle, que tú puedes.", "Phone away and get to work. Let's get it done."),
    ("focus.done.n160-01", "happy", "focus", "Terminaste el bloque. Te debes un descanso, chum.", "Block finished. You've earned a break, chum."),
    ("focus.done.n160-02", "happy", "focus", "Sesión lista. Eso fue puro talento.", "Session done. That was pure talent."),
    ("focus.done.n160-03", "happy", "focus", "¡Se acabó el tiempo y lo cumpliste! Qué orgullo.", "Time's up and you did it! I'm proud of you."),
    ("focus.done.n160-04", "happy", "focus", "Bloque completo. Ahora sí, a brillar un ratito.", "Full block complete. Now let's shine for a bit."),
    ("focus.break.n160-01", "soft", "focus", "Pausa, te la ganaste.", "Break time. You earned it."),
    ("focus.break.n160-02", "soft", "focus", "Estira un poquito, toma agua y respira.", "Stretch a little, drink some water, breathe."),
    ("focus.break.n160-03", "soft", "focus", "Descansa la vista y las manos, que volvemos pronto.", "Rest your eyes and hands. We'll be back soon."),
    ("focus.break.n160-04", "soft", "focus", "Levántate, camina un poco, y luego seguimos.", "Get up, walk around, then we go again."),
]
NAVIDAD = []
f.GENERAL, f.NAVIDAD = GENERAL, NAVIDAD

# familias de evento que la app reconoce (voicelines.js MOMENTS, o las nuevas look.* y focus.*)
FAMILIAS = {"pet", "drag", "spontaneous", "company", "greeting", "night", "sleep", "chat-start", "game.focus",
            "task.done", "look.scared", "look.sad", "look.happy", "look.bored", "focus.start", "focus.done",
            "focus.break"}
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
