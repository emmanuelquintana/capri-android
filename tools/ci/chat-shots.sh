#!/usr/bin/env bash
# (1.17) Solo las capturas del chat: cabecera con el botón de llamada, alemán en pantalla chica, Capri sentada junto a
# la línea de escribir, «Sin Capri en el chat» encendido y tras cerrar y abrir la app. Rápido: no recorre toda la app.
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-app/build/outputs/apk/github/debug/app-github-debug.apk}
mkdir -p shots
adb install -r "$APK" >/dev/null
adb shell settings put global window_animation_scale 1
adb shell settings put global hide_error_dialogs 1 # el aviso «no responde» del emulador tapaba las capturas
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell cmd locale set-app-locales $PKG --locales es-ES
# the view tree on screen (uiautomator is flaky on a busy emulator: a few tries)
dump() {
  rm -f /tmp/ui.xml
  for i in 1 2 3 4 5; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null && return 0
    sleep 2
  done
  echo "dump failed"
}
# tap the first view whose text contains $1 (case-insensitive)
# tap it, scrolling down the page until it shows (at most $2 swipes)
tapdown() {
  for _ in $(seq 0 "${2:-6}"); do
    dump
    # (only once it's clear of the pill bar at the bottom: a tap there lands on a tab)
    local xy
    xy=$(python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower()
xml = open('/tmp/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    x1, y1, x2, y2 = map(int, m.groups()[1:])
    if m.group(1).lower().strip() == want and 150 < (y1 + y2) // 2 < 1900:
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
PY
)
    if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; return; fi
    # short, slow strokes: a long one flings it straight past the band where it can be tapped
    adb shell input swipe 500 1600 500 1100 600
    sleep 1
  done
  echo "no '$1' on screen (scrolled)"
}
tap() {
  dump
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower()
xml = open('/tmp/ui.xml', encoding='utf-8').read()
nodes = list(re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml))
# a node that says exactly that first (a tab), else one that has it in its text
exact = [m for m in nodes if want in (m.group(1).lower().strip(), m.group(2).lower().strip())]
some = [m for m in nodes if want in m.group(1).lower() or want in m.group(2).lower()]
for m in (exact or some)[:1]:
    x1, y1, x2, y2 = map(int, m.groups()[2:])
    print((x1 + x2) // 2, (y1 + y2) // 2)
PY
)
  if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; else echo "no '$1' on screen"; fi
}
shot() {
  sleep "${2:-2}"
  adb exec-out screencap -p > "shots/$1.png"
  for _ in 1 2 3; do [ -s "shots/$1.png" ] && break; sleep 2; adb exec-out screencap -p > "shots/$1.png"; done
  convert "shots/$1.png" -resize 400x "shots/$1.small.png" 2>/dev/null || cp "shots/$1.png" "shots/$1.small.png"
  echo "===SHOT $1==="; base64 -w0 "shots/$1.small.png"; echo; echo "===END $1==="
}
# la bienvenida ya hecha y sin avisos de arranque: se escribe en las preferencias de la app (la de depuración lo permite)
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 6; adb shell am force-stop $PKG; sleep 1
adb shell "run-as $PKG sh -c 'mkdir -p shared_prefs && cat > shared_prefs/app.xml'" <<'XML'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
  <boolean name="welcomed" value="true" />
  <boolean name="voiceOffered" value="true" />
  <boolean name="tourSeen" value="true" />
  <string name="recommendedSeen2">1.17</string>
</map>
XML
# abre el chat de verdad: cortina cerrada, la pantalla del chat, y se comprueba con dump antes de capturar (hasta 4 intentos)
chatopen() { # $1: extras
  for try in 1 2 3 4; do
    adb shell cmd statusbar collapse >/dev/null 2>&1
    adb shell am force-stop $PKG; sleep 2
    adb shell am start -n $PKG/.MainActivity --ei tab 0 $1 >/dev/null; sleep 5
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 # un aviso de arranque, si salió
    sleep 1
    adb shell am start -n $PKG/.MainActivity --ei tab 0 >/dev/null; sleep 3
    dump
    if grep -qiE 'chat principal|hauptchat|escr[ií]bele|schreib ihr' /tmp/ui.xml; then echo "chat abierto (intento $try)"; return 0; fi
    echo "no se ve el chat (intento $try)"
  done
  return 1
}
okchat=1
chatopen "--ez chatHide false" || okchat=0
shot 19-chat-header 1
echo "botón de llamada en pantalla: $(grep -ciE 'content-desc="[^"]*(llam|call|anruf)' /tmp/ui.xml) coincidencias"
grep -oiE 'content-desc="[^"]*"' /tmp/ui.xml | sort -u | head -20
adb shell cmd locale set-app-locales $PKG --locales de-DE
adb shell wm size 640x1138; adb shell wm density 320
chatopen "--ez chatHide false" || okchat=0
shot 19-chat-header-de-narrow 1
adb shell wm size reset; adb shell wm density reset
adb shell cmd locale set-app-locales $PKG --locales es-ES
chatopen "--ez chatHide false" || okchat=0
shot 19-chat-sit-visible 1
chatopen "--ez chatHide true" || okchat=0
shot 19-chat-sit-hidden 1
chatopen "" || okchat=0
shot 19-chat-sit-hidden-after-restart 1
chatopen "--ez chatHide false" || okchat=0
exit $((1 - okchat))
