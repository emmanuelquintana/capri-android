#!/usr/bin/env python3
"""Narración con la voz de Capri (Fish Audio) para el video tutorial «Su IA y su voz» (versión 2, más fácil de entender), en español e inglés.
Cada frase se pide hasta 6 veces y se queda la que Whisper entiende mejor (para al llegar al 80 % de sus palabras).
Sale out/<lang>/<n>.wav (44,1 kHz) y out/informe.txt. No publica nada."""
import os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "voz"))
import frases_9_0_1 as base

LINES = {
    "es-MX": [
        "¡Hola, choom! Hoy te enseño a configurar mi inteligencia artificial y mi voz. No necesitas saber nada de IA: te lo explico fácil, paso a paso.",
        "Piénsalo así: mi IA es mi cerebro, con ella pienso lo que te contesto. Mi voz es cómo sueno cuando te hablo. Son dos cosas distintas, y cada una se configura en su propio lugar.",
        "En algunos pasos vas a ver la palabra clave, o API key. Es como una llave: un código que te da cada servicio para que yo pueda usarlo con tu cuenta. Se guarda cifrada en tu teléfono. No se la pases a nadie.",
        "Empecemos con mi cerebro. Abre Ajustes, toca Idioma y su IA, y luego Elegir su IA.",
        "Vas a ver tres opciones. Gratis, sin cuenta: lo más fácil, un toque y listo. Con una clave: usas tu propia cuenta de un servicio de IA. Y Ollama: para quien ya tiene una IA instalada en su computadora.",
        "Si tocas Con una clave, arriba salen los servicios: Groq, Gemini, NVIDIA, OpenRouter, OpenAI, Mistral, Claude y DeepSeek. Groq, Gemini y NVIDIA te dan la clave gratis.",
        "Si no sabes cuál elegir, prueba Gemini. Es la IA de Google, su clave es gratis y puede ver imágenes: con ella puedo mirar tu pantalla. El ojito junto al nombre te dice cuáles pueden ver.",
        "Ahora toca Conseguir clave. Se abre la página del servicio: entra con tu cuenta, crea la clave y cópiala. Regresa a Capri, pégala aquí y toca Usar esta. ¡Listo, ya tengo cerebro!",
        "Ahora, mi voz. Abre Ajustes y toca Ajustes de voz. Aquí está todo lo de cómo sueno.",
        "Lo primero: toca Bajar su voz. Son ocho megas con mis frases grabadas, y funcionan sin internet.",
        "¿Quieres que te conteste todo con mi propia voz, en tiempo real? Para eso es Fish Audio: una voz en la nube, o sea, en servidores por internet. Toca Voz en la nube.",
        "Toca Conseguir una clave: se abre Fish Audio. Crea tu cuenta y copia tu clave. Regresa, toca Poner mi clave, pégala, y toca Probar para escucharme.",
        "Fish tiene un modelo gratis, que no gasta saldo, y uno Pro, que usa tu saldo. Y si no hay internet, te hablo con la voz del teléfono.",
        "¿Prefieres ElevenLabs? Elígelo aquí, pon tu clave y el ID de una voz de tu cuenta.",
        "Y si te pierdes, en Ajustes de voz está el botón ¿Cómo le pongo su voz?, que te guía paso a paso dentro de la app.",
        "También puedes conectar más cosas: GPT Live, para platicar conmigo en tiempo real; Spotify, para tu música; Home Assistant, para tu casa; y YouTube, Twitch o Kick, para tus directos.",
        "Sé que son muchos ajustes. Pronto vamos a mejorar la interfaz, para que todo sea más fácil.",
        "¿Te quedó alguna duda? Entra al Discord, ahí te ayudamos. ¡Nos vemos, choom!",
    ],
    "en-US": [
        "Hey, choom! Today I'll show you how to set up my artificial intelligence and my voice. You don't need to know anything about AI: I'll keep it simple, step by step.",
        "Think of it like this: my AI is my brain, it's how I think up my answers. My voice is how I sound when I talk to you. They're two different things, and each one is set up in its own place.",
        "In some steps you'll see the word key, or API key. It's like a key to a door: a code each service gives you, so I can use it with your account. It's stored encrypted on your phone. Never share it.",
        "Let's start with my brain. Open Settings, tap Language and her AI, and then Choose her AI.",
        "You'll see three options. Free, no account: the easiest, one tap and done. With a key: you use your own account on an AI service. And Ollama: for people who already have an AI installed on their computer.",
        "If you tap With a key, the services show up at the top: Groq, Gemini, NVIDIA, OpenRouter, OpenAI, Mistral, Claude and DeepSeek. Groq, Gemini and NVIDIA give you a free key.",
        "If you're not sure which one to pick, try Gemini. It's Google's AI, its key is free, and it can see images: with it I can look at your screen. The little eye next to a name tells you which ones can see.",
        "Now tap Get a key. The service's page opens: sign in, create the key and copy it. Come back to Capri, paste it here and tap Use this one. Done, now I have a brain!",
        "Now, my voice. Open Settings and tap Voice settings. Everything about how I sound is here.",
        "First: tap Get her voice. It's eight megabytes of my recorded phrases, and they work without internet.",
        "Want me to answer everything in my own voice, in real time? That's what Fish Audio is for: a voice in the cloud, which means on servers over the internet. Tap Voice in the cloud.",
        "Tap Get a key: Fish Audio opens. Create your account and copy your key. Come back, tap Add my key, paste it, and tap Test to hear me.",
        "Fish has a free model that doesn't use credit, and a Pro one that uses your credit. And with no internet, I talk to you with the phone's voice.",
        "Prefer ElevenLabs? Pick it here, then add your key and the ID of a voice from your account.",
        "And if you get lost, in Voice settings there's the button How do I give her her voice?, which walks you through it step by step inside the app.",
        "You can connect more things too: GPT Live, to chat with me in real time; Spotify, for your music; Home Assistant, for your home; and YouTube, Twitch or Kick, for your streams.",
        "I know that's a lot of settings. We'll improve the interface soon, so everything is easier.",
        "Any questions left? Join the Discord, we'll help you there. See you, choom!",
    ],
}


def pcm16(wav):
    return subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"],
                          input=wav, capture_output=True, check=True).stdout


def main(out):
    if not base.KEY:
        sys.exit("Falta FISH_API_KEY")
    rep = []
    for lang, lines in LINES.items():
        os.makedirs(os.path.join(out, lang), exist_ok=True)
        for i, text in enumerate(lines, 1):
            want = base.words(text)
            best = None
            for attempt in range(6):
                wav = base.tts(text, base.VOICES[lang], lang)
                got = base.words(base.heard(pcm16(wav), lang))
                score = sum(1 for w in want if w in got) / len(want)
                print(f"{lang} {i} intento {attempt + 1}: {score:.2f}", flush=True)
                if best is None or score > best[0]:
                    best = (score, wav, " ".join(got))
                if score >= 0.8:
                    break
            with open(os.path.join(out, lang, f"{i}.wav"), "wb") as f:
                f.write(best[1])
            rep.append(f"{lang} {i} {best[0]:.2f} | {text} | oído: {best[2]}")
    with open(os.path.join(out, "informe.txt"), "w") as f:
        f.write("\n".join(rep) + "\n")
    print("\n".join(rep))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
