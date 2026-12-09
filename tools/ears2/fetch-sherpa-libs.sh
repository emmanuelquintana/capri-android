#!/usr/bin/env bash
# Descarga las librerías nativas (JNI) de sherpa-onnx para Android y las deja en app/src/main/jniLibs/<abi>/.
set -euo pipefail

VERSION="v2.0.3"
URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/${VERSION}/sherpa-onnx-${VERSION}-android.tar.bz2"
ABIS=(arm64-v8a armeabi-v7a x86_64)

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
DEST="$ROOT/app/src/main/jniLibs"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/archive" "$WORK/extracted"

echo "Descargando $URL"
curl -fL --retry 4 -o "$WORK/archive/sherpa.tar.bz2" "$URL"
tar -xjf "$WORK/archive/sherpa.tar.bz2" -C "$WORK/extracted"

# El archivo puede traer jniLibs/<abi>/ en la raíz o dentro de una carpeta: buscamos donde esté.
if [ -z "$(find "$WORK/extracted" -type f -name libsherpa-onnx-jni.so -path '*/jniLibs/arm64-v8a/*' -print -quit)" ]; then
  echo "ERROR: no se encontró libsherpa-onnx-jni.so para arm64-v8a en el archivo $VERSION." >&2
  echo "Contenido extraído (primeros 50 archivos):" >&2
  find "$WORK/extracted" -type f | head -n 50 >&2 || true
  exit 1
fi

copied=0
for abi in "${ABIS[@]}"; do
  mkdir -p "$DEST/$abi"
  while IFS= read -r -d '' so; do
    cp -f "$so" "$DEST/$abi/"
    echo "copiado: $abi/$(basename "$so")"
    copied=$((copied + 1))
  done < <(find "$WORK/extracted" -type f -name '*.so' -path "*/jniLibs/$abi/*" -print0)
done

if [ "$copied" -eq 0 ]; then
  echo "ERROR: no se copió ninguna librería." >&2
  exit 1
fi
echo "Listo: $copied librerías en $DEST"
