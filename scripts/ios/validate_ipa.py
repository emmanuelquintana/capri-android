#!/usr/bin/env python3
"""Valida un IPA de Capri para iPhone y iPad. Solo biblioteca estándar: corre en Linux y macOS.

Uso:
  validate_ipa.py ARCHIVO.ipa             informe JSON en stdout
  validate_ipa.py ARCHIVO.ipa --markdown  tabla en Markdown (para el resumen del job de CI)

Código de salida: 0 si todas las comprobaciones pasan, 1 si alguna falla.
Nunca imprime el contenido de un secreto encontrado, solo el nombre del archivo y el tipo de patrón.
"""
from __future__ import annotations

import argparse
import json
import plistlib
import re
import struct
import sys
import zipfile

PAYLOAD = "Payload/"
APP_DIR = "Payload/Capri.app/"
INFO_PLIST = APP_DIR + "Info.plist"
# Recursos compartidos: el bundle incluye todo app/src/main/assets como carpeta «assets» (folder reference)
REQUIRED_RESOURCES = [
    "assets/capri/assets/capri/anims/anims.json",
    "assets/capri/src/renderer/index.html",
    "assets/android/host.js",
]
REQUIRED_KEYS = [
    "CFBundleIdentifier",
    "CFBundleShortVersionString",
    "CFBundleVersion",
    "MinimumOSVersion",
    "CFBundleExecutable",
]

CPU_TYPE_ARM64 = 0x0100000C
MH_MAGIC_64_LE = b"\xcf\xfa\xed\xfe"  # Mach-O de 64 bits, bytes tal como quedan en disco en little-endian
MH_MAGIC_32_LE = b"\xce\xfa\xed\xfe"  # Mach-O de 32 bits: no es lo que queremos
FAT_MAGIC_BE = b"\xca\xfe\xba\xbe"  # binario universal (fat), cabecera big-endian

SECRET_PATTERNS = {
    "clave tipo sk- (OpenAI/Anthropic)": re.compile(rb"sk-[A-Za-z0-9_\-]{20,}"),
    "clave de acceso AWS (AKIA)": re.compile(rb"AKIA[0-9A-Z]{16}"),
    "clave privada PEM": re.compile(rb"BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY"),
}
# Medios binarios: un PNG o un Ogg tienen cadenas al azar que dan falsos positivos
MEDIA_EXTENSIONS = (
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp3", ".ogg", ".opus", ".wav", ".m4a",
    ".aac", ".ttf", ".otf", ".ttc", ".car", ".mom", ".zip", ".ipa", ".pdf",
)


def unsafe_name(name: str) -> bool:
    """Ruta absoluta, con '..' o con barra invertida: no debe salir del bundle al extraer."""
    parts = name.replace("\\", "/").split("/")
    return name.startswith("/") or "\\" in name or ".." in parts


def macho_arm64_problem(data: bytes):
    """Devuelve None si el binario contiene un slice arm64 de 64 bits; si no, el motivo."""
    if len(data) < 8:
        return "cabecera Mach-O demasiado corta"
    magic = data[:4]
    if magic == MH_MAGIC_64_LE:
        cputype = struct.unpack("<I", data[4:8])[0]
        if cputype == CPU_TYPE_ARM64:
            return None
        return "Mach-O de 64 bits pero no arm64 (cputype 0x%08X)" % cputype
    if magic == MH_MAGIC_32_LE:
        return "Mach-O de 32 bits: el IPA debe ser arm64 de 64 bits"
    if magic == FAT_MAGIC_BE:
        nfat = struct.unpack(">I", data[4:8])[0]
        if nfat == 0 or nfat > 16:
            return "binario universal con un número de arquitecturas no válido (%d)" % nfat
        for i in range(nfat):
            off = 8 + 20 * i
            if off + 4 > len(data):
                return "cabecera universal truncada"
            if struct.unpack(">I", data[off:off + 4])[0] == CPU_TYPE_ARM64:
                return None
        return "binario universal sin slice arm64"
    return "no es un Mach-O (magia %s)" % magic.hex()


