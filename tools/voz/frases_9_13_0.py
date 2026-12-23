#!/usr/bin/env python3
"""
Frases de Capri 9.13.0: parte de capri-voz-9.12.0 (sus clips se copian tal cual, mismos bytes) y hace tres cosas:
  a) REGRABA los 18 nombres que siguen dudosos tras 9.12.0 (nombres_9_13_0.py): 7 es-MX y 11 en-US. Mismo id y mismo
     texto («Kike.»); cambia solo el audio, que se pide a Fish con otra escritura o signos. Cada nombre prueba sus 8 a 10
     candidatos en orden (1 intento cada uno, Whisper contra el NOMBRE ORIGINAL, similitud >= 0,6); se queda el primero
     que pasa. Si ninguno pasa, se reintenta una vez el mejor y, si sigue bajo, se queda el mejor y se anota.
  b) AÑADE frases FIJAS que hoy suenan con la voz del sistema (family «say», ids say.n1713-*): las que la app dice con
     voice:say y que NO están grabadas en el idioma (listen.js, sleep.js, callmode-core.js). Cuando ya existe el texto en
     un idioma, la fila no lleva ese idioma (es None). Verificadas contra 9.1–9.12 (plegado) y contra recorded-*.txt.
  c) ROTACIÓN DE CLAVES: el generador reparte las peticiones entre FISH_API_KEY (clave 1) y FISH_API_KEY_2 (clave 2)
     (frases_9_0_1.tts). Una clave sin saldo se da por muerta y sigue la otra. --keys-check prueba cada clave con una
     petición mínima («Hola.») y no genera nada.

Con --check solo valida las tablas (sin red ni Whisper). Con --keys-check hace una petición por clave. En informe.txt
se anotan los candidatos, similitudes, peticiones y caracteres por clave (clave 1 / clave 2), y el coste total.
"""
import hashlib, json, os, re, sys, urllib.error, urllib.request, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frases_9_0_1 as base
import frases_9_11_0 as p911
import frases_9_12_0 as p912
import nombres_9_11_0 as nom911
import nombres_9_12_0 as nom912
import nombres_9_13_0 as nom

VERSION = "9.13.0"
BASE = "capri-voz-9.12.0"
LANGS = ("es-MX", "en-US")
IDX = {"es-MX": 3, "en-US": 4}
LAX_MIN = 0.6
MAX_CHARS = 90
MAX_FIJAS = 110  # tope de frases fijas nuevas por idioma (filas de FIJAS)
KB_FRASE, KB_NOMBRE = 18, 6
ENVIADOS = {"chars": 0, "llamadas": 0, "por_idioma": {"es-MX": 0, "en-US": 0}}
NOMBRES_ESPERADOS = {"es-MX": 7, "en-US": 11}

# b) frases fijas nuevas: (id, emoción, familia, es-MX o None, en-US). Textos copiados de la app (archivo en el comentario);
# None = ese idioma ya está grabado en 9.1–9.12, solo se graba el otro.
FIJAS = [
    # listen.js WORDS (es/en): palabras de la escucha por voz. Ninguna estaba grabada en ningún idioma
    ('say.n1713-01', 'neutral', 'say', '¿Sí?', 'Yes?'),  # listen.js WORDS.yes
    ('say.n1713-02', 'soft', 'say', 'Dime.', 'Go on.'),  # listen.js WORDS.yes
    ('say.n1713-03', 'happy', 'say', '¡Ahí va!', 'Here goes!'),  # listen.js WORDS.moves
    # listen.js RINGER_SAY (es/en): el timbre por voz (vibración o sonido normal)
    ('say.n1713-04', 'neutral', 'say', 'Sonido normal otra vez.', 'Normal sound again.'),  # RINGER_SAY.normal
    ('say.n1713-05', 'sad', 'say', 'No pude cambiarlo.', 'I couldn’t change it.'),  # RINGER_SAY.fail
    ('say.n1713-06', 'happy', 'say', 'Listo, en vibración.', 'Done, on vibrate.'),  # RINGER_SAY.vibrate
    # PC (web/desktop/words-lock.js:4-5, LOCK_LINE): lo que dice con la app bloqueada (listen.js → answer, con voz)
    ('say.n1713-07', 'soft', 'say', 'Estoy bloqueada. Abre la app y escribe tu código para desbloquearme.', 'I\'m locked. Open the app and type your code to unlock me.'),  # words-lock.js LOCK_LINE
    # PC (web/desktop/host.js:2348, voiceTest sin clip): «probar mi voz» cuando no hay frase grabada para la prueba
    ('say.n1713-08', 'happy', 'say', 'Esta es mi voz, aquí en tu computadora.', 'This is my voice, right here on your computer.'),  # host.js voiceTest (voice:say kind answer)
]
EMOCIONES = {"playful", "happy", "soft", "surprised", "angry", "neutral", "scared", "sad", "bored"}
FAMILIAS = set(p911.FAMILIAS) | {"hi", "name", "callmode", "cmd", "say"}
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]")


