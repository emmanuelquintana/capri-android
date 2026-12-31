#!/usr/bin/env bash
# Capturas del reloj para la ficha de Play: cara de Capri y la segunda página. Se imprimen en el registro (base64, tamaño completo).
pkg=io.github.emmanuelquintana.capri
act=$pkg/io.github.emmanuelquintana.capri.wear.MainActivity
adb install -r wear/build/outputs/apk/debug/*.apk | tail -1
adb shell dumpsys battery unplug >/dev/null 2>&1
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
for perm in RECORD_AUDIO POST_NOTIFICATIONS; do adb shell pm grant $pkg android.permission.$perm >/dev/null 2>&1; done
adb shell wm size
adb shell am start -n $act; sleep 10
for try in 1 2 3 4 5; do
  adb shell dumpsys activity activities | grep -iE "ResumedActivity" | grep -q wear.MainActivity && break
  sleep 20; adb shell am start -n $act >/dev/null; sleep 6
done
sleep 20
shot() { adb exec-out screencap -p > "$1.png"; echo "===SHOT $1==="; base64 -w0 "$1.png"; echo; echo "===END $1==="; }
shot reloj-1-cara
adb shell input swipe 192 300 192 80 300; sleep 3
shot reloj-2-botones
adb shell input swipe 192 300 192 80 300; sleep 3
shot reloj-3-mas
exit 0
