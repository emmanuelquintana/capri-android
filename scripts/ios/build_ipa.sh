#!/usr/bin/env bash
# Empaqueta el Capri.app de un .xcarchive como IPA sin firmar: Payload/Capri.app dentro de un ZIP.
# La firma la pone SideStore/AltStore con el Apple ID del usuario; aquí no hay certificados.
#
# Uso: scripts/ios/build_ipa.sh RUTA/Capri.xcarchive [CARPETA_SALIDA]
# Deja en CARPETA_SALIDA (por defecto build/ios): Capri-iOS-Sideload.ipa y Capri-iOS-Sideload.ipa.sha256
set -euo pipefail

ARCHIVE="${1:?uso: build_ipa.sh RUTA/Capri.xcarchive [CARPETA_SALIDA]}"
OUT_DIR="${2:-build/ios}"
NAME="Capri-iOS-Sideload"

APP="$ARCHIVE/Products/Applications/Capri.app"
if [ ! -d "$APP" ]; then
  echo "error: no hay $APP (¿el archivo se generó con -scheme Capri-Sideload?)" >&2
  exit 1
fi

ARCHIVE="$(cd "$ARCHIVE" && pwd)"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir "$STAGE/Payload"
cp -R "$APP" "$STAGE/Payload/Capri.app"

# zip añade a un ZIP existente: se borra antes para que el IPA sea solo esta compilación
rm -f "$OUT_DIR/$NAME.ipa" "$OUT_DIR/$NAME.ipa.sha256"
(cd "$STAGE" && zip -qry "$OUT_DIR/$NAME.ipa" Payload)
(cd "$OUT_DIR" && shasum -a 256 "$NAME.ipa" > "$NAME.ipa.sha256")

echo "IPA: $OUT_DIR/$NAME.ipa ($(wc -c < "$OUT_DIR/$NAME.ipa") bytes)"
cat "$OUT_DIR/$NAME.ipa.sha256"
