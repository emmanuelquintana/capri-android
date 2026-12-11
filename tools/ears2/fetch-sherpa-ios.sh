#!/usr/bin/env bash
# Baja sherpa-onnx (con onnxruntime) para iOS y deja los xcframeworks en ios/Frameworks.
# Uso: tools/ears2/fetch-sherpa-ios.sh   (desde la raíz del repo)
set -euo pipefail
VERSION="v2.0.3"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEST="$ROOT/ios/Frameworks"
if [ -d "$DEST/sherpa-onnx.xcframework" ] && [ -d "$DEST/onnxruntime.xcframework" ] && [ -d "$DEST/sherpa-headers" ]; then
  echo "sherpa-onnx ya está en $DEST"; exit 0
fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# el nombre exacto del archivo se lee de la lista de la versión (así no depende de adivinarlo)
# (con GH_TOKEN, o GitHub limita las consultas sin cuenta)
if command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
  gh api "repos/k2-fsa/sherpa-onnx/releases/tags/${VERSION}" > "$WORK/rel.json"
else
  curl -fsSL --retry 4 -o "$WORK/rel.json" "https://api.github.com/repos/k2-fsa/sherpa-onnx/releases/tags/${VERSION}"
fi
echo "Archivos de iOS en ${VERSION}:"
grep -o '"browser_download_url": *"[^"]*"' "$WORK/rel.json" | grep -i ios || true
URL="$(grep -o '"browser_download_url": *"[^"]*"' "$WORK/rel.json" | sed 's/.*"\(https[^"]*\)"/\1/' | grep -i 'ios' | grep -iv 'simulator' | grep 'tar.bz2$' | head -n1)"
[ -n "$URL" ] || { echo "No hay archivo de iOS en ${VERSION}"; exit 1; }
echo "Bajando $URL"
curl -fL --retry 4 -o "$WORK/ios.tar.bz2" "$URL"
mkdir "$WORK/x"
tar -xjf "$WORK/ios.tar.bz2" -C "$WORK/x"
SHERPA="$(find "$WORK/x" -type d -name 'sherpa-onnx.xcframework' | head -n1)"
ORT="$(find "$WORK/x" -type d -name 'onnxruntime.xcframework' | head -n1)"
[ -n "$SHERPA" ] && [ -n "$ORT" ] || { echo "No encontré los xcframeworks"; find "$WORK/x" -maxdepth 3; exit 1; }
rm -rf "$DEST"; mkdir -p "$DEST"
cp -R "$SHERPA" "$DEST/"
cp -R "$ORT" "$DEST/"
# cabeceras: sherpa-onnx/c-api/c-api.h
HDR="$(find "$WORK/x" -type f -path '*sherpa-onnx/c-api/c-api.h' | head -n1)"
if [ -z "$HDR" ]; then HDR="$(find "$DEST/sherpa-onnx.xcframework" -type f -path '*sherpa-onnx/c-api/c-api.h' | head -n1)"; fi
[ -n "$HDR" ] || { echo "No encontré c-api.h"; exit 1; }
INC="$(dirname "$(dirname "$(dirname "$HDR")")")"
mkdir -p "$DEST/sherpa-headers"
cp -R "$INC/sherpa-onnx" "$DEST/sherpa-headers/"
echo "Listo:"; ls "$DEST"
