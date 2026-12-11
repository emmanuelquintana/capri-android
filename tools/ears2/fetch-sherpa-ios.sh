#!/usr/bin/env bash
# Baja sherpa-onnx para iOS (xcframework (onnxruntime incluido)) y lo deja en ios/Frameworks, con las cabeceras en ios/Frameworks/sherpa-headers.
# Uso: tools/ears2/fetch-sherpa-ios.sh   (desde la raíz del repo)
set -euo pipefail
VERSION="v2.0.3"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEST="$ROOT/ios/Frameworks"
if [ -d "$DEST/sherpa-onnx.xcframework" ] && [ -d "$DEST/sherpa-headers/sherpa-onnx" ]; then
  echo "sherpa-onnx ya está en $DEST"; exit 0
fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
api() {
  if command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then gh api "$1"; else curl -fsSL --retry 4 "https://api.github.com/$1"; fi
}
# los xcframework de iOS están en la versión «xcframework» de sherpa-onnx, uno por versión
api "repos/k2-fsa/sherpa-onnx/releases/tags/xcframework" > "$WORK/rel.json"
ALL="$(grep -o '"browser_download_url": *"[^"]*"' "$WORK/rel.json" | sed 's/.*"\(https[^"]*\)"/\1/' | grep -- '-ios-shared-onnxruntime-static.xcframework.zip$' || true)"
echo "Disponibles:"; echo "$ALL" | sed 's/.*\///' | tail -n 5
URL="$(echo "$ALL" | grep -- "sherpa-onnx-${VERSION}-ios-shared-onnxruntime-static" | head -n1 || true)"
if [ -z "$URL" ]; then URL="$(echo "$ALL" | sort -V | tail -n1)"; fi
[ -n "$URL" ] || { echo "No hay xcframework (onnxruntime incluido) de iOS"; exit 1; }
echo "Bajando $URL"
curl -fL --retry 4 -o "$WORK/x.zip" "$URL"
mkdir "$WORK/x"
unzip -q "$WORK/x.zip" -d "$WORK/x"
FW="$(find "$WORK/x" -type d -name '*.xcframework' | head -n1)"
[ -n "$FW" ] || { echo "No encontré el xcframework"; find "$WORK/x" -maxdepth 3; exit 1; }
rm -rf "$DEST"; mkdir -p "$DEST"
cp -R "$FW" "$DEST/sherpa-onnx.xcframework"
HDR="$(find "$DEST/sherpa-onnx.xcframework" -type f -path '*sherpa-onnx/c-api/c-api.h' | head -n1 || true)"
[ -n "$HDR" ] || HDR="$(find "$WORK/x" -type f -path '*sherpa-onnx/c-api/c-api.h' | head -n1 || true)"
[ -n "$HDR" ] || { echo "No encontré c-api.h"; find "$DEST" -maxdepth 4; exit 1; }
INC="$(dirname "$(dirname "$(dirname "$HDR")")")"
mkdir -p "$DEST/sherpa-headers"
cp -R "$INC/sherpa-onnx" "$DEST/sherpa-headers/"
echo "Listo:"; find "$DEST" -maxdepth 3 | head -n 30
