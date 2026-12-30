#!/usr/bin/env bash
# Walks the app on an emulator (CI, ui-shots.yml) and prints small screenshots into the log as
# base64 between markers, so the app's screens can be looked at without a phone.
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-app/build/outputs/apk/github/debug/app-github-debug.apk}
mkdir -p shots
adb install -r "$APK" >/dev/null
adb shell settings put global hide_error_dialogs 1 # the emulator launcher box «isn't responding» covers the app
adb shell settings put global window_animation_scale 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell cmd locale set-app-locales $PKG --locales es-ES # as Emma sees it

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
    if m.group(1).lower().strip() == want and 150 < (y1 + y2) // 2 < 2080:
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
  # the emulator gone: say so and stop, instead of waiting for it until the job times out
  if ! timeout 20 adb get-state >/dev/null 2>&1; then
    echo "!!! EL EMULADOR SE CAYÓ antes de la captura $1"
    exit 3
  fi
  adb exec-out screencap -p > "shots/$1.png"
  # (1.17) an empty file (the screen was changing): once more, up to three times
  for _ in 1 2 3; do [ -s "shots/$1.png" ] && break; sleep 2; adb exec-out screencap -p > "shots/$1.png"; done
  convert "shots/$1.png" -resize 400x "shots/$1.small.png" 2>/dev/null || cp "shots/$1.png" "shots/$1.small.png"
  echo "===SHOT $1==="; base64 -w0 "shots/$1.small.png"; echo; echo "===END $1==="
}

echo "Android $(adb shell getprop ro.build.version.release) · WebView: $(adb shell dumpsys webviewupdate | grep -m1 -o 'Current WebView package.*')"
adb shell am start -n $PKG/.MainActivity >/dev/null
# the emulator's launcher sometimes says it isn't responding and covers the app: keep waiting for it
sleep 20
for _ in 1 2 3 4 5 6 7 8; do
  dump
  grep -qi "isn't responding" /tmp/ui.xml 2>/dev/null || break
  tap "wait"; sleep 6
done
shot 01-boot-early 2
shot 02-boot 7
tap "empezar"
shot 03-name 3
adb shell input text "Emma"
shot 04-name-typed 1
tap "siguiente"
# (1.17) the welcome is now: name, size, voice, permissions, ready (the AI page only opens from «Poner mi propia IA» on the last one)
shot 09-size 3
tap "grande"
shot 09b-size-large 2
tap "normal"
tap "siguiente"
shot 07b-voice 3
tap "omitir"
shot 08-perms 5
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
tap "siguiente"
shot 10-done 3
tap "poner mi propia ia"
shot 05-ai 3
tap "con una clave"
shot 06-ai-key 2
tap "ollama"
shot 07-ai-pc 2
adb shell input keyevent KEYCODE_BACK # back from the AI page goes to the last page, never out of the welcome
shot 10b-done-again 2
# before she starts (her page animates forever, and the hierarchy dump waits for stillness):
# where the pill bar's tabs are, from the main screen
adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
tap "iniciar"
shot 11-main 3
# 1.11.0: the one-time offer of her voice (instead of the community invite that first time), then away
shot 11b-voice-offer 1
tap "ahora no"
sleep 1
# 1.17: the redesigned tabs, straight by intent (tab numbers: 1 Inicio, 2 Juegos, 3 Funciones, 4 Personalizar, 5 Música, 6 Ajustes, 7 Comandos)
# (1.17) the «Ajustes para tu teléfono» card asks once after the first opening: leave things as they are, so it doesn't cover every shot below
# (1.17) the same popup also asks her size once (people who update): the new-user flow above already marked it as asked,
# so this shot is the popup as it looks to them; the small-screen version is shot at the very end of this script
shot 11e-update-popup 1
# ---- «Tu ánimo»: pick a face, Guardar turns on, save, delete the day (two taps), «Deshacer» brings it back ----
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tap "dejar como está"
tapdown "Tu ánimo" 16; sleep 6
shot 80-mood-open 1
sleep 3
SOCKS=$(adb shell cat /proc/net/unix | grep -ao "webview_devtools_remote_[0-9]*" | sort -u)
echo "devtools sockets: $SOCKS"
for sock in $SOCKS; do
  adb forward tcp:9222 localabstract:$sock
  node tools/ci/mood-cdp.mjs 9222; rc=$?
  echo "mood-cdp ($sock) exit: $rc"
  [ "$rc" != 2 ] && break
done
adb shell input keyevent KEYCODE_BACK; sleep 1
# ---- the guided tour of what's new, from the bell: «Ver lo nuevo (recorrido)» → «Sí, muéstrame» → 5× «Siguiente» → «Listo» ----
adb shell am start -n $PKG/.MainActivity --ei tab 0 >/dev/null; sleep 4
adb shell input tap 991 206; sleep 2 # the bell (campanita), top right of the Chat tab (its label is not in the view tree)
shot 90-bell 1
# (the button is somewhere in the popup's list: look for «recorrido» in any text, scrolling inside the popup)
for i in $(seq 1 14); do
  dump
  if grep -qi 'recorrido' /tmp/ui.xml; then tap "recorrido"; break; fi
  [ "$i" = 1 ] && echo "POPUP textos: $(python3 -c "import re;print(' | '.join(sorted({m for m in re.findall(r'text=\"([^\"]{2,60})\"', open('/tmp/ui.xml',encoding='utf-8').read())})[:40]))")"
  adb shell input swipe 450 1500 450 900 500; sleep 1
done
sleep 2
shot 91-tour-ask 1
tap "sí, muéstrame"; sleep 3
for i in 1 2 3 4 5 6; do
  dump
  echo "TOUR paso $i: $(python3 - <<'PY'
import re
x = open('/tmp/ui.xml', encoding='utf-8').read()
print(' | '.join(sorted({m.group(1) for m in re.finditer(r'text="([^"]{3,80})"', x)})[:12]))
PY
)"
  shot "92-tour-$i" 1
  if grep -q 'text="Listo"' /tmp/ui.xml; then tap "listo"; echo "TOUR ok: llegó al último paso y lo cerró (paso $i)"; break; fi
  tap "siguiente"; sleep 2
done
sleep 2
adb shell dumpsys activity activities | grep -i "ResumedActivity" | head -1 | cut -c1-160
echo "--- crashes"; adb logcat -d | grep -A6 "FATAL EXCEPTION" | head -12
shot 93-after-tour 1