def nombre_id(lang, n):
    return f"name.{nom911.slug(n)}.neutral"


def filas_nombres(lang):
    """Los 18 nombres a regrabar de un idioma: (id, texto del manifest «Nombre.», nombre original)."""
    return [(nombre_id(lang, n), f"{n}.", n) for l, n in nom.ORDEN if l == lang]


def filas_fijas(lang):
    """Frases fijas nuevas de un idioma (sin las que ese idioma ya tiene grabadas: texto None)."""
    i = IDX[lang]
    return [(f"{r[0]}.{r[1]}", r[i], r[2]) for r in FIJAS if r[i] is not None]


def textos_previos(lang):
    """Textos ya grabados en 9.1 a 9.12 (plegados) y los ids usados."""
    i = IDX[lang]
    plegados = p911.viejos_textos(lang) | {nom911.plain(r[i]) for r in p911.GENERAL if len(r) == 5}
    plegados |= {nom911.plain(r[3]) for r in p911.rows_for(lang)}
    plegados |= {nom911.plain(r[i]) for r in p912.FIJAS if r[i] is not None}
    ids = p911.viejas_cids() | {f"{r[0]}.{r[1]}" for r in p911.GENERAL} | {f"{r[0]}.{r[1]}" for r in p911.rows_for(lang)}
    ids |= {f"{r[0]}.{r[1]}" for r in p912.FIJAS}
    return plegados, ids


def check():
    errores = []
    for lang in LANGS:
        ids911 = {f"{r[0]}.{r[1]}" for r in p911.rows_for(lang)}
        # a) 18 nombres: mismos ids que en 9.11.0, texto igual, 8 a 10 candidatos nuevos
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
            if not 8 <= len(cands) <= 10: errores.append(f"{lang} {n}: {len(cands)} candidatos (deben ser de 8 a 10)")
            if len(set(cands)) != len(cands): errores.append(f"{lang} {n}: candidatos repetidos")
            viejos = set(nom912.CANDIDATOS.get((lang, n), []))
            for c in cands:
                if c in viejos: errores.append(f"{lang} {n}: «{c}» ya se probó en 9.12.0")
                if len(c) > MAX_CHARS: errores.append(f"{lang} {n}: «{c}» pasa de {MAX_CHARS} caracteres")
                if "{" in c or "}" in c: errores.append(f"{lang} {n}: «{c}» tiene {{}}")
                if EMOJI.search(c): errores.append(f"{lang} {n}: «{c}» tiene emoji")
                if not c.strip(): errores.append(f"{lang} {n}: candidato vacío")
        if len(reemplazos) != NOMBRES_ESPERADOS[lang]:
            errores.append(f"{lang}: {len(reemplazos)} nombres a regrabar (deben ser {NOMBRES_ESPERADOS[lang]})")
        # b) frases fijas nuevas
        plegados, ids_viejos = textos_previos(lang)
        ids, pl = set(), {}
        for cid, text, fam in filas_fijas(lang):
            if cid in ids: errores.append(f"{lang}: id repetido {cid}")
            if cid in ids_viejos: errores.append(f"{lang}: id ya usado en 9.1 a 9.12: {cid}")
            ids.add(cid)
            if fam not in FAMILIAS: errores.append(f"{cid}: familia desconocida")
            if "{" in text or "}" in text: errores.append(f"{cid} {lang}: tiene {{}}")
            if EMOJI.search(text): errores.append(f"{cid} {lang}: tiene emoji")
            if len(text) > MAX_CHARS: errores.append(f"{cid} {lang}: {len(text)} caracteres (máx {MAX_CHARS})")
            if not text.strip(): errores.append(f"{cid} {lang}: texto vacío")
            p = nom911.plain(text)
            if p in plegados: errores.append(f"{cid} {lang}: texto ya grabado en 9.1 a 9.12: «{text}»")
            if p in pl: errores.append(f"{cid} {lang}: texto repetido en {pl[p]}")
            pl[p] = cid
    for r in FIJAS:
        if r[1] not in EMOCIONES: errores.append(f"{r[0]}: emoción desconocida")
        if len(r) != 5: errores.append(f"{r[0]}: {len(r)} campos, deben ser 5")
    if len(FIJAS) > MAX_FIJAS: errores.append(f"{len(FIJAS)} frases fijas (máx {MAX_FIJAS})")
    if len({r[0] for r in FIJAS}) != len(FIJAS): errores.append("ids de frases fijas repetidos")
    if errores:
        for e in errores: print("ERROR:", e)
        sys.exit(1)
    n_es, n_en = len(filas_fijas("es-MX")), len(filas_fijas("en-US"))
    print(f"OK: 18 nombres (7 es-MX, 11 en-US) con 8 a 10 candidatos nuevos; frases fijas nuevas: es-MX {n_es}, en-US {n_en}")
    for lang in LANGS:
        nomb = len(filas_nombres(lang))
        fij = len(filas_fijas(lang))
        kb = fij * KB_FRASE + nomb * KB_NOMBRE
        print(f"{lang}: {nomb} clips de nombre regrabados + {fij} frases nuevas; peso nuevo aprox {kb} KB sin comprimir")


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
    """Llama a Fish y cuenta los caracteres enviados (cada intento cuenta). Las claves se reparten en base.tts."""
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
    log.write(f"\n== {lang}: {len(filas_nombres(lang))} nombres regrabados (candidatos en orden) ==\n")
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
            "nombres_regrabados": len(filas_nombres(lang)), "frases_fijas_nuevas": len(filas_fijas(lang)),
            "nombres_baja_coincidencia": bajos}


