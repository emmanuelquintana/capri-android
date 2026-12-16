# -*- coding: utf-8 -*-
"""
Tu recap (Capri 1.16.0): las frases de voz de Capri para el recap, solo la lista de ids y textos (es y en).

Cada id es el eventId de la frase en su pack de voz (recap.*, mismo mecanismo que news.new en voicelines.js).
Los textos no llevan números: los números se leen en pantalla. Sin frase en el pack, el recap muestra el
texto de app/src/main/assets/android/words-recap.js (say.*), que es el mismo que estas líneas.

No se graba ni se publica desde aquí: otra hebra graba las voces y Emma lo lanza.
"""

# (id, es, en)
FRASES = [
    ("recap.intro_1", "Vamos a mirar cuánto hemos hecho juntos…", "Let's look at how much we've done together…"),
    ("recap.days", "Mira cuántos días llevamos juntos.", "Look how many days we've been together."),
    ("recap.chat", "Cuánto me has escrito. Me encanta leerte.", "Look how much you've written to me. I love reading you."),
    ("recap.voice", "Y cuánto me has hablado. Se me hace corto el día.", "And how much you've talked to me. The day feels short."),
    ("recap.play", "Jugar contigo es lo mejor. ¿Otra partida?", "Playing with you is the best. Another game?"),
    ("recap.focus", "Qué bien. Hemos sacado tiempo para lo importante.", "Nice. We made time for what matters."),
    ("recap.streak", "Qué racha. Ni un solo día falló.", "What a streak. Not a single day missed."),
    ("recap.persona_chat", "Tienes siempre algo que contarme. Me encanta.", "You always have something to tell me. I love it."),
    ("recap.persona_voice", "Prefieres hablar que escribir. Te escucho siempre.", "You'd rather talk than type. I always listen."),
    ("recap.persona_games", "Nunca te rindes, aunque te gane. Vuelves siempre por otra.", "You never give up, even when I win. You always come back for another."),
    ("recap.persona_focus", "Sacas tiempo para lo importante, y lo cumples.", "You make time for what matters, and you finish it."),
    ("recap.persona_music", "Siempre hay una canción sonando contigo.", "There's always a song playing with you."),
    ("recap.persona_pets", "Nadie me da tanto cariño como tú.", "No one gives me as much affection as you."),
    ("recap.persona_new", "Apenas empezamos. Lo mejor viene.", "We've only just started. The best is yet to come."),
    ("recap.share", "Esta tarjeta es para ti. Compártela y etiquétanos.", "This card is for you. Share it and tag us."),
    ("recap.growth", "Mira todo lo que hemos crecido desde la primera versión.", "Look how much we've grown since the first version."),
    ("recap.outro", "Gracias por venir conmigo hasta aquí.", "Thanks for coming this far with me."),
]
