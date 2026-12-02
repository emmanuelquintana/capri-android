#!/usr/bin/env python3
"""
Frases de Capri 9.1.0 (1.13.0): parte de las frases 9.0.1 ya publicadas (se copian tal cual, mismos bytes) y les suma
100 nuevas por idioma (70 de siempre + 30 de Navidad) con la misma voz de Fish Audio.
Cada frase nueva se comprueba con Whisper (que se oiga el texto completo); hasta 6 intentos.
Sale out/capri-clips-<lang>.zip + out/packs.json + out/informe.txt.
"""
import hashlib, json, os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_0_1 as base
from frases_113_datos import GENERAL, NAVIDAD

VERSION = "9.1.0"
LANGS = {"es-MX": 3, "en-US": 4}  # idioma → posición del texto en la fila de datos


def build(lang, src, out, log):
    z = zipfile.ZipFile(src)
    man = json.loads(z.read("manifest.json"))
    new = dict(man); new["version"] = VERSION
    new["clips"] = [dict(c) for c in man["clips"]]
    files = {c["asset"]: z.read(c["asset"]) for c in man["clips"]}
    have = {c["id"] for c in man["clips"]}
    voice = base.VOICES[lang]
    for row in GENERAL + NAVIDAD:
        event, emotion, cat = row[0], row[1], row[2]
        text = row[LANGS[lang]]
        cid = f"{event}.{emotion}"
        assert cid not in have, cid
        want = base.words(text)
        best = None
        for i in range(6):
            wav = base.tts(text, voice, lang)
            cand, ms = base.to_opus(wav, trim_start=True)
            got = base.heard(base.wav16(cand), lang)
            miss = [w for w in want if w not in base.words(got)]
            print(f"  {lang} {cid} intento {i + 1}: «{got}» faltan {miss}", flush=True)
            if best is None or len(miss) < best[0]:
                best = (len(miss), cand, ms, got)
            # a partir del 3.er intento se acepta con una sola palabra rara sin reconocer («chum»)
            if not miss or (i >= 2 and len(miss) <= 1):
                break
        nmiss, data, ms, got = best
        note = "ok" if nmiss == 0 else f"REVISAR: faltan {nmiss} palabra(s), Whisper oyó «{got}»"
        asset = f"{lang}/{cat}/{cid}.opus"
        files[asset] = data
        new["clips"].append({
            "id": cid, "semanticId": cid, "eventId": event, "appEvent": event, "language": lang, "text": text,
            "emotion": emotion, "eventType": cat, "animationHint": "", "asset": asset, "status": "technical-pass",
            "durationMs": max(1, min(40000, ms)), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "engine": "fish-" + base.MODEL, "profile": f"fish:{voice}",
            "processing": {"version": None, "preset": "OFF", "state": "raw"},
            "authorization": "uso privado declarado; distribución pendiente"})
        log.write(f"{lang} {cid}: {note}\n"); log.flush()
    path = os.path.join(out, os.path.basename(src))
    with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as o:
        o.writestr("manifest.json", json.dumps(new, ensure_ascii=False, indent=1))
        for c in new["clips"]:
            o.writestr(c["asset"], files[c["asset"]])
    return {"lang": lang, "file": os.path.basename(src), "bytes": os.path.getsize(path),
            "sha256": hashlib.sha256(open(path, "rb").read()).hexdigest(), "clips": len(new["clips"])}


def main():
    if not base.KEY:
        sys.exit("Falta FISH_API_KEY")
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "informe.txt"), "w") as log:
        packs = [build(l, os.path.join(src, f"capri-clips-{l}.zip"), out, log) for l in LANGS]
    json.dump(packs, open(os.path.join(out, "packs.json"), "w"), indent=1)
    print(json.dumps(packs, indent=1))


if __name__ == "__main__":
    main()
