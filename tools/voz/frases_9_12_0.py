#!/usr/bin/env python3
"""
Frases de Capri 9.12.0: parte de capri-voz-9.11.0 (sus clips se copian tal cual, mismos bytes) y hace dos cosas:
  a) REEMPLAZA los 35 nombres que Whisper no reconoció en 9.11.0 (nombres_9_12_0.py). Mismo id y mismo texto
     («Jorge.»); cambia solo el audio, que se pide a Fish con otra escritura o signos. Para cada nombre se prueban sus
     candidatos en orden (1 intento cada uno, Whisper contra el NOMBRE ORIGINAL, similitud >= 0,6); se queda el primero
     que pasa. Si ninguno pasa, se reintenta una vez el mejor y, si sigue bajo, se queda el mejor y se anota.
  b) AÑADE frases FIJAS nuevas (cmd.n1712-*) del dictado (app/src/main/assets/android/dictate.js, T.es y T.en):
     texto exacto de la app, las que se dicen en voz con show()/panel.say. Verificadas contra 9.1-9.11 (plegado).
Voz de Fish Audio, con Whisper. Reusa tts, to_opus, heard, wav16 y words del generador 9.0.1.

Con --check solo valida las tablas (sin red ni Whisper). En informe.txt se anotan los candidatos, similitudes y el
conteo de caracteres enviados a Fish (incluidos los intentos) para calcular el coste.
"""
import hashlib, json, os, re, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_0_1 as base
import frases_9_11_0 as p911
import nombres_9_11_0 as nom911
import nombres_9_12_0 as nom

VERSION = "9.12.0"
BASE = "capri-voz-9.11.0"
LANGS = ("es-MX", "en-US")
IDX = {"es-MX": 3, "en-US": 4}
LAX_MIN = 0.6
MAX_CHARS = 90
MAX_FIJAS = 40
KB_FRASE, KB_NOMBRE = 18, 6
ENVIADOS = {"chars": 0, "llamadas": 0, "por_idioma": {"es-MX": 0, "en-US": 0}}

# b) frases fijas nuevas: id, emoción, familia, es-MX, en-US. Copiadas de dictate.js (T.es / T.en), claves en el comentario.
FIJAS = [
    ('cmd.n1712-01', 'soft', 'cmd', 'Te escucho. Habla con calma, hago pausas largas. Di «listo» cuando termines.', 'I’m listening. Take your time, I wait through long pauses. Say “done” when you finish.'),  # listen
    ('cmd.n1712-02', 'happy', 'cmd', 'Así quedó tu mensaje. Cámbialo con los botones o dime «más corto», «más formal»…', 'Here’s your message. Change it with the buttons or say “shorter”, “more formal”…'),  # ready
    ('cmd.n1712-03', 'neutral', 'cmd', 'Puliendo tu mensaje…', 'Polishing your message…'),  # working
    ('cmd.n1712-04', 'soft', 'cmd', 'Sin IA no puedo cambiar el tono; te dejé lo que dijiste, ordenado.', 'Without an AI I can’t change the tone; I left what you said, tidied.'),  # noaiTone
    ('cmd.n1712-05', 'neutral', 'cmd', 'Mi IA cambió datos de tu mensaje, así que lo dejé como dijiste, ordenado.', 'My AI changed details of your message, so I left it as you said it, tidied.'),  # rejected
    ('cmd.n1712-06', 'soft', 'cmd', 'No oí nada para dictar. Cuando quieras, di «dicta un mensaje».', 'I didn’t hear anything to dictate. Whenever you want, say “dictate a message”.'),  # empty
    ('cmd.n1712-07', 'neutral', 'cmd', 'La escucha terminó por inactividad. Lo que dijiste sigue aquí.', 'Listening stopped after a while of quiet. What you said is still here.'),  # ended
    ('cmd.n1712-08', 'neutral', 'cmd', 'Quité lo último.', 'I removed the last part.'),  # removed
    ('cmd.n1712-09', 'neutral', 'cmd', 'No hay nada que quitar.', 'There’s nothing to remove.'),  # nothing
    ('cmd.n1712-10', 'happy', 'cmd', 'Empecemos de nuevo. Te escucho.', 'Let’s start over. I’m listening.'),  # again
    ('cmd.n1712-11', 'soft', 'cmd', 'Vale, lo descarté. No guardé nada.', 'Okay, discarded. I kept nothing.'),  # cancelled
    ('cmd.n1712-12', 'neutral', 'cmd', 'Dime a quién: «mándaselo a Ana por WhatsApp».', 'Tell me who: “send it to Ana on WhatsApp”.'),  # sendWho
    ('cmd.n1712-13', 'happy', 'cmd', 'Listo, elige a dónde lo mandas.', 'Done, pick where to send it.'),  # shared
    ('cmd.n1712-14', 'soft', 'cmd', 'Estás en una llamada conmigo: cuélgala y dicta, o escribe el mensaje en el chat.', 'You’re on a call with me: hang up and dictate, or type the message in the chat.'),  # call
    ('cmd.n1712-15', 'neutral', 'cmd', 'Ahí no escribo: parece un campo de contraseña, un banco o un pago.', 'I won’t type there: it looks like a password field, a bank or a payment.'),  # pasteBlocked
    ('cmd.n1712-16', 'sad', 'cmd', 'No pude escribir ahí. Haz clic en el campo donde va el mensaje y pídemelo otra vez.', 'I couldn’t type there. Click the field where the message goes and ask me again.'),  # pasteFail
]
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
FAMILIAS = set(p911.FAMILIAS) | {"hi", "name", "callmode", "cmd"}
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")
NOMBRE_RE = re.compile(r"[a-z0-9_]+")  # de nombres_9_11_0: el id va por slug