def informe_coste(log):
    log.write("\n== Coste (Fish Audio) ==\n")
    log.write(f"Caracteres enviados a Fish (incluye intentos y reintentos): {ENVIADOS['chars']}\n")
    for l in LANGS:
        log.write(f"  {l}: {ENVIADOS['por_idioma'][l]}\n")
    log.write(f"Peticiones a Fish: {ENVIADOS['llamadas']}\n")
    log.write("Por clave (clave 1 / clave 2; un mismo intento cuenta en la clave que se usó):\n")
    for e in base.ETIQUETAS:
        log.write(f"  {e}: {base.PETICIONES[e]} peticiones, {base.CARACTERES[e]} caracteres\n")
    if base._MUERTAS:
        log.write("Claves dadas por muertas durante el trabajo: " +
                  ", ".join(base.ETIQUETAS[i] for i in sorted(base._MUERTAS)) + "\n")


def main():
    if not base.KEYS:
        sys.exit("Faltan FISH_API_KEY y/o FISH_API_KEY_2")
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "informe.txt"), "w") as log:
        packs = [build(l, os.path.join(src, f"capri-clips-{l}.zip"), out, log) for l in LANGS]
        informe_coste(log)
    json.dump(packs, open(os.path.join(out, "packs.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"caracteres_enviados": ENVIADOS["chars"], "peticiones": ENVIADOS["llamadas"],
                      "por_clave": {e: base.PETICIONES[e] for e in base.ETIQUETAS}}))
    print(json.dumps(packs, indent=1, ensure_ascii=False))


def keys_check():
    """Una petición mínima por clave («Hola.»). Sale con 0 si al menos una clave responde; no genera nada más."""
    if not base.KEYS:
        print("Faltan FISH_API_KEY y/o FISH_API_KEY_2")
        return 1
    ok = 0
    for i, etiqueta in enumerate(base.ETIQUETAS):
        body = json.dumps({"text": "Hola.", "reference_id": base.VOICES["es-MX"], "format": "wav",
                           "sample_rate": 44100, "latency": "normal", "normalize": True,
                           "language": "es-MX"}).encode()
        req = urllib.request.Request(base.API, data=body, method="POST", headers={
            "Authorization": f"Bearer {base.KEYS[i]}", "Content-Type": "application/json", "model": base.MODEL,
            "User-Agent": "Capri-voz"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                code, n = r.status, len(r.read())
            if code == 200 and n > 0:
                print(f"{etiqueta}: ok (HTTP 200)")
                ok += 1
            else:
                print(f"{etiqueta}: falla (HTTP {code})")
        except urllib.error.HTTPError as e:
            print(f"{etiqueta}: falla (HTTP {e.code})")
        except Exception as e:
            print(f"{etiqueta}: falla (sin respuesta: {type(e).__name__})")
    return 0 if ok else 1


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
    elif "--keys-check" in sys.argv:
        sys.exit(keys_check())
    else:
        main()
