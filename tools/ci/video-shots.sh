#!/usr/bin/env bash
# Walks the app on an emulator (CI, ui-shots.yml) and prints small screenshots into the log as
# base64 between markers, so the app's screens can be looked at without a phone.
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-app/build/outputs/apk/github/debug/app-github-debug.apk}
mkdir -p shots vshots
adb install -r "$APK" >/dev/null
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
  # the emulator gone: say so and stop, instead of waiting for it until the job times out
  if ! timeout 20 adb get-state >/dev/null 2>&1; then
    echo "!!! EL EMULADOR SE CAYÓ antes de la captura $1"
    exit 3
  fi
  adb exec-out screencap -p > "shots/$1.png"
  convert "shots/$1.png" -resize 400x "shots/$1.small.png" 2>/dev/null || cp "shots/$1.png" "shots/$1.small.png"
  echo "===SHOT $1==="; base64 -w0 "shots/$1.small.png"; echo; echo "===END $1==="
}
# --- video 1.16: full-size captures of what's new (vshots/, committed by video-shots.yml) ---
vshot() { sleep "${2:-2}"; adb exec-out screencap -p > "vshots/$1.png"; echo "vshot $1"; }
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 9
tap "empezar"; sleep 3
adb shell input text "Emma"; sleep 1
tap "siguiente"; sleep 3
tap "gratis"; tap "siguiente"; sleep 5
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
tap "siguiente"; sleep 4
adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
tap "iniciar"; sleep 5
tap "ahora no"; sleep 2
tap "no, gracias"; sleep 2
tap "ahora no"; sleep 1
vshot 01-chat 2
# the Edgerunners bar and bolt between tabs, filmed
adb shell screenrecord --size 720x1600 --bit-rate 8000000 --time-limit 16 /sdcard/nav.mp4 &
REC=$!
sleep 2
for t in novedades juegos ajustes chat novedades chat; do tap "$t"; sleep 1.6; done
wait $REC; sleep 2
adb pull /sdcard/nav.mp4 vshots/nav.mp4 >/dev/null
tap "chat"; sleep 2
tap "conversaciones"
vshot 02-conversaciones 3
tap "nueva conversación"
vshot 03-nueva 3
adb shell input keyevent KEYCODE_BACK; sleep 1
tap "novedades"
vshot 04-novedades 3
tapdown "ver mi recap ›" 6
for i in 1 2 3 4 5 6 7 8; do vshot "05-recap-$i" 3; adb shell input tap 900 1200; done
adb shell input keyevent KEYCODE_BACK; sleep 2
tap "juegos"
vshot 06-juegos 4
adb shell input swipe 500 1700 500 700 600
vshot 07-juegos-2 2
tap "ajustes"
vshot 08-ajustes 2
tapdown "noticias" 8
vshot 09-noticias 3
adb shell input swipe 500 1700 500 800 600
vshot 10-noticias-2 2
adb shell input keyevent KEYCODE_BACK; sleep 1
tap "funciones"
vshot 11-funciones 3
adb shell input swipe 500 1700 500 800 600
vshot 12-funciones-2 2
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.CHAT
vshot 13-capri-chat 10
ls -la vshots
