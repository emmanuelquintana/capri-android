#!/usr/bin/env python3
"""Genera distribution/ios/source.json: catálogo de apps de AltStore/SideStore (esquema «versions»)
a partir de un IPA real.

Uso:
  make_source.py --ipa build/ios/Capri-iOS-Sideload.ipa --url URL_REAL --version 1.0.0-alpha.1 \
      [--build N] [--notes-file F] [--existing distribution/ios/source.json] [--source-url URL] \
      [--icon-url URL] [--website URL] [--screenshot-url URL ...] [--date ISO] [--out RUTA]

Reglas:
- Nunca inventa URLs. Sin --url (https) no escribe nada y sale con error.
- El IPA se valida con validate_ipa.py; si no pasa, no se escribe nada.
- --existing conserva el historial: las versiones anteriores siguen en «versions», la nueva va primero
  (AltStore toma el orden del array como «la última»). Una versión repetida se sustituye.
- Los campos sin valor real (--source-url, --icon-url, --website, --screenshot-url) se omiten, no se rellenan.

Campos de nivel de app que se emiten además de «versions» (versión antigua de AltStore, por
compatibilidad): version, versionDate, versionDescription, downloadURL, size. Y «sha256» en cada versión
porque el catálogo del equipo lo pide; los clientes ignoran las claves que no conocen.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate_ipa  # noqa: E402  (mismo directorio)

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_OUT = os.path.join(REPO_ROOT, "distribution", "ios", "source.json")

SOURCE_NAME = "Capri"
SOURCE_IDENTIFIER = "io.github.emmanuelquintana.capri.ios"
SOURCE_SUBTITLE = "Capri para iPhone y iPad, versiones de prueba"
SOURCE_DESCRIPTION = (
    "Capri para iPhone y iPad. Se instala con SideStore o AltStore usando tu propio Apple ID. "
    "Gratis, nunca a la venta (PolyForm Noncommercial 1.0.0)."
)
APP_SUBTITLE = "Tu compañera en el iPhone y el iPad"
APP_DESCRIPTION = (
    "Capri es una compañera de escritorio para iPhone y iPad: anima su personaje, conversa "
    "y responde con voz. Gratis y no comercial."
)
DEVELOPER_NAME = "emmanuelquintana"
CATEGORY = "entertainment"
TINT_COLOR = "E0A040"  # sin «#», como usa el catálogo; decisión provisional del equipo
DEFAULT_NOTES = (
    "Versión de prueba. El IPA se compiló sin firmar; no está probado en dispositivo "
    "hasta que se firme e instale."
)
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$")


def fail(message: str) -> None:
    print("error: " + message, file=sys.stderr)
    sys.exit(1)


def https_url(value: str, flag: str) -> str:
    if not value or not value.startswith("https://") or any(c.isspace() for c in value):
        fail("%s debe ser una URL https real, sin espacios" % flag)
    return value


def load_existing(path: str | None) -> dict:
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict):
        fail("%s no contiene un objeto JSON" % path)
    return data


def build_version_entry(version: str, build: str, date: str, notes: str, url: str,
                        size: int, sha256: str, min_os: str) -> dict:
    return {
        "version": version,
        "buildVersion": build,
        "date": date,
        "localizedDescription": notes,
        "downloadURL": url,
        "size": size,
        "sha256": sha256,
        "minOSVersion": min_os,
    }


def build_app(existing_app: dict, bundle_id: str, entry: dict, icon_url, screenshots) -> dict:
    old_versions = [v for v in existing_app.get("versions", [])
                    if isinstance(v, dict) and v.get("version") != entry["version"]
                    and v.get("downloadURL") != entry["downloadURL"]]
    app = {
        "name": SOURCE_NAME,
        "bundleIdentifier": bundle_id,
        "developerName": DEVELOPER_NAME,
        "subtitle": APP_SUBTITLE,
        "localizedDescription": APP_DESCRIPTION,
        "tintColor": existing_app.get("tintColor", TINT_COLOR),
        "category": CATEGORY,
        "appPermissions": {"entitlements": [], "privacy": {}},
        "versions": [entry] + old_versions,
    }
    if icon_url:
        app["iconURL"] = icon_url
    if screenshots:
        app["screenshots"] = screenshots
    # campos de nivel de app de la versión antigua del formato: reflejan la versión más nueva
    app["version"] = entry["version"]
    app["versionDate"] = entry["date"]
    app["versionDescription"] = entry["localizedDescription"]
    app["downloadURL"] = entry["downloadURL"]
    app["size"] = entry["size"]
    return app


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--ipa", required=True, help="IPA firmado o sin firmar ya compilado")
    p.add_argument("--url", required=True, help="URL real y pública del IPA (el asset publicado)")
    p.add_argument("--version", required=True, help="versión completa, p. ej. 1.0.0 o 1.0.0-alpha.2")
    p.add_argument("--build", help="número de compilación (por defecto CFBundleVersion del IPA)")
    p.add_argument("--notes", help="novedades de esta versión")
    p.add_argument("--notes-file", help="novedades de esta versión, desde un archivo")
    p.add_argument("--existing", help="source.json anterior, para conservar el historial")
    p.add_argument("--source-url", help="URL real donde se publica source.json")
    p.add_argument("--icon-url", help="URL real del icono (PNG)")
    p.add_argument("--website", help="URL real del proyecto")
    p.add_argument("--screenshot-url", action="append", default=[], help="URL real de una captura (repetible)")
    p.add_argument("--date", help="fecha ISO 8601 de la versión (por defecto, ahora en UTC)")
    p.add_argument("--out", default=DEFAULT_OUT, help="archivo de salida")
    args = p.parse_args(argv)

    url = https_url(args.url, "--url")
    if not VERSION_RE.match(args.version):
        fail("--version debe ser X.Y.Z o X.Y.Z-alpha.N / X.Y.Z-beta.N (recibido %r)" % args.version)
    for flag, value in (("--source-url", args.source_url), ("--icon-url", args.icon_url),
                        ("--website", args.website)):
        if value is not None:
            https_url(value, flag)
    for shot in args.screenshot_url:
        https_url(shot, "--screenshot-url")

    report = validate_ipa.inspect(args.ipa)
    if not report["ok"]:
        fail("el IPA no pasa validate_ipa.py: " + "; ".join(report["problems"][:5]))
    info = report["info"]

    build = args.build or str(info["CFBundleVersion"])
    if not re.fullmatch(r"\d+(\.\d+)*", build):
        fail("--build no es un número de compilación válido: %r" % build)

    if args.notes_file:
        with open(args.notes_file, encoding="utf-8") as fh:
            notes = fh.read().strip() or DEFAULT_NOTES
    else:
        notes = (args.notes or "").strip() or DEFAULT_NOTES

    with open(args.ipa, "rb") as fh:
        blob = fh.read()
    size = len(blob)
    sha256 = hashlib.sha256(blob).hexdigest()
    date = args.date or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    entry = build_version_entry(args.version, build, date, notes, url, size, sha256,
                                str(info["MinimumOSVersion"]))

    existing = load_existing(args.existing)
    bundle_id = str(info["CFBundleIdentifier"])
    existing_app = {}
    other_apps = []
    for app in existing.get("apps", []):
        if isinstance(app, dict) and app.get("bundleIdentifier") == bundle_id and not existing_app:
            existing_app = app
        elif isinstance(app, dict):
            other_apps.append(app)

    app = build_app(existing_app, bundle_id, entry, args.icon_url, args.screenshot_url)

    source = {"name": SOURCE_NAME, "identifier": SOURCE_IDENTIFIER, "subtitle": SOURCE_SUBTITLE,
              "description": SOURCE_DESCRIPTION}
    if args.icon_url:
        source["iconURL"] = args.icon_url
    if args.website:
        source["website"] = args.website
    if args.source_url:
        source["sourceURL"] = args.source_url
    source["apps"] = [app] + other_apps
    source["news"] = existing.get("news", [])

    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(source, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    os.replace(tmp, out)
    print("source.json: %s (versión %s, %d bytes, sha256 %s)" % (out, args.version, size, sha256))
    return 0


if __name__ == "__main__":
    sys.exit(main())
