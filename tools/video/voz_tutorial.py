#!/usr/bin/env python3
"""Narración con la voz de Capri (Fish Audio) para el video tutorial «Su IA y su voz», en español e inglés.
Cada frase se pide hasta 6 veces y se queda la que Whisper entiende mejor (para al llegar al 80 % de sus palabras).
Sale out/<lang>/<n>.wav (44,1 kHz) y out/informe.txt. No publica nada."""
import os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "voz"))
import frases_9_0_1 as base

LINES = {
    "es-MX": [
        "¡Hola, choom! Este es el tutorial para configurar mi IA y mi voz. Te explico todo, paso a paso.",
        "Primero, algo importante: mi IA es mi cerebro, la que piensa lo que te contesto. Mi voz es cómo sueno. Son dos cosas distintas y se configuran por separado.",
        "Muchos servicios te piden una clave de API. Es como una contraseña que te da ese servicio para que yo pueda usar tu cuenta. Se guarda cifrada en tu teléfono. No se la des a nadie.",
        "Para mi IA tienes tres caminos: la IA gratis, sin cuenta, con un solo toque. Una clave de algún servicio. O el Ollama de tu computadora, por wifi.",
        "Con clave puedo usar Groq, Gemini, NVIDIA, OpenRouter, OpenAI, Mistral, Claude y DeepSeek. Groq, Gemini y NVIDIA son gratis.",
        "¿Y para qué es Gemini? Es la IA de Google. Su clave es gratis, y además puede ver imágenes: con ella puedo mirar tu pantalla y ser tu co-host en tus directos. La IA gratis no ve.",
        "Para ponerla, ve a Ajustes, Idioma y su IA, y toca Elegir su IA. Elige Con una clave y el servicio. Toca Conseguir clave, créala, cópiala, pégala y toca Usar esta.",
        "Ahora, mi voz. Fish Audio es un servicio de voz en la nube. Con tu clave, te contesto con mi propia voz en cada respuesta, en tiempo real. Necesita internet.",
        "Fish tiene un modelo gratis, que no gasta saldo, y uno Pro, que usa tu saldo. Si prefieres ElevenLabs, pones tu clave y el ID de una voz de tu cuenta.",
        "Para ponerla: Ajustes, Ajustes de voz, Voz en la nube. Toca Conseguir una clave, cópiala, toca Poner mi clave y luego Probar.",
        "¿Sin internet? Baja mi voz: son ocho megas, con mis doscientas dos frases grabadas. Y el botón ¿Cómo le pongo su voz? te guía paso a paso.",
        "También puedes conectar más cosas: GPT Live de OpenAI para hablar en tiempo real, Spotify, Home Assistant para tu casa, VirusTotal, y YouTube, Twitch o Kick para tus directos.",
        "Sé que son muchos ajustes. Pronto vamos a mejorar la interfaz, para que todo sea más fácil.",
        "¿Tienes dudas? Revisa el Discord, ahí te ayudamos. ¡Nos vemos, choom!",
    ],
    "en-US": [
        "Hey, choom! This is the tutorial to set up my AI and my voice. I'll walk you through everything, step by step.",
        "First, something important: my AI is my brain, the one that thinks up my answers. My voice is how I sound. They're two different things, and you set them up separately.",
        "Lots of services ask for an API key. It's like a password that service gives you, so I can use your account. It's stored encrypted on your phone. Never share it.",
        "For my AI you have three paths: the free AI, no account, with a single tap. A key from a service. Or Ollama on your computer, over wifi.",
        "With a key I can use Groq, Gemini, NVIDIA, OpenRouter, OpenAI, Mistral, Claude and DeepSeek. Groq, Gemini and NVIDIA are free.",
        "So what's Gemini for? It's Google's AI. Its key is free, and it can see images: with it I can look at your screen and be your co-host on your streams. The free AI can't see.",
        "To set it up, go to Settings, Language and her AI, and tap Pick her AI. Choose With a key and the service. Tap Get a key, create it, copy it, paste it, and tap Use this one.",
        "Now, my voice. Fish Audio is a cloud voice service. With your key, I answer in my own voice, every time, in real time. It needs internet.",
        "Fish has a free model that doesn't use credit, and a Pro one that uses your credit. If you prefer ElevenLabs, add your key and the ID of a voice from your account.",
        "To set it up: Settings, Voice settings, Cloud voice. Tap Get a key, copy it, tap Add my key, and then Test.",
        "No internet? Download my voice: eight megabytes, with my two hundred and two recorded phrases. And the button, How do I give her a voice, guides you step by step.",
        "You can connect more things too: GPT Live from OpenAI to talk in real time, Spotify, Home Assistant for your home, VirusTotal, and YouTube, Twitch or Kick for your streams.",
        "I know that's a lot of settings. We'll improve the interface soon, so everything is easier.",
        "Got questions? Check the Discord, we'll help you there. See you, choom!",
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
