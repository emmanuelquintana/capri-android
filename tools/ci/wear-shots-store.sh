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
front() { adb shell dumpsys activity activities | grep -iE "ResumedActivity" | grep -q wear.MainActivity; }
ensure() {  # Capri al frente (el emulador a veces enseña «Starting…» o la carátula): se vuelve a abrir
  for t in 1 2 3 4 5 6; do front && return 0; adb shell input keyevent KEYCODE_WAKEUP; adb shell am start -n $act >/dev/null; sleep 15; done; return 1
}
# take <nombre> <cmd...>: pone la pantalla en el estado y captura; si Capri no sigue al frente, repite (hasta 3 veces)
take() {
  name=$1; shift
  for n in 1 2 3; do
    ensure
    sleep 8; adb shell am start -n $act >/dev/null; sleep 6     # que el aviso de «sin celular» ya haya pasado
    "$@"
    sleep 2
    if front; then shot $name; return; fi
    echo "intento $n de $name: Capri no estaba al frente"
  done
  shot $name
}
st() { demo --es s "$@"; }
run() {  # $1 idioma, $2 respuesta 1, $3 respuesta 2
  lang=$1
  adb shell cmd locale set-app-locales $pkg --locales $lang; echo "idioma $lang: $?"
  adb shell am force-stop $pkg
  adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; echo "--- límites de la música"; adb shell cat /sdcard/u.xml | grep -oE "content-desc=\"[^\"]*\"[^>]*bounds=\"[^\"]*\"" | head -8
  for y in 0 120; do take $lang-6-lista-y$y bash -c "$(declare -f demo st); D=$D pkg=$pkg; st ready; st scroll --ei y $y"; done
  for e in 60 100 140; do take $lang-7-musica-e$e bash -c "$(declare -f demo st); D=$D pkg=$pkg; st ready; st scroll --ei end $e"; done
}
run es "Hoy tienes dentista a las 5 y la entrega del proyecto es mañana." "¡Listo! Te acompaño con música tranquila mientras estudias."
run en-US "You have the dentist at 5 today, and the project is due tomorrow." "Done! I will keep you company with calm music while you study."
exit 0
# (ajuste fino de la posición de la respuesta)
# (botones de música más chicos y espacio arriba/abajo en la lista)
# (botones de 38 dp: la pantalla de 384 px mide 192 dp)
# [paquete]