def nombre_id(lang, n):
    return f"name.{nom911.slug(n)}.neutral"


def filas_nombres(lang):
    """Los 35 nombres a regrabar de un idioma: (id, texto del manifest «Nombre.», nombre original)."""
    return [(nombre_id(lang, n), f"{n}.", n) for l, n in nom.ORDEN if l == lang]


def filas_fijas(lang):
    i = IDX[lang]
    return [(f"{r[0]}.{r[1]}", r[i], r[2]) for r in FIJAS]


def textos_911(lang):
    """Textos ya grabados en 9.1 a 9.11 (plegados), y los ids."""
    i = IDX[lang]
    plegados = p911.viejos_textos(lang) | {nom911.plain(r[i]) for r in p911.GENERAL if len(r) == 5}
    plegados |= {nom911.plain(r[3]) for r in p911.rows_for(lang)}
    ids = p911.viejas_cids() | {f"{r[0]}.{r[1]}" for r in p911.GENERAL} | {f"{r[0]}.{r[1]}" for r in p911.rows_for(lang)}
    return plegados, ids


def check():
    errores = []
    for lang in LANGS:
        ids911 = {f"{r[0]}.{r[1]}" for r in p911.rows_for(lang)}
        # a) 35 reemplazos: mismos ids que en 9.11.0 y texto igual
        reemplazos = filas_nombres(lang)
        for cid, text, n in reemplazos:
            if cid not in ids911:
                errores.append(f"{lang}: {cid} no existe en 9.11.0")
            if text != f"{n}.":
                errores.append(f"{lang}: texto de {cid} cambia")
            cands = nom.CANDIDATOS.get((lang, n))
            if cands is None:
                errores.append(f"{lang}: sin candidatos para {n}")
                continue
            if not 4 <= len(cands) <= 6: errores.append(f"{lang} {n}: {len(cands)} candidatos (deben ser de 4 a 6)")
            if len(set(cands)) != len(cands): errores.append(f"{lang} {n}: candidatos repetidos")
            for c in cands:
                if len(c) > MAX_CHARS: errores.append(f"{lang} {n}: «{c}» pasa de {MAX_CHARS} caracteres")
                if "{" in c or "}" in c: errores.append(f"{lang} {n}: «{c}» tiene {{}}")
                if EMOJI.search(c): errores.append(f"{lang} {n}: «{c}» tiene emoji")
                if not c.strip(): errores.append(f"{lang} {n}: candidato vacío")
        esperados = 14 if lang == "es-MX" else 21
        if len(reemplazos) != esperados:
            errores.append(f"{lang}: {len(reemplazos)} nombres a regrabar (deben ser {esperados})")
        # b) frases fijas nuevas
        plegados, ids_viejos = textos_911(lang)
        ids = set()
        pl = {}
        for cid, text, fam in filas_fijas(lang):
            if cid in ids: errores.append(f"{lang}: id repetido {cid}")
            if cid in ids_viejos: errores.append(f"{lang}: id ya usado en 9.1 a 9.11: {cid}")
            ids.add(cid)
            if fam not in FAMILIAS: errores.append(f"{cid}: familia desconocida")
            if "{" in text or "}" in text: errores.append(f"{cid} {lang}: tiene {{}}")
            if EMOJI.search(text): errores.append(f"{cid} {lang}: tiene emoji")
            if len(text) > MAX_CHARS: errores.append(f"{cid} {lang}: {len(text)} caracteres (máx {MAX_CHARS})")
            if not text.strip(): errores.append(f"{cid} {lang}: texto vacío")
            p = nom911.plain(text)
            if p in plegados: errores.append(f"{cid} {lang}: texto ya grabado en 9.1 a 9.11: «{text}»")
            if p in pl: errores.append(f"{cid} {lang}: texto repetido en {pl[p]}")
            pl[p] = cid
    for r in FIJAS:
        if r[1] not in EMOCIONES: errores.append(f"{r[0]}: emoción desconocida")
    if len(FIJAS) > MAX_FIJAS: errores.append(f"{len(FIJAS)} frases fijas (máx {MAX_FIJAS})")
    for r in FIJAS:
        if len(r) != 5: errores.append(f"{r[0]}: {len(r)} campos, deben ser 5")
    if errores:
        for e in errores: print("ERROR:", e)
        sys.exit(1)
    print(f"OK: 35 reemplazos de 9.11.0 con 4 a 6 candidatos; {len(FIJAS)} frases fijas nuevas")
    for lang in LANGS:
        nomb = len(filas_nombres(lang))
        fij = len(FIJAS)
        kb = fij * KB_FRASE + nomb * KB_NOMBRE
        print(f"{lang}: {nomb} clips reemplazados + {fij} frases nuevas; peso nuevo aprox {kb} KB sin comprimir")


