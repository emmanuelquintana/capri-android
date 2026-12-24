#!/usr/bin/env python3
"""Imprime en el registro las capturas exportadas de un .xcresult (xcresulttool export attachments).

Uso: python3 scripts/ios/print_shots.py CARPETA_DE_EXPORTACION

Cada captura sale así, igual que tools/ci/ui-shots.sh de Android:
  ===SHOT nombre===
  base64 (líneas de 76 columnas)
  ===END nombre===

El nombre es el que le puso el test (XCTAttachment.name, p. ej. «01-chat»). Nunca falla: si no hay manifiesto o no hay
capturas, lo dice y termina bien, para que el paso del CI no tumbe el trabajo.
"""
import base64
import json
import os
import re
import sys

# xcresulttool añade al nombre «_<n>_<UUID>» (y la extensión): se quita para quedarse con el nombre del test
SUFFIX = re.compile(r"_\d+_[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}")
IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg")


def find_entries(node):
    """Recorre el manifiesto (lista o diccionario, según la versión de Xcode) y devuelve cada adjunto con un archivo."""
    if isinstance(node, dict):
        if "exportedFileName" in node:
            yield node
        for value in node.values():
            yield from find_entries(value)
    elif isinstance(node, list):
        for value in node:
            yield from find_entries(value)


def shot_name(entry):
    """El nombre de la captura: el que puso el test, sin el sufijo de xcresulttool ni la extensión."""
    raw = entry.get("suggestedHumanReadableName") or entry.get("exportedFileName") or "captura"
    match = SUFFIX.search(raw)
    base = raw[: match.start()] if match else raw
    return os.path.splitext(base)[0] or "captura"


def main():
    if len(sys.argv) != 2:
        print("Uso: print_shots.py CARPETA_DE_EXPORTACION")
        return 0
    folder = sys.argv[1]
    manifest_path = os.path.join(folder, "manifest.json")

    shots = []
    try:
        with open(manifest_path, encoding="utf-8") as handle:
            manifest = json.load(handle)
    except (OSError, ValueError) as error:
        print(f"Sin manifiesto de capturas ({manifest_path}): {error}")
        return 0

    seen = set()
    for entry in find_entries(manifest):
        file_name = entry.get("exportedFileName", "")
        if not file_name.lower().endswith(IMAGE_EXTENSIONS):
            continue
        path = os.path.join(folder, file_name)
        if not os.path.isfile(path) or path in seen:
            continue
        seen.add(path)
        shots.append((shot_name(entry), path))

    if not shots:
        print("No hay capturas en el manifiesto.")
        return 0

    shots.sort()
    for name, path in shots:
        with open(path, "rb") as handle:
            data = base64.b64encode(handle.read()).decode("ascii")
        print(f"===SHOT {name}===")
        for start in range(0, len(data), 76):
            print(data[start:start + 76])
        print(f"===END {name}===")
    print(f"{len(shots)} capturas impresas.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
