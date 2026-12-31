#!/usr/bin/env python3
"""
Aplica los datos del paquete de voz 9.6.0 a CapriVoice.kt, DESPUÉS de que Emma lance el flujo «Frases de voz 9.6.0».

Uso: python3 tools/voz/aplicar_9_6_0.py <packs.json>
(packs.json está en los adjuntos del release capri-voz-9.6.0 o en el artefacto «frases-9.6.0»).
Cambia, para es-MX y en-US, el tamaño, el SHA-256 y el número de frases, la versión «9.5.0» -> «9.6.0» y el canal.
"""
import json, re, sys

KT = "app/src/main/java/io/github/emmanuelquintana/capri/CapriVoice.kt"
packs = {p["lang"]: p for p in json.load(open(sys.argv[1]))}
src = open(KT, encoding="utf-8").read()
for lang in ("es-MX", "en-US"):
    p = packs[lang]
    pat = re.compile(r'(Pack\("%s", "[^"]+", "[^"]+", )[\d_]+(,\s*\n\s*)"[0-9a-f]{64}", \d+, "9\.\d\.\d"\)' % lang)
    new, n = pat.subn(lambda m: '%s%s%s"%s", %d, "9.6.0")' % (m.group(1), format(p["bytes"], "_"), m.group(2), p["sha256"], p["clips"]), src)
    if n != 1:
        sys.exit("No encontré el Pack de %s en %s" % (lang, KT))
    src = new
src, n = re.subn(r"releases/download/capri-voz-9\.\d\.\d\"", 'releases/download/capri-voz-9.6.0"', src)
if n != 1:
    sys.exit("No encontré el canal en %s" % KT)
open(KT, "w", encoding="utf-8").write(src)
print("Listo: CapriVoice.kt apunta a capri-voz-9.6.0. Revisa el diff y haz el commit.")