def inspect(path: str) -> dict:
    report = {"ipa": path, "ok": False, "problems": [], "info": {}, "checks": {}, "scanned": 0}
    problems = report["problems"]
    checks = report["checks"]

    try:
        zf = zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile) as exc:
        problems.append("no se puede abrir el IPA como ZIP: %s" % exc)
        return report

    with zf:
        names = zf.namelist()
        damaged = zf.testzip()
        checks["zip_integro"] = damaged is None
        if damaged is not None:
            problems.append("entrada dañada en el ZIP: %s" % damaged)

        unsafe = [n for n in names if unsafe_name(n)]
        checks["sin_rutas_peligrosas"] = not unsafe
        if unsafe:
            problems.append("rutas peligrosas (absolutas o con '..'): %s" % ", ".join(unsafe[:5]))

        outside = [n for n in names if not n.startswith(PAYLOAD)]
        checks["todo_dentro_de_Payload"] = not outside
        if outside:
            problems.append("entradas fuera de Payload/: %s" % ", ".join(outside[:5]))

        checks["Info.plist"] = INFO_PLIST in names
        if INFO_PLIST not in names:
            problems.append("falta %s" % INFO_PLIST)
            return report
        try:
            info = plistlib.loads(zf.read(INFO_PLIST))
        except Exception as exc:  # plistlib lanza varios tipos de error
            problems.append("Info.plist no se puede leer: %s" % exc)
            return report

        missing = [k for k in REQUIRED_KEYS if not info.get(k)]
        checks["claves_de_Info.plist"] = not missing
        if missing:
            problems.append("Info.plist sin claves: %s" % ", ".join(missing))
        report["info"] = {k: info.get(k) for k in REQUIRED_KEYS}
        minos = str(info.get("MinimumOSVersion", ""))
        checks["MinimumOSVersion_valida"] = bool(re.fullmatch(r"\d+(\.\d+)*", minos))
        if minos and not checks["MinimumOSVersion_valida"]:
            problems.append("MinimumOSVersion no es una versión: %r" % minos)

        exe_name = str(info.get("CFBundleExecutable", ""))
        exe = APP_DIR + exe_name
        checks["ejecutable_presente"] = bool(exe_name) and exe in names
        if not checks["ejecutable_presente"]:
            problems.append("falta el ejecutable %s" % exe)
        else:
            exe_data = zf.read(exe)
            why = macho_arm64_problem(exe_data)
            checks["ejecutable_arm64"] = why is None
            if why:
                problems.append("ejecutable: %s" % why)

        for res in REQUIRED_RESOURCES:
            key = "recurso " + res
            full = APP_DIR + res
            checks[key] = full in names
            if not checks[key]:
                problems.append("falta el recurso %s" % full)
                continue
            if not res.endswith(".json"):
                continue
            try:
                parsed = json.loads(zf.read(full).decode("utf-8"))
                checks[key + " es JSON"] = isinstance(parsed, (dict, list))
            except (ValueError, UnicodeDecodeError):
                checks[key + " es JSON"] = False
            if not checks[key + " es JSON"]:
                problems.append("%s no es JSON válido" % full)

        # Secretos: se escanea cada archivo de texto o binario que no sea medio
        secret_hits = []
        scanned = 0
        for name in names:
            if name.endswith("/") or name.lower().endswith(MEDIA_EXTENSIONS):
                continue
            data = zf.read(name)
            scanned += 1
            for label, pattern in SECRET_PATTERNS.items():
                if pattern.search(data):
                    secret_hits.append("%s en %s" % (label, name))
        report["scanned"] = scanned
        checks["sin_secretos_obvios"] = not secret_hits
        if secret_hits:
            problems.extend(secret_hits[:10])

    report["ok"] = not problems
    return report


def to_markdown(report: dict) -> str:
    info = report.get("info", {})
    lines = [
        "### Validación del IPA iOS",
        "",
        "| Comprobación | Resultado |",
        "|---|---|",
    ]
    for name, passed in report.get("checks", {}).items():
        lines.append("| %s | %s |" % (name, "ok" if passed else "**FALLA**"))
    lines += [
        "",
        "Identificador: `%s` · versión `%s` (%s) · iOS mínimo %s" % (
            info.get("CFBundleIdentifier"),
            info.get("CFBundleShortVersionString"),
            info.get("CFBundleVersion"),
            info.get("MinimumOSVersion"),
        ),
        "",
        "Resultado global: **%s**" % ("correcto" if report["ok"] else "NO válido"),
    ]
    for p in report["problems"]:
        lines.append("- %s" % p)
    return "\n".join(lines) + "\n"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("ipa", help="ruta al .ipa")
    parser.add_argument("--markdown", action="store_true", help="imprime una tabla en Markdown en vez de JSON")
    args = parser.parse_args(argv)
    report = inspect(args.ipa)
    if args.markdown:
        sys.stdout.write(to_markdown(report))
    else:
        sys.stdout.write(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
