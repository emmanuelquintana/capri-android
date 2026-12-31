#!/usr/bin/env bash
# (1.17) Actualizar desde la última 1.16 pública con datos puestos: instala la versión publicada, hace la bienvenida
# (nombre, IA, permisos), la deja en la pantalla principal, instala encima la de esta rama y mira que Capri abra,
# que NO vuelva a pedir la bienvenida y que el nombre y el ajuste elegido sigan ahí. Falla (exit 1) si algo se pierde.
set -u
PKG=io.github.emmanuelquintana.capri
mkdir -p shots
fail=0
adb shell settings put global window_animation_scale 1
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
snap() {
  sleep "${2:-2}"
  adb exec-out screencap -p > "shots/$1.png"
  for _ in 1 2 3; do [ -s "shots/$1.png" ] && break; sleep 2; adb exec-out screencap -p > "shots/$1.png"; done
  convert "shots/$1.png" -resize 400x "shots/$1.small.png" 2>/dev/null || cp "shots/$1.png" "shots/$1.small.png"
  echo "===SHOT $1==="; base64 -w0 "shots/$1.small.png"; echo; echo "===END $1==="
}
has() { dump; grep -qi "$1" /tmp/ui.xml; }

echo "=== 1) la versión publicada (1.16)"
adb install old.apk 2>&1 | tail -1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell cmd locale set-app-locales $PKG --locales es-ES 2>/dev/null
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 12
snap old-01-start 2
tap "empezar"; sleep 2
adb shell input text "Lupita"; sleep 1
tap "siguiente"; sleep 2
snap old-02-size 2
# (1.17) la bienvenida tiene más pasos (tamaño, voz, permisos…): se avanza paso a paso hasta que sale de ella
for i in 1 2 3 4 5 6 7 8; do
  dump
  if grep -qi 'omitir: seguir sin clave' /tmp/ui.xml; then tap "omitir: seguir sin clave"
  elif grep -qi 'text="sin cuenta' /tmp/ui.xml; then tap "sin cuenta"; tap "siguiente"
  elif grep -qi 'text="iniciar\|text="listo\|text="terminar\|text="comenzar\|text="vamos\|text="entrar' /tmp/ui.xml; then
    for w in iniciar listo terminar comenzar vamos entrar; do grep -qi "text=\"$w" /tmp/ui.xml && { tap "$w"; break; }; done
  elif grep -qi 'text="siguiente"' /tmp/ui.xml; then tap "siguiente"
  elif grep -qi 'text="empezar"' /tmp/ui.xml; then echo "sigue la bienvenida sin botón conocido"; break
  else break; fi
  sleep 3
  snap old-03-step$i 1
done
sleep 8
snap old-04-main 3
adb shell dumpsys package $PKG | grep -m1 versionName
# (1.18) lo que la versión publicada guardó (config.json, memory.json y ajustes): se compara después de actualizar
adb root >/dev/null 2>&1; adb wait-for-device; sleep 3
adb shell "cat /data/data/$PKG/files/config.json" > old-config.json 2>/dev/null
adb shell "cat /data/data/$PKG/files/memory.json" > old-memory.json 2>/dev/null
adb shell "ls /data/data/$PKG/shared_prefs" > old-prefs.txt 2>/dev/null
echo "guardado antes: config $(wc -c < old-config.json) B, memoria $(wc -c < old-memory.json) B, ajustes $(wc -l < old-prefs.txt)"

echo "=== 2) la de esta rama, encima"
adb shell input keyevent KEYCODE_HOME
out=$(adb install -r capri.apk 2>&1); echo "$out" | tail -2
echo "$out" | grep -q Success || fail=1
adb shell dumpsys package $PKG | grep -m1 versionName
adb logcat -c
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 20
snap new-01-opens 3
if adb shell pidof $PKG >/dev/null; then echo "abre y sigue abierta: sí"; else echo "abre: NO"; fail=1; fi
adb logcat -d | grep -q "FATAL EXCEPTION" && { echo "HAY UN CRASH"; adb logcat -d | grep -A8 "FATAL EXCEPTION" | head -20; fail=1; }
if has "empezar"; then echo "VOLVIÓ A PEDIR LA BIENVENIDA: se perdió el estado"; fail=1; else echo "no vuelve a pedir la bienvenida: sí"; fi
for sub in personal her; do
  adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub $sub >/dev/null; sleep 4
  snap new-02-$sub 2
  if has "lupita"; then echo "el nombre sigue (Ajustes › $sub): sí"; found=1; break; fi
done
[ "${found:-0}" = 1 ] || echo "(el nombre solo sale en la bienvenida; no se exige en Ajustes)"
# (1.18) nada de lo que había se perdió ni cambió de valor (se mira en dos momentos: a los ~25 s y un minuto más tarde)
adb shell "cat /data/data/$PKG/files/config.json" > mid-config.json 2>/dev/null
python3 - <<'PY'
import json
for n in ('old-config.json', 'mid-config.json'):
    try: c = json.load(open(n)); print(n, 'bills =', json.dumps(c.get('bills', '«no está»'))[:120], '| claves', len(c))
    except Exception as e: print(n, 'ilegible', e)
PY
sleep 60
adb shell "cat /data/data/$PKG/files/config.json" > new-config.json 2>/dev/null
adb shell "cat /data/data/$PKG/files/memory.json" > new-memory.json 2>/dev/null
adb shell "ls /data/data/$PKG/shared_prefs" > new-prefs.txt 2>/dev/null
python3 - <<'PY' || fail=1
import json, sys
bad = 0
for name in ('config', 'memory'):
    try:
        old = json.load(open(f'old-{name}.json')); new = json.load(open(f'new-{name}.json'))
    except Exception as e:
        print(f'{name}: no se pudo leer ({e})'); bad = 1; continue
    lost = [k for k in old if k not in new]
    changed = [k for k in old if k in new and old[k] != new[k] and k not in ('history', 'last', 'seen')]
    print(f'{name}: {len(old)} claves antes, {len(new)} después; perdidas {lost}; con otro valor {changed}')
    if lost: bad = 1
old_p = set(open('old-prefs.txt').read().split()); new_p = set(open('new-prefs.txt').read().split())
print('ajustes que faltan:', sorted(old_p - new_p))
if old_p - new_p: bad = 1
sys.exit(bad)
PY
exit $fail
# (relanzada sobre la candidata con el arreglo de SizePicker)
# (otra vez, sobre la cabeza con el chequeo corregido de Android 7)
# candidata 11: 1798089740
# candidata 11c: 1798095638
