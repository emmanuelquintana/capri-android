#!/usr/bin/env bash
# Prueba del reloj (CI, wear-test.yml): instala la app del reloj en un emulador Wear OS, la abre y deja una captura
# (wear-main.png) y el logcat (wear-logcat.txt). Falla (exit 1) si la app no queda abierta, si hay un crash de la app
# o si el mosaico (CapriTileService) no está registrado para Wear OS.
pkg=io.github.emmanuelquintana.capri
act=$pkg/io.github.emmanuelquintana.capri.wear.MainActivity
apk=$(ls wear/build/outputs/apk/debug/*.apk 2>/dev/null | head -1)
fail=0

echo "=== Wear OS $(adb shell getprop ro.build.version.release) (API $(adb shell getprop ro.build.version.sdk)), ABIs: $(adb shell getprop ro.product.cpu.abilist)"
if [ -z "$apk" ] || [ ! -f "$apk" ]; then
  echo "no hay APK del reloj (wear/build/outputs/apk/debug/)"
  exit 1
fi

echo "=== 1) instalación"
out=$(adb install -r "$apk" 2>&1); echo "$out" | tail -3
echo "$out" | grep -q Success || fail=1

echo "=== 2) abrir la app y esperar"
# the watch goes back to its face when the screen times out: keep it on while the test looks at the app
# the emulator says it is on a charger: Wear OS 4 then covers everything with its charging clock
adb shell dumpsys battery unplug >/dev/null 2>&1
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
adb shell wm dismiss-keyguard >/dev/null 2>&1
# the app asks for these on first use; Wear OS 4 puts its dialog in front: grant them as someone who already said yes
for perm in RECORD_AUDIO POST_NOTIFICATIONS; do adb shell pm grant $pkg android.permission.$perm >/dev/null 2>&1; done
adb logcat -c
adb shell am start -n $act
sleep 8
# a slow emulator is still on the system's «Starting…» and keeps the system UI in front: ask for the app again (up to 5 times, 20 s apart) until it is the one on screen
for try in 1 2 3 4 5; do
  adb shell dumpsys activity activities | grep -iE "ResumedActivity" | grep -q wear.MainActivity && break
  echo "intento $try: Capri aún no está al frente, se vuelve a abrir"
  sleep 20; adb shell am start -n $act >/dev/null; sleep 6
done
adb exec-out screencap -p > wear-main.png 2>/dev/null
# (1.18) the shot also goes into the log, small, so it can be looked at without downloading the artifact
convert wear-main.png -resize 360x wear-small.png 2>/dev/null || cp wear-main.png wear-small.png
echo "===SHOT wear-main==="; base64 -w0 wear-small.png; echo; echo "===END wear-main==="
# the emulator is slow: the first shot is often still the system's «Starting…»; look again after a while
sleep 30
adb exec-out screencap -p > wear-late.png 2>/dev/null
convert wear-late.png -resize 360x wear-late-small.png 2>/dev/null || cp wear-late.png wear-late-small.png
echo "===SHOT wear-late==="; base64 -w0 wear-late-small.png; echo; echo "===END wear-late==="

echo "=== 3) que la actividad siga en pantalla"
# (in front, not just alive: a stopped one also shows up in the dump) and say what the screen shows if it isn't
adb shell dumpsys activity activities | grep -iE "ResumedActivity" | head -2 | cut -c1-180
if adb shell dumpsys activity activities | grep -iE "ResumedActivity" | grep -q wear.MainActivity; then
  echo "la actividad está abierta y al frente: sí"
else
  echo "la actividad está abierta y al frente: NO (se fue al fondo)"; fail=1
fi

echo "=== 4) crashes de la app"
adb logcat -d > wear-logcat.txt 2>/dev/null
if grep -A3 "FATAL EXCEPTION" wear-logcat.txt | grep -q "$pkg"; then
  echo "HAY UN CRASH de $pkg:"; grep -A6 "FATAL EXCEPTION" wear-logcat.txt | head -30
  fail=1
else
  echo "sin crash de $pkg"
fi

echo "=== 5) el mosaico está registrado para Wear OS"
if adb shell cmd package query-services -a androidx.wear.tiles.action.BIND_TILE_PROVIDER | grep -q CapriTileService; then
  echo "CapriTileService registrado: sí"
else
  echo "CapriTileService registrado: NO"; fail=1
fi

exit $fail
