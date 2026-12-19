#!/usr/bin/env bash
# Capturas reales de la app para el video tutorial «Su IA y su voz» (tutorial-shots.yml, en el emulador).
# Cada captura: PNG a tamaño completo + el árbol de vistas (XML) para marcar en el video el botón que se toca.
# Uso: tutorial-shots.sh es-ES|en-US salida/
set -u
LOC=$1; OUT=$2
PKG=io.github.emmanuelquintana.capri
RES=app/src/main/res
mkdir -p "$OUT"
case "$LOC" in es*) VAL=values-es ;; *) VAL=values ;; esac

# the app's own text for a string key, in this language
S() { python3 - "$RES/$VAL/strings.xml" "$1" <<'PY'
import re, sys, html
xml = open(sys.argv[1], encoding='utf-8').read()
m = re.search(r'<string name="%s"[^>]*>(.*?)</string>' % re.escape(sys.argv[2]), xml, re.S)
s = m.group(1) if m else sys.argv[2]
print(html.unescape(s.replace("\\'", "'").replace('\\"', '"')).split('%')[0].strip())
PY
}

dump() {
  rm -f /tmp/ui.xml
  for i in 1 2 3 4 5; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    if grep -q "isn't responding" /tmp/ui.xml 2>/dev/null; then
      # an Android "isn't responding" box (the emulator's launcher, busy at boot): «Wait», then look again
      local w; w=$(python3 -c "
import re
x=open('/tmp/ui.xml',encoding='utf-8').read()
m=re.search(r'text=\"Wait\"[^>]*?bounds=\"\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]', x)
print((int(m.group(1))+int(m.group(3)))//2, (int(m.group(2))+int(m.group(4)))//2) if m else print('')")
      [ -n "$w" ] && adb shell input tap $w && echo "dismissed an ANR box"
      sleep 3; continue
    fi
    grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null && return 0
    sleep 2
  done
  echo "dump failed"
}
# tap the view whose text is $1: exactly first, then starting with it, then containing it
tap() {
  dump
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower().strip()
xml = open('/tmp/ui.xml', encoding='utf-8').read()
nodes = []
for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    t = (m.group(1) or m.group(2)).lower().strip().replace('&amp;', '&')
    x1, y1, x2, y2 = map(int, m.groups()[2:])
    if 120 < (y1 + y2) // 2 < 2300: nodes.append((t, (x1 + x2) // 2, (y1 + y2) // 2))
for pick in (lambda t: t == want, lambda t: t.startswith(want), lambda t: want in t):
    hit = [n for n in nodes if pick(n[0])]
    if hit: print(hit[0][1], hit[0][2]); break
PY
)
  if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; else echo "no '$1' on screen"; fi
}
# scroll down until a view with that text shows, then tap it
tapdown() {
  for _ in $(seq 0 "${2:-8}"); do
    dump
    if python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower().strip()
xml = open('/tmp/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    y = (int(m.group(3)) + int(m.group(5))) // 2
    if m.group(1).lower().strip().startswith(want) and 200 < y < 2050: sys.exit(0)
sys.exit(1)
PY
    then tap "$1"; return; fi
    adb shell input swipe 500 1700 500 1200 600; sleep 1
  done
  echo "no '$1' (scrolled)"
}
shot() {
  sleep "${2:-2}"
  if ! timeout 20 adb get-state >/dev/null 2>&1; then echo "!!! EL EMULADOR SE CAYÓ antes de $1"; exit 3; fi
  dump >/dev/null
  adb exec-out screencap -p > "$OUT/$1.png"
  dump; cp /tmp/ui.xml "$OUT/$1.xml" 2>/dev/null || true
  echo "shot $1"
}
# a fresh start each time, so no offer, dialog or tour from before is left on top
sub() { adb shell am force-stop $PKG; sleep 1; adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub "$1" >/dev/null; sleep 5; }
up() { for i in 1 2 3 4; do adb shell input swipe 500 700 500 1900 150; done; sleep 1; }

# let the emulator settle (its launcher is slow right after boot) and close any system box
sleep 25
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
adb shell pm clear $PKG >/dev/null 2>&1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell cmd locale set-app-locales $PKG --locales "$LOC"
# a clean status bar: 12:00, full battery, nothing else
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1200 >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false >/dev/null
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 >/dev/null

adb shell am start -n $PKG/.MainActivity >/dev/null
shot 00-boot 8
tap "$(S ob_start)"
sleep 3; adb shell input text "Choom"; sleep 1
tap "$(S ob_next)"
shot 01-ai-options 4
tap "$(S ai_key_title)"
shot 02-ai-keyed 3
tap "gemini"
shot 03-ai-gemini 3
adb shell input swipe 500 1700 500 1000 600
shot 04-ai-gemini-key 3
up
tap "$(S ai_pc_title)"
shot 05-ai-ollama 3
tap "$(S ai_free_title)"
shot 06-ai-free 3
tap "$(S ob_next)"
sleep 4
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
tap "$(S ob_next)"
sleep 3
adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
tap "$(S main_start)"
sleep 5
# (the one-time offer of her voice shows now: it is marked as shown, so a fresh start goes without it)
adb shell am force-stop $PKG; sleep 1
adb shell am start -n $PKG/.MainActivity --ei tab 6 >/dev/null
shot 10-settings 5
sub ai
shot 11-set-ai 2
adb shell input swipe 500 1700 500 900 600
shot 12-set-ai-2 3
# the same AI page, opened from Ajustes (its button says «Usar esta» instead of «Siguiente»)
tapdown "$(S main_ai_pick)"
shot 13-pick-ai 4
tap "$(S ai_key_title)"
tap "gemini"
shot 14-pick-gemini 3
adb shell input swipe 500 1700 500 1000 600
shot 15-pick-gemini-key 3
adb shell input keyevent KEYCODE_BACK; sleep 2
sub voice
shot 20-set-voice 2
adb shell input swipe 500 1700 500 900 600
shot 21-set-voice-2 3
sub voice
tapdown "$(S vs_cloud | cut -c1-12)"
shot 22-cloud-fish 3
adb shell input swipe 500 1700 500 1000 600
shot 23-cloud-fish-2 3
up
tap "elevenlabs"
shot 24-cloud-eleven 3
tap "fish audio"
sleep 2
tapdown "$(S fish_key)"
shot 25-fish-key-dialog 3
adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 1
sub voice
tapdown "$(S vs_get)"
shot 26-get-voice 3
sub voice
tapdown "$(S vt_open)"
for i in 1 2 3 4 5; do
  shot "27-tour-$i" 3
  if [ $i -lt 5 ]; then tap "$(S tour_next)"; else tap "$(S tour_done)"; fi
done
sub voice
tapdown "$(S gl_title | cut -c1-8)"
shot 28-gpt-live 3
sub home
shot 30-home 2
sub player
shot 31-player 2
sub screen
shot 32-screen 2
sub modes
shot 33-modes 2
adb shell am broadcast -a com.android.systemui.demo -e command exit >/dev/null
ls -la "$OUT"
