#!/usr/bin/env bash
# Capturas del reloj para la ficha de Play (solo APK de depuración, con el gancho de demostración de src/debug):
# estados reales de la app sin teléfono. es y en. Se imprimen en el registro (base64, tamaño completo).
pkg=io.github.emmanuelquintana.capri
act=$pkg/io.github.emmanuelquintana.capri.wear.MainActivity
D=io.github.emmanuelquintana.capri.wear.DEMO
adb install -r wear/build/outputs/apk/debug/*.apk | tail -1
adb shell dumpsys battery unplug >/dev/null 2>&1
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
for perm in RECORD_AUDIO POST_NOTIFICATIONS; do adb shell pm grant $pkg android.permission.$perm >/dev/null 2>&1; done
shot() { adb exec-out screencap -p > "$1.png"; echo "===SHOT $1==="; base64 -w0 "$1.png"; echo; echo "===END $1==="; }
demo() { adb shell am broadcast -a $D -p $pkg "$@" >/dev/null; sleep 2; }
run() {  # $1 idioma, $2 texto de la respuesta 1, $3 texto de la respuesta 2
  lang=$1
  adb shell cmd locale set-app-locales $pkg --locales $lang; echo "idioma $lang: $?"
  adb shell am force-stop $pkg
  adb shell am start -n $act; sleep 25   # el aviso de «sin celular» ya llegó
  demo --es s ready;               shot $lang-1-lista
  demo --es s listening;           shot $lang-2-escuchando
  demo --es s thinking;            shot $lang-3-pensando
  demo --es s reply --es face smug --es text "$2";  demo --es s scroll --ei abs 230; shot $lang-4-respuesta
  demo --es s reply --es face laugh --es text "$3"; demo --es s scroll --ei abs 230; shot $lang-5-respuesta-risa
  demo --es s ready; for y in 480 600 720 840 960 1080; do demo --es s scroll --ei abs $y; shot $lang-6-scroll$y; done
}
run es "Hoy tienes dentista a las 5 y la entrega del proyecto es mañana." "¡Listo! Te acompaño con música tranquila mientras estudias."
run en-US "You have the dentist at 5 today, and the project is due tomorrow." "Done! I'll keep you company with some calm music while you study."
exit 0
