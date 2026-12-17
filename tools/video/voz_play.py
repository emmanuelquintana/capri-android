#!/usr/bin/env python3
"""Narración con la voz de Capri (Fish Audio) para el video «Capri llegó a Google Play», en español e inglés.
Cada frase se pide hasta 6 veces y solo se acepta si Whisper oye al menos el 80 % de sus palabras.
Sale out/<lang>/<n>.wav (44,1 kHz) y out/informe.txt."""
import os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "voz"))
import frases_9_0_1 as base

LINES = {
    "es-MX": [
        "¡Lo logramos, choom! Capri ya está en Google Play.",
        "Gracias por todo su cariño. De verdad.",
        "Google Play nos pidió quitar algunas cosas: actualizarme sola, asomarme a tus notificaciones, usar tu celular por ti, Termux y el botón de donar.",
        "¿Cuál instalar? El APK sigue siendo la mejor opción. Si te da desconfianza, usa la de Play. Las dos siguen recibiendo actualizaciones.",
        "Capri es gratis y así seguirá. Solo aceptamos donaciones opcionales.",
        "Escanea el código y descárgame. Gracias por todo, choom.",
    ],
    "en-US": [
        "We did it, choom! Capri is on Google Play.",
        "Thank you for all your love. Really.",
        "Google Play asked us to remove a few things: updating myself, peeking at your notifications, using your phone for you, Termux, and the donate button.",
        "Which one should you get? The APK is still the best option. If you don't trust APKs, use the Play version. Both keep getting updates.",
        "Capri is free, and it always will be. We only take optional donations.",
        "Scan the code and download me. Thanks for everything, choom.",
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