# ---- generación (Fish Audio + Whisper) ----

def _lev(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def similitud(a, b):
    if not a and not b:
        return 1.0
    return 1 - _lev(a, b) / max(len(a), len(b))


def tts_contado(text, voice, lang):
    """Llama a Fish y cuenta los caracteres enviados (cada intento cuenta)."""
    ENVIADOS["chars"] += len(text)
    ENVIADOS["llamadas"] += 1
    ENVIADOS["por_idioma"][lang] += len(text)
    return base.tts(text, voice, lang)


def probar_nombre(text, lang, original):
    voice = base.VOICES[lang]
    wav = tts_contado(text, voice, lang)
    cand, ms = base.to_opus(wav, trim_start=True)
    got = base.heard(base.wav16(cand), lang)
    score = similitud(" ".join(base.words(original)), " ".join(base.words(got)))
    return {"text": text, "data": cand, "ms": ms, "got": got, "score": score}


def elegir_nombre(lang, original, candidatos, log):
    """Primer candidato con similitud >= 0,6; si ninguno, reintenta el mejor una vez y se queda el mejor."""
    probados = []
    for text in candidatos:
        r = probar_nombre(text, lang, original)
        probados.append(r)
        print(f"  {lang} {original} «{text}»: oyó «{r['got']}» similitud {r['score']:.2f}", flush=True)
        if r["score"] >= LAX_MIN:
            break
    if probados[-1]["score"] < LAX_MIN:
        mejor = max(probados, key=lambda r: r["score"])
        r = probar_nombre(mejor["text"], lang, original)
        probados.append(r)
        print(f"  {lang} {original} reintento «{r['text']}»: oyó «{r['got']}» similitud {r['score']:.2f}", flush=True)
    final = next((r for r in probados if r["score"] >= LAX_MIN), None)
    if final is None:
        final = max(probados, key=lambda r: r["score"])
    resumen = " | ".join(f"«{r['text']}»→«{r['got']}» {r['score']:.2f}" for r in probados)
    if final["score"] >= LAX_MIN:
        nota = f"OK con «{final['text']}» (similitud {final['score']:.2f}, oyó «{final['got']}»)"
    else:
        nota = f"BAJA COINCIDENCIA: se queda «{final['text']}» (similitud {final['score']:.2f}, oyó «{final['got']}»)"
    log.write(f"{lang} {original}: {nota}\n    intentos: {resumen}\n")
    log.flush()
    return final, nota


def tomar_fija(text, lang):
    """Frase fija: como 9.1.0 (hasta 6 intentos, una palabra rara a partir del 3.er intento)."""
    voice = base.VOICES[lang]
    want = base.words(text)
    best = None
    for i in range(6):
        wav = tts_contado(text, voice, lang)
        cand, ms = base.to_opus(wav, trim_start=True)
        got = base.heard(base.wav16(cand), lang)
        miss = [w for w in want if w not in base.words(got)]
        print(f"  {lang} «{text}» intento {i + 1}: «{got}» faltan {miss}", flush=True)
        if best is None or len(miss) < best[0]:
            best = (len(miss), cand, ms, got)
        if not miss or (i >= 2 and len(miss) <= 1):
            break
    nmiss, data, ms, got = best
    return data, ms, got, ("ok" if nmiss == 0 else f"REVISAR: faltan {nmiss} palabra(s), Whisper oyó «{got}»")


def build(lang, src, out, log):
    z = zipfile.ZipFile(src)
    man = json.loads(z.read("manifest.json"))
    new = dict(man)
    new["version"] = VERSION
    new["clips"] = [dict(c) for c in man["clips"]]
    files = {c["asset"]: z.read(c["asset"]) for c in man["clips"]}
    por_id = {c["id"]: c for c in new["clips"]}
    bajos = []
    log.write(f"\n== {lang}: 35 nombres regrabados (candidatos en orden) ==\n")
    for cid, text, original in filas_nombres(lang):
        assert cid in por_id, f"{cid} no está en {BASE}"
        assert por_id[cid]["text"] == text, f"{cid}: el texto del manifest no es «{text}»"
        final, nota = elegir_nombre(lang, original, nom.CANDIDATOS[(lang, original)], log)
        if final["score"] < LAX_MIN:
            bajos.append(f"{lang} {original} ({final['text']}: {final['score']:.2f}, oyó «{final['got']}»)")
        row = por_id[cid]
        row.update({"durationMs": max(1, min(40000, final["ms"])), "bytes": len(final["data"]),
                    "sha256": hashlib.sha256(final["data"]).hexdigest(),
                    "processing": {"version": None, "preset": "OFF", "state": "raw"}})
        files[row["asset"]] = final["data"]
        row["regrabado"] = {"candidato": final["text"], "similitud": round(final["score"], 2)}
    log.write(f"\n== {lang}: frases fijas nuevas ==\n")
    for cid, text, cat in filas_fijas(lang):
        emocion = cid.split(".")[-1]
        event = cid[: -(len(emocion) + 1)]
        data, ms, got, note = tomar_fija(text, lang)
        asset = f"{lang}/{cat}/{cid}.opus"
        files[asset] = data
        new["clips"].append({
            "id": cid, "semanticId": cid, "eventId": event, "appEvent": event, "language": lang, "text": text,
            "emotion": emocion, "eventType": cat, "animationHint": "", "asset": asset, "status": "technical-pass",
            "durationMs": max(1, min(40000, ms)), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "engine": "fish-" + base.MODEL, "profile": f"fish:{base.VOICES[lang]}",
            "processing": {"version": None, "preset": "OFF", "state": "raw"},
            "authorization": "uso privado declarado; distribución pendiente"})
        log.write(f"{lang} {cid}: {note}\n")
        log.flush()
    if bajos:
        log.write(f"\n{lang}: nombres que siguen bajos ({len(bajos)}):\n")
        for b in bajos:
            log.write(f"  - {b}\n")
    path = os.path.join(out, os.path.basename(src))
    with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as o:
        o.writestr("manifest.json", json.dumps(new, ensure_ascii=False, indent=1))
        for c in new["clips"]:
            o.writestr(c["asset"], files[c["asset"]])
    return {"lang": lang, "file": os.path.basename(src), "bytes": os.path.getsize(path),
            "sha256": hashlib.sha256(open(path, "rb").read()).hexdigest(), "clips": len(new["clips"]),
            "nombres_regrabados": len(filas_nombres(lang)), "frases_fijas_nuevas": len(FIJAS),
            "nombres_baja_coincidencia": bajos}


def main():
    if not base.KEY:
        sys.exit("Falta FISH_API_KEY")
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "informe.txt"), "w") as log:
        packs = [build(l, os.path.join(src, f"capri-clips-{l}.zip"), out, log) for l in LANGS]
        log.write("\n== Coste (Fish Audio) ==\n")
        log.write(f"Caracteres enviados a Fish (incluye intentos y reintentos): {ENVIADOS['chars']}\n")
        for l in LANGS:
            log.write(f"  {l}: {ENVIADOS['por_idioma'][l]}\n")
        log.write(f"Peticiones a Fish: {ENVIADOS['llamadas']}\n")
    json.dump(packs, open(os.path.join(out, "packs.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"caracteres_enviados": ENVIADOS["chars"], "peticiones": ENVIADOS["llamadas"]}))
    print(json.dumps(packs, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
    else:
        main()
