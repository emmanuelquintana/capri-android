#!/usr/bin/env bash
# Instala capri.apk en el emulador (limpio y encima de la última versión publicada), lo abre y dice si Android
# lo acepta y si se cierra solo. Falla (exit 1) si algo de eso falla.
pkg=io.github.emmanuelquintana.capri
fail=0
echo "=== Android $(adb shell getprop ro.build.version.release) (API $(adb shell getprop ro.build.version.sdk)), ABIs: $(adb shell getprop ro.product.cpu.abilist)"

echo "=== 1) instalación limpia"
out=$(adb install capri.apk 2>&1); echo "$out" | tail -3
echo "$out" | grep -q Success || fail=1
adb shell dumpsys package $pkg | grep -E "versionName|primaryCpuAbi" | head -3
adb uninstall $pkg >/dev/null 2>&1

echo "=== 2) como lo instala el teléfono: pm install desde el almacenamiento"
adb push capri.apk /data/local/tmp/capri.apk >/dev/null
out=$(adb shell pm install -r /data/local/tmp/capri.apk 2>&1); echo "$out" | tail -3
echo "$out" | grep -q Success || fail=1
adb uninstall $pkg >/dev/null 2>&1

if [ -f old.apk ]; then
  echo "=== 3) la versión publicada y luego la nueva encima (misma firma)"
  adb install old.apk 2>&1 | tail -1
  out=$(adb install -r capri.apk 2>&1); echo "$out" | tail -3
  echo "$out" | grep -q Success || fail=1
else
  adb install capri.apk >/dev/null 2>&1
fi

echo "=== 4) que abra y siga abierta"
adb logcat -c
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 25
if adb shell pidof $pkg >/dev/null; then echo "abre y sigue abierta: sí"; else echo "abre: NO"; fail=1; fi
adb logcat -d | grep -E "AndroidRuntime: FATAL|UnsatisfiedLink|NoSuchMethodError|NoClassDefFound|SecurityException|ForegroundServiceStart|Process: $pkg" | head -20
adb logcat -d | grep -q "FATAL EXCEPTION" && { echo "HAY UN CRASH"; fail=1; }
adb exec-out screencap -p > "shot-api$(adb shell getprop ro.build.version.sdk | tr -d '\r').png" 2>/dev/null
exit $fail
