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
# ---- «Pantalla bloqueada»: off changes nothing; on + locked shows her screen over the lock ----
adb shell am start -n $PKG/.MainActivity --ei tab 6 >/dev/null; sleep 5
tap "dejar como está"
tapdown "Pantalla bloqueada" 10; sleep 3
shot 70-lockscreen-settings 1
resumed() { adb shell dumpsys activity activities | grep -i "ResumedActivity" | head -1 | cut -c1-200; }
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 2
adb shell locksettings set-pin 1234 >/dev/null 2>&1; echo "pin set: $?"
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
echo "--- default (off): lock, wake"
adb shell input keyevent KEYCODE_SLEEP; sleep 3; adb shell input keyevent KEYCODE_WAKEUP; sleep 5
echo "locked now: $(adb shell dumpsys window | grep -m1 -o 'mShowingLockscreen=[a-z]*\|isKeyguardShowing=[a-z]*\|keyguardShowing=[a-z]*')"
R=$(resumed); echo "off -> $R"
if echo "$R" | grep -q "LockScreen"; then echo "LOCK FAIL: off but her screen opened"; else echo "LOCK ok: off, nothing opened"; fi
shot 71-locked-off 1
adb shell wm dismiss-keyguard >/dev/null 2>&1; adb shell input keyevent KEYCODE_MENU; adb shell input text 1234; adb shell input keyevent KEYCODE_ENTER; sleep 2
echo "--- on + always: lock, wake"
cat > /tmp/ls.xml <<'X'
<?xml version="1.0" encoding="utf-8" standalone="yes" ?>
<map><boolean name="on" value="true" /><boolean name="always" value="true" /></map>
X
adb push /tmp/ls.xml /data/local/tmp/ls.xml >/dev/null
adb shell "run-as $PKG mkdir -p shared_prefs"
adb shell "run-as $PKG cp /data/local/tmp/ls.xml shared_prefs/capri_lockscreen.xml"
echo "prefs: $(adb shell run-as $PKG cat shared_prefs/capri_lockscreen.xml 2>&1 | tr -d '\n' | cut -c1-300)"
adb shell am force-stop $PKG; sleep 1; adb logcat -c; adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 10
adb shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null; adb shell am start-foreground-service -n $PKG/.CapriService 2>&1 | head -2; sleep 5
echo "services: $(adb shell dumpsys activity services $PKG | grep -o "ServiceRecord{[^}]*}" | tr "\n" " ")"
echo "service: $(adb shell dumpsys activity services $PKG | grep -c ServiceRecord) records; canDraw: $(adb shell appops get $PKG SYSTEM_ALERT_WINDOW)"
adb shell input keyevent KEYCODE_SLEEP; sleep 3; adb shell input keyevent KEYCODE_WAKEUP; sleep 6
R=$(resumed); echo "on -> $R"
if echo "$R" | grep -q "LockScreen"; then echo "LOCK ok: on and locked, her screen opened"; else echo "LOCK FAIL: on and locked but her screen did not open"; fi
shot 72-locked-on 1
echo "--- logcat (lockscreen / background start)"; adb logcat -d -t 400 2>&1 | grep -i -E "CapriLock|lockscreen:|Background activity|BAL_" | tail -15 | cut -c1-220
adb shell locksettings clear --old 1234 >/dev/null 2>&1
