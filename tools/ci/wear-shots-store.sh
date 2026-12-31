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
  take $lang-1-lista       st ready
  take $lang-2-escuchando  st listening
  take $lang-3-pensando    st thinking
  take $lang-4-respuesta   bash -c "$(declare -f demo st); D=$D pkg=$pkg; st reply --es face smug --es text \"$2\"; st scroll --ei abs 230"
  take $lang-5-respuesta-risa bash -c "$(declare -f demo st); D=$D pkg=$pkg; st reply --es face laugh --es text \"$3\"; st scroll --ei abs 230"
  for y in 480 600 720 840 960 1080; do take $lang-6-scroll$y bash -c "$(declare -f demo st); D=$D pkg=$pkg; st ready; st scroll --ei abs $y"; done
}
run es "Hoy tienes dentista a las 5 y la entrega del proyecto es mañana." "¡Listo! Te acompaño con música tranquila mientras estudias."
run en-US "You have the dentist at 5 today, and the project is due tomorrow." "Done! I'll keep you company with some calm music while you study."
exit 0
