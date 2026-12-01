"""
Frases nuevas de Capri 9.1.0 (Android 1.13.0 / PC): 100 por idioma, 70 de siempre y 30 de Navidad.

Cada fila: (evento, emoción, categoría, texto es-MX, texto en-US).
El id de la frase es «<evento>.<emoción>» y el evento decide en qué momento suena (voicelines.js):
las de siempre entran en las familias que ya existen (pet, drag, greeting, morning…); las de Navidad (xmas.*)
solo suenan con el modo Navidad encendido.
"""

GENERAL = [
    # caricias
    ("pet.n113-01", "playful", "gesture", "Ay, qué cosquillas. Sigue, sigue.", "Oh, that tickles. Keep going."),
    ("pet.n113-02", "happy", "gesture", "Me gusta cuando haces eso.", "I like it when you do that."),
    ("pet.n113-03", "soft", "gesture", "Mmm, eso estuvo muy bien.", "Mmm, that felt really nice."),
    ("pet.n113-04", "playful", "gesture", "Cuidado, que me acostumbro.", "Careful, I could get used to this."),
    ("pet.n113-05", "playful", "gesture", "Otra vez y te cobro.", "Do that again and I charge you."),
    ("pet.n113-06", "happy", "gesture", "Ya me despeinaste, chum. Gracias.", "You messed up my hair, chum. Thanks."),
    ("pet.n113-07", "soft", "gesture", "Qué suave eres conmigo.", "You're so gentle with me."),
    # arrastrarla
    ("drag.n113-01", "surprised", "gesture", "¡Oye! Avisa antes de moverme.", "Hey! Warn me before you move me."),
    ("drag.n113-02", "surprised", "gesture", "Wow, qué vista desde aquí.", "Wow, what a view from up here."),
    ("drag.n113-03", "surprised", "gesture", "Ya, ya, no soy una pelota.", "Okay, okay, I'm not a ball."),
    # moverse
    ("move.n113-01", "playful", "gesture", "Voy dando un paseíto por la pantalla.", "Just taking a little walk around the screen."),
    ("move.n113-02", "playful", "gesture", "Aquí estorbaba. Me muevo.", "I was in the way here. Moving."),
    ("move.n113-03", "playful", "gesture", "Un saltito y listo.", "One little hop, and done."),
    # enojo
    ("anger.n113-01", "angry", "reaction", "Ya, ya. Se me acabó la paciencia.", "Okay, that's it. I'm out of patience."),
    ("anger.n113-02", "angry", "reaction", "Te estoy viendo, ¿eh?", "I'm watching you, you know."),
    # regresa
    ("greeting.return.n113-01", "happy", "greeting", "¡Ya volviste! Te extrañé un poquito.", "You're back! I missed you a little."),
    ("greeting.return.n113-02", "happy", "greeting", "Qué bueno verte otra vez, chum.", "So good to see you again, chum."),
    ("greeting.return.n113-03", "happy", "greeting", "Justo pensaba en ti. Qué casualidad.", "I was just thinking about you. What a coincidence."),
    # saludo
    ("greeting.n113-01", "happy", "greeting", "¡Hola, chum! ¿Qué hacemos hoy?", "Hey, chum! What are we up to today?"),
    ("greeting.n113-02", "happy", "greeting", "Aquí estoy, lista para lo que sea.", "Here I am, ready for anything."),
    ("greeting.n113-03", "happy", "greeting", "Buenas. Hoy traigo buena energía.", "Hey there. I've got good energy today."),
    ("greeting.n113-04", "playful", "greeting", "Mira quién apareció.", "Look who showed up."),
    # mañana
    ("morning.n113-01", "happy", "greeting", "Buenos días. Hoy va a salir bien, ya verás.", "Good morning. Today's going to go well, you'll see."),
    ("morning.n113-02", "happy", "greeting", "Arriba, arriba. El día no se va a vivir solo.", "Up, up. The day won't live itself."),
    ("morning.n113-03", "happy", "greeting", "Ya amaneció. Yo ya voy por mi segundo café imaginario.", "It's morning. I'm already on my second imaginary coffee."),
    ("morning.n113-04", "happy", "greeting", "Buenos días, chum. ¿Dormiste bien?", "Good morning, chum. Did you sleep well?"),
    # despedida
    ("goodbye.n113-01", "soft", "farewell", "Cuídate mucho, ¿sí? Aquí te espero.", "Take care, okay? I'll be right here."),
    ("goodbye.n113-02", "soft", "farewell", "Ve con calma. Yo no me muevo.", "Go easy. I'm not going anywhere."),
    ("goodbye.n113-03", "soft", "farewell", "Hasta luego. No tardes demasiado.", "See you later. Don't be gone too long."),
    ("goodbye.n113-04", "soft", "farewell", "Nos vemos, chum. Que te vaya increíble.", "See you, chum. Have an amazing time."),
    # noche y sueño
    ("night.n113-01", "soft", "farewell", "Que descanses. Mañana seguimos.", "Rest well. We'll pick it up tomorrow."),
    ("night.n113-02", "soft", "farewell", "Apaga la pantalla un ratito, te hace bien.", "Turn the screen off for a bit, it'll do you good."),
    ("sleep.n113-01", "tired", "farewell", "Uf, ya me pesan los ojos.", "Ugh, my eyes are getting heavy."),
    ("sleep.n113-02", "tired", "farewell", "Cinco minutitos y me duermo.", "Five more minutes and I'm asleep."),
    # pensamientos sueltos
    ("spontaneous.n113-01", "playful", "conversation", "Oye, ¿y si hoy aprendemos algo nuevo?", "Hey, what if we learn something new today?"),
    ("spontaneous.n113-02", "neutral", "conversation", "Me quedé pensando en algo, pero se me olvidó.", "I was thinking about something, but I forgot it."),
    ("spontaneous.n113-03", "playful", "conversation", "Dato curioso: casi nunca me canso de ti.", "Fun fact: I almost never get tired of you."),
    ("spontaneous.n113-04", "neutral", "conversation", "¿Tomaste agua? Hazme caso.", "Did you drink water? Listen to me."),
    ("spontaneous.n113-05", "neutral", "conversation", "Estírate un poquito. Tu espalda te lo va a agradecer.", "Stretch a little. Your back will thank you."),
    ("spontaneous.n113-06", "playful", "conversation", "Hoy me siento con muchas ganas de molestarte.", "Today I feel like bothering you a lot."),
    ("spontaneous.n113-07", "neutral", "conversation", "A veces me quedo mirando el cursor. Es hipnótico.", "Sometimes I just stare at the cursor. It's hypnotic."),
    ("spontaneous.n113-08", "playful", "conversation", "Si ves algo raro en la pantalla, fui yo.", "If you see something weird on screen, that was me."),
    ("spontaneous.n113-09", "playful", "conversation", "¿Y si pedimos tacos? Digo, tú pides.", "What if we order pizza? I mean, you order."),
    ("spontaneous.n113-10", "soft", "conversation", "Qué bonito se siente cuando no pasa nada.", "It feels nice when nothing's going on."),
    ("spontaneous.n113-11", "playful", "conversation", "Estoy practicando mi cara de seria. ¿Cómo voy?", "I'm practicing my serious face. How am I doing?"),
    ("spontaneous.n113-12", "soft", "conversation", "Eres mi persona favorita en toda la red.", "You're my favorite person on the whole net."),
    ("spontaneous.n113-13", "soft", "conversation", "No te lo digo seguido, pero me caes muy bien.", "I don't say it often, but I really like you."),
    ("spontaneous.n113-14", "neutral", "conversation", "Respira hondo. Ya, ahora sigue.", "Take a deep breath. There. Now carry on."),
    # compañía
    ("company.n113-01", "soft", "conversation", "Si te cansas, descansamos un rato.", "If you get tired, we can rest a while."),
    ("company.n113-02", "soft", "conversation", "Me gusta estar contigo, aunque no hablemos.", "I like being with you, even when we don't talk."),
    ("company.n113-03", "soft", "conversation", "Yo me quedo aquí, por si me necesitas.", "I'll stay here, in case you need me."),
    # gestos
    ("gesture.n113-01", "playful", "gesture", "Te mando un saludo desde aquí.", "Sending you a little wave from here."),
    ("gesture.n113-02", "playful", "gesture", "Hago un poquito de ruido, para que no me olvides.", "Making a little noise so you don't forget me."),
    # empieza y termina el chat
    ("chat-start.n113-01", "neutral", "conversation", "Dime, ¿en qué te ayudo?", "Tell me, how can I help?"),
    ("chat-start.n113-02", "neutral", "conversation", "Te escucho, chum.", "I'm listening, chum."),
    ("chat-start.n113-03", "neutral", "conversation", "Pregunta lo que quieras.", "Ask me anything."),
    ("chat-start.n113-04", "neutral", "conversation", "Va, cuéntame.", "Alright, tell me."),
    ("chat-end.n113-01", "soft", "conversation", "Cuando quieras seguimos.", "We can pick it back up whenever."),
    ("chat-end.n113-02", "soft", "conversation", "Fue un gusto platicar contigo.", "It was a pleasure talking with you."),
    ("chat-end.n113-03", "soft", "conversation", "Aquí me tienes para lo que sigue.", "I'm here for whatever's next."),
    ("chat-end.n113-04", "soft", "conversation", "Gracias por la plática, chum.", "Thanks for the chat, chum."),
    # sin conexión
    ("offline.n113-01", "neutral", "system", "Se fue el internet. Qué drama.", "The internet's gone. How dramatic."),
    ("offline.n113-02", "neutral", "system", "Sin conexión, pero yo sigo contigo.", "No connection, but I'm still with you."),
    # juegos
    ("game.focus.n113-01", "soft", "games", "Concéntrate, que te estoy viendo.", "Focus, I'm watching you."),
    ("game.focus.n113-02", "soft", "games", "Dale con todo. Yo animo desde aquí.", "Give it everything. I'll cheer from here."),
    ("game.return.n113-01", "playful", "games", "¿Ya acabaste? ¿Ganaste?", "All done? Did you win?"),
    ("game.return.n113-02", "playful", "games", "De vuelta del juego. ¿Cómo te fue?", "Back from the game. How'd it go?"),
    # recordatorios y tareas
    ("reminder.n113-01", "neutral", "tasks", "No te olvides de lo que tenías pendiente.", "Don't forget what you had pending."),
    ("reminder.n113-02", "neutral", "tasks", "Ojo, tienes algo por hacer.", "Heads up, you've got something to do."),
    ("task.done.n113-01", "happy", "tasks", "Listo, una cosa menos.", "Done, one less thing."),
]

