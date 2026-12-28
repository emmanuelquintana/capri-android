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
sleep 6; tap "wait"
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
# (1.18) every page of the 30 improvements: find its row in Mi Capri › Funciones (or Personalizar for her room), tap it,
# and say whether a page opened. «WALK ok/FAIL id» lines are the table.
walk() { # id, title-in-the-app-language, tab, swipes, kind (page = a PageActivity opens; tap = the row only has to be found and tapped)
  adb shell am start -n $PKG/.MainActivity --ei tab "$3" >/dev/null
  sleep 3
  local out
  out=$(tapdown "$2" "${4:-14}")
  echo "$out"
  sleep 4
  if [ "${5:-page}" = tap ]; then
    if echo "$out" | grep -q "^tapped"; then echo "WALK ok $1 (row found and tapped)"; else echo "WALK FAIL $1 (row not found)"; fi
  elif adb shell dumpsys activity activities | grep -i "ResumedActivity" | grep -q "PageActivity"; then echo "WALK ok $1"; else echo "WALK FAIL $1"; fi
  case "$1" in room*) echo "--- logcat after $1"; timeout 20 adb logcat -d -t 120 "*:W" 2>&1 | tail -60 | cut -c1-220;; esac
  shot "30-page-$1" 2
  adb shell input keyevent KEYCODE_BACK
  sleep 1
}
# if an «isn't responding» window shows (slow emulator, or a real hang), say so, keep its report, and wait
if adb shell dumpsys window | grep -qi "Application Not Responding"; then
  echo "!!! ANR seen right after the first start"
  adb logcat -d -s ActivityManager:E 2>&1 | grep -ai "ANR in" -A25 | head -60 | cut -c1-200
  adb root >/dev/null 2>&1; adb shell "ls /data/anr; head -c 6000 /data/anr/anr_* 2>/dev/null" | head -120 | cut -c1-200
  tap "wait"
fi
tap "dejar como está"
# (1.18) the rest of the 30: weather + unlocks (inside her room), photo, stickers, discover, easy mode, and what is only said by voice
say() { echo "CHECK $1: $2"; }
has() { dump; grep -aqi "$1" /tmp/ui.xml; }
# 19/20 · her room shows the weather and what the days together open
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tapdown "Su cuarto" 16; sleep 6
if has "clima"; then say weather "ok the room page mentions the weather"; else say weather "NOT SEEN on the room page"; fi
if has "desbloque"; then say unlocks "ok the room page mentions unlocks"; else say unlocks "NOT SEEN on the room page"; fi
shot 31-room-content 2
adb shell input keyevent KEYCODE_BACK; sleep 1
# 21 · photo with Capri: open its row, tap «Tomar una foto», see which screen comes up (the emulator has no back camera)
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tapdown "Foto con Capri" 16; sleep 2
if has "Tomar una foto"; then say photo-row "ok opened, «Tomar una foto» is on screen"; else say photo-row "button NOT SEEN"; fi
shot 32-photo-row 1
tapdown "Tomar una foto" 4; sleep 5
echo "after photo tap, top activity:"; adb shell dumpsys activity activities | grep -i "ResumedActivity" | head -2 | cut -c1-200
shot 33-photo-take 2
adb shell input keyevent KEYCODE_BACK; sleep 2
# 22 · stickers
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tapdown "Stickers para WhatsApp" 16; sleep 2
if has "Agregar a WhatsApp"; then say stickers "ok opened, «Agregar a WhatsApp» is on screen"; else say stickers "button NOT SEEN"; fi
shot 34-stickers 1
# 28 · Descubre a Capri on Inicio
adb shell am start -n $PKG/.MainActivity --ei tab 1 >/dev/null; sleep 4
if has "Descubre"; then say discover "ok the card is on Inicio"; else say discover "NOT SEEN on Inicio"; fi
shot 35-discover 1
# 26/27 · ideas for videos and subtitles: their rows in Funciones
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tapdown "Ideas para videos" 16; echo "WALK row vidideas"
adb shell am start -n $PKG/.MainActivity --ei tab 3 >/dev/null; sleep 3
tapdown "Subtítulos" 16; echo "WALK row subs"
shot 36-subs 1
# 29 · easy mode: switch it on in the app's own preferences (debug build), restart, look at Inicio and the bar
adb shell am force-stop $PKG
adb shell "run-as $PKG sh -c \"sed -i 's#</map>#<boolean name=\\\"easyMode\\\" value=\\\"true\\\" /></map>#' shared_prefs/app.xml\""
adb shell am start -n $PKG/.MainActivity --ei tab 1 >/dev/null; sleep 6
dump
if grep -aq "Su cuarto" /tmp/ui.xml; then say easy-room "ok «Su cuarto» is on Inicio in easy mode"; else say easy-room "NOT SEEN in easy mode"; fi
if grep -aqi "Mi Capri" /tmp/ui.xml; then say easy-bar "Mi Capri still in the bar"; else say easy-bar "ok the bar keeps only Chat, Inicio and Ajustes"; fi
shot 37-easy 1
