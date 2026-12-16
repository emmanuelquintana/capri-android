#!/usr/bin/env bash
# Walks the app on an emulator (CI, ui-shots.yml) and prints small screenshots into the log as
# base64 between markers, so the app's screens can be looked at without a phone.
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-app/build/outputs/apk/github/debug/app-github-debug.apk}
mkdir -p shots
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
  convert "shots/$1.png" -resize 540x -quality 80 "shots/$1.small.jpg" 2>/dev/null || cp "shots/$1.png" "shots/$1.small.jpg"
  echo "===SHOT $1==="; base64 -w0 "shots/$1.small.jpg"; echo; echo "===END $1==="
}


# Tutorial YouTube Music: onboarding, then Ajustes › Reproductor › tarjeta de YouTube Music y su guía
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 8
tap "empezar"; sleep 2
adb shell input text "Emma"; sleep 1
tap "siguiente"; sleep 2
tap "con una clave"; sleep 1
tap "gratis"; tap "siguiente"; sleep 3
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
tap "siguiente"; sleep 2
adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
tap "iniciar"; sleep 3
tap "ahora no"; sleep 1
adb shell am start -n $PKG/.MainActivity --ei tab 6 >/dev/null
shot y00-settings-menu 4
tap "reproductor"
shot y01-player-top 4
for i in 1 2 3 4 5 6; do
  adb shell input swipe 500 1600 500 900 600
  shot "y02-player-scroll-$i" 2
done
adb shell input tap 384 728
sleep 1
adb shell input text "123456789012-abcdefghijklmnopqrstuvwxyz123456.apps.googleusercontent.com"
sleep 1
shot y03a-client-typed 2
adb shell input keyevent KEYCODE_BACK
sleep 1
adb shell input tap 384 872
sleep 1
adb shell input text "GOCSPXabcdefghijklmnopqrstuvwxyz12"
sleep 1
adb shell input keyevent KEYCODE_BACK
sleep 1
shot y03-both-typed 2
adb shell input tap 540 1124
shot y04-guide-1 3
adb shell input swipe 500 1600 500 900 600
shot y05-guide-2 2
adb shell input swipe 500 1600 500 900 600
shot y06-guide-3 2
echo "FIN"