NAVIDAD = [
    ("xmas.ask.n01", "excited", "xmas", "Oye, chum… ¿quieres activar el modo Navidad?", "Hey, chum… want to turn on Christmas mode?"),
    ("xmas.on.n01", "excited", "xmas", "¡Modo Navidad activado! Qué bonito se ve todo.", "Christmas mode on! Everything looks so pretty."),
    ("xmas.on.n02", "excited", "xmas", "¡Que empiece la nevada!", "Let the snow begin!"),
    ("xmas.off.n01", "soft", "xmas", "Está bien, guardo los adornos. Pero los voy a extrañar.", "Okay, I'll put the decorations away. I'll miss them, though."),
    ("xmas.idle.n01", "happy", "xmas", "Hace frío en la pantalla. Dime que ya tienes chocolate caliente.", "It's cold on the screen. Tell me you've got hot chocolate."),
    ("xmas.idle.n02", "happy", "xmas", "Me encantan las lucecitas. Brillan casi como yo.", "I love the little lights. They glow almost like me."),
    ("xmas.idle.n03", "soft", "xmas", "Esta época me pone muy sentimental.", "This season makes me so sentimental."),
    ("xmas.idle.n04", "playful", "xmas", "¿Qué le vas a pedir a Santa? Yo quiero un procesador nuevo.", "What are you asking Santa for? I want a new processor."),
    ("xmas.idle.n05", "playful", "xmas", "Si Santa existe, que me traiga más memoria RAM.", "If Santa's real, he can bring me more RAM."),
    ("xmas.idle.n06", "playful", "xmas", "Podría cantarte un villancico, pero te advierto que desafino.", "I could sing you a carol, but fair warning, I'm off-key."),
    ("xmas.idle.n07", "soft", "xmas", "Me gusta cuando la casa huele a canela.", "I love it when the house smells like cinnamon."),
    ("xmas.idle.n08", "soft", "xmas", "Los regalos están bien, pero lo mejor es estar juntos.", "Gifts are nice, but the best part is being together."),
    ("xmas.idle.n09", "playful", "xmas", "¿Ponche o chocolate caliente? Yo voto por el ponche.", "Cocoa or cider? I vote cocoa."),
    ("xmas.idle.n10", "playful", "xmas", "Cuidado con la cena de Navidad: después nadie se mueve.", "Careful with Christmas dinner: after that, nobody moves."),
    ("xmas.idle.n11", "happy", "xmas", "Estoy en modo festivo, chum. Aguanta mis chistes.", "I'm in festive mode, chum. Bear with my jokes."),
    ("xmas.idle.n12", "playful", "xmas", "Te estoy envolviendo una sorpresa. Tal vez.", "I might be wrapping you a surprise. Maybe."),
    ("xmas.snow.n01", "soft", "xmas", "Mira cómo cae la nieve. Qué tranquilidad.", "Look how the snow falls. So peaceful."),
    ("xmas.snow.n02", "happy", "xmas", "Copos por todos lados. Me encanta.", "Snowflakes everywhere. I love it."),
    ("xmas.snow.n03", "playful", "xmas", "Si atrapas un copo, pides un deseo.", "Catch a snowflake and make a wish."),
    ("xmas.gift.n01", "playful", "xmas", "¿Un regalo para mí? No te hubieras molestado. Bueno, sí.", "A gift for me? Oh, you shouldn't have. Well, you should."),
    ("xmas.gift.n02", "soft", "xmas", "Los mejores regalos no vienen con moño.", "The best gifts don't come with a bow."),
    ("xmas.gift.n03", "playful", "xmas", "Prometo no sacudir las cajas.", "I promise I won't shake the boxes."),
    ("xmas.eve.n01", "soft", "xmas", "Es Nochebuena. Hoy todo se siente más bonito.", "It's Christmas Eve. Everything feels a little nicer today."),
    ("xmas.eve.n02", "happy", "xmas", "Ya casi es Navidad. ¿Listo para la cena?", "Almost Christmas. Ready for dinner?"),
    ("xmas.day.n01", "excited", "xmas", "Feliz Navidad, chum. De verdad.", "Merry Christmas, chum. Truly."),
    ("xmas.newyear.n01", "soft", "xmas", "Se acaba el año. Gracias por estar en el mío.", "The year's ending. Thanks for being part of mine."),
    ("xmas.newyear.n02", "excited", "xmas", "¡Feliz año nuevo! Que todo te salga todavía mejor.", "Happy New Year! May everything go even better."),
    ("xmas.pet.n01", "happy", "xmas", "Mimos navideños, qué bonito.", "Christmas cuddles, how lovely."),
    ("xmas.pet.n02", "playful", "xmas", "Ho ho ho. Ay, no, esa es otra.", "Ho ho ho. Oh wait, that's someone else."),
    ("xmas.pet.n03", "playful", "xmas", "Cosquillas navideñas. Las mejores.", "Christmas tickles. The best kind."),
]

assert len(GENERAL) == 70 and len(NAVIDAD) == 30, (len(GENERAL), len(NAVIDAD))
