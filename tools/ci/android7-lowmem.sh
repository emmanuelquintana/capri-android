#!/usr/bin/env bash
# ¿Funciona Capri en teléfonos viejos y justos de memoria? Android 7 (API 24) y 8.0 (API 25), con 1 GB o 2 GB de RAM
# (el emulador). Instala el APK de depuración (capri-debug.apk), le da el permiso de superponerse y el micrófono, la abre,
# pasa la bienvenida (como tools/ci/ui-shots.sh), arranca su servicio y comprueba, con líneas PASS/FAIL:
#   1. su ventana flotante existe: una ventana del paquete de tipo PHONE (así se superponía en esas versiones), visible.
#   2. contesta por escrito: abre su chat (capri.CHAT) y le manda un mensaje por el camino de depuración
#      (capri.FLOWTEST, do=chat → AppChat.ask → su página → su IA). Se mira su historial (files/chatlog.json, con
#      run-as: el APK de depuración es debuggable), donde solo queda lo que contestó. Si la IA gratuita no responde desde
#      CI, vale que el mensaje llegó a su página y que ella dijo un error explícito (el log de la página, capri-js, trae
#      «[capri] app chat»): ese caso sale como PASS con la nota «error explícito». Si no hay ni respuesta ni error, FAIL.
#   3. sigue viva 8 minutos: cada 20 s mira que el proceso sea el mismo (pid), que la ventana siga y su memoria (TOTAL de
#      meminfo); cada minuto le manda RUNNING_LOW y RUNNING_CRITICAL (send-trim-memory). Falla si murió, si cambió de pid
#      o si el log trae FATAL EXCEPTION, «Process: <paquete>» o un matalíos de memoria (lowmemorykiller/lmkd) sobre ella.
# Sale con 1 si algo falla. Deja capturas (shot-*.png) y el log (capri-logcat-<etiqueta>.txt) para los artefactos.
# Si el WebView de su página es menor que 85 (o no se puede leer: 0), es un emulador de Android 7 con un WebView viejo que
# Play no puede actualizar: el chat (2) sale como SKIP, la tarjeta «Actualiza «Android System WebView»» se busca en la
# pantalla principal (1b) y en el 3) la ventana flotante no cuenta como fallo (sí la muerte, el cambio de pid y los crash).
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-capri-debug.apk}
SDK=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
TAG="api${SDK}-ram${CAPRI_RAM:-na}"
MIN_WEBVIEW=85 # Perf.MIN_WEBVIEW de la app
fail=0
pass() { echo "PASS: $1"; }
bad() { echo "FAIL: $1"; fail=1; }
skip() { echo "SKIP: $1"; }
svc() { # el servicio de Capri con lo que venga: en Android 8 y después, «start-foreground-service»; en 7, «startservice»
  if [ "$SDK" -ge 26 ]; then
    out=$(adb shell am start-foreground-service -n $PKG/.CapriService "$@" 2>&1)
    echo "$out" | grep -qiE "error|unknown|exception" && adb shell am startservice -n $PKG/.CapriService "$@" >/dev/null 2>&1
  else
    out=$(adb shell am startservice -n $PKG/.CapriService "$@" 2>&1)
    echo "$out" | grep -qiE "error|unknown|exception" && adb shell am start-foreground-service -n $PKG/.CapriService "$@" >/dev/null 2>&1
  fi
  return 0
}
pidof_pkg() { adb shell pidof $PKG 2>/dev/null | tr -d '\r' | awk '{print $1}'; }
# la ventana de Capri: una del paquete, de tipo PHONE (2002 en el número, por si el dumpsys no lo pone con nombre), visible
overlay_ok() {
  adb shell dumpsys window windows 2>/dev/null | tr -d '\r' | python3 -c '
import re, sys
pkg = sys.argv[1]
txt = sys.stdin.read()
for b in re.split(r"\n(?=\s*Window #\d+ )", txt):
    head = b.split("\n", 1)[0]
    if pkg not in head:
        continue
    if re.search(r"ty=(PHONE|2002)\b", b) and re.search(r"mViewVisibility=0x0|mHasSurface=true|isReadyForDisplay=true|isVisible=true", b):
        print(head.strip()[:160]); sys.exit(0)
sys.exit(1)
' "$PKG"
}
# su historial (lo que ella contestó): 0 si está la pregunta con respuesta, 2 si no está aún, 1 si no hay historial
# la versión del WebView de su página, de su línea «page loaded (WebView N, …)»; vacío si aún no hay esa línea
webview_major() {
  adb logcat -d -b all 2>/dev/null | tr -d '\r' | grep "page loaded" | grep -o "WebView [0-9]*" | tail -1 | grep -o "[0-9]*$"
}
chat_answer() {
  adb shell run-as $PKG cat files/chatlog.json 2>/dev/null | tr -d '\r' > chatlog.json
  python3 - "$1" <<'PY'
import json, sys
try:
    items = json.load(open('chatlog.json', encoding='utf-8'))
except Exception:
    sys.exit(1)
hit = [o for o in items if sys.argv[1].lower() in str(o.get('q', '')).lower()]
if any(str(o.get('a', '')).strip() for o in hit):
    print(str(hit[-1]['a'])[:160].replace('\n', ' ')); sys.exit(0)
sys.exit(2)
PY
}

echo "=== Android $(adb shell getprop ro.build.version.release) (API $SDK), RAM ${CAPRI_RAM:-?}, ABIs: $(adb shell getprop ro.product.cpu.abilist | tr -d '\r')"
adb logcat -c

echo "=== 0) instalar y preparar"
out=$(adb install -r "$APK" 2>&1); echo "$out" | tail -2
echo "$out" | grep -q Success || bad "instalar el APK en API $SDK"
adb root >/dev/null 2>&1; adb wait-for-device
# (la app se abre en español, como la ve Emma: en Android 7 y 8 el idioma se cambia con el marco de Android reiniciado)
adb shell setprop persist.sys.language es >/dev/null 2>&1
adb shell setprop persist.sys.country ES >/dev/null 2>&1
adb shell setprop persist.sys.locale es-ES >/dev/null 2>&1
adb shell stop >/dev/null 2>&1; sleep 3; adb shell start >/dev/null 2>&1
for _ in $(seq 1 60); do adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1 && break; sleep 3; done
sleep 30
adb shell settings put global window_animation_scale 1 >/dev/null 2>&1
adb shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow

# la pantalla sobre el teléfono (uiautomator a veces falla con un emulador ocupado: unos intentos)
dump() {
  rm -f /tmp/ui.xml
  for _ in 1 2 3 4 5; do
    adb shell rm -f /sdcard/ui.xml >/dev/null 2>&1
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
    grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null && return 0
    sleep 2
  done
  echo "dump failed"
  return 1
}
# toca el primer texto que contiene $1 (sin mayúsculas), bajando la página hasta verlo (como ui-shots.sh)
tapdown() {
  for _ in $(seq 0 "${2:-6}"); do
    dump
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
    if [ -n "$xy" ]; then adb shell input tap $xy; echo "tocado '$1' en $xy"; return; fi
    adb shell input swipe 500 1600 500 1100 600
    sleep 1
  done
  echo "no está '$1' en pantalla"
}
tap() {
  dump
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys
want = sys.argv[1].lower()
xml = open('/tmp/ui.xml', encoding='utf-8').read()
nodes = list(re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml))
exact = [m for m in nodes if want in (m.group(1).lower().strip(), m.group(2).lower().strip())]
some = [m for m in nodes if want in m.group(1).lower() or want in m.group(2).lower()]
for m in (exact or some)[:1]:
    x1, y1, x2, y2 = map(int, m.groups()[2:])
    print((x1 + x2) // 2, (y1 + y2) // 2)
PY
)
  if [ -n "$xy" ]; then adb shell input tap $xy; echo "tocado '$1' en $xy"; else echo "no está '$1' en pantalla"; fi
}
shot() { # una captura con su nombre (shot-<nombre>-<etiqueta>.png)
  sleep "${2:-2}"
  adb exec-out screencap -p > "shot-$1-$TAG.png" 2>/dev/null
}

echo "=== 0b) la bienvenida (como ui-shots.sh)"
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 8; tap "wait"
tap "empezar"; sleep 3
adb shell input text "Emma"; sleep 1
tap "siguiente"; sleep 3
tap "con una clave"; sleep 2
tap "ollama"; sleep 2
tap "sin cuenta"
tap "siguiente"; sleep 3
tap "siguiente"; sleep 5
tap "siguiente"; sleep 3
tap "siguiente"; sleep 3
tap "iniciar"; sleep 5
# la tarjeta «WebView demasiado viejo» está en la pantalla principal: se mira aquí, y se guarda para el paso 1b
adb shell am start -n $PKG/.MainActivity >/dev/null 2>&1
card=0
for _ in 1 2 3 4 5 6; do
  sleep 4
  if dump; then
    # (el texto puede salir en mayúsculas o con otras comillas: sin distinguir)
    if grep -qiE "Actualiza .{1,3}Android System WebView" /tmp/ui.xml; then card=1; break; fi
    # el aviso «Ajustes para tu teléfono» (recomienda Ultra ligero) tapa la pantalla: se aplica, como haría ella
    if grep -qE 'text="APLICAR"' /tmp/ui.xml; then echo "aplicando los ajustes recomendados"; tap "aplicar"; sleep 3; fi
  else
    card=dump
  fi
done
adb exec-out screencap -p > shot-webview.png 2>/dev/null
if [ "$card" != 1 ]; then echo "textos en la pantalla principal:"; grep -o 'text="[^"]\+"' /tmp/ui.xml 2>/dev/null | head -40; fi

echo "=== 1) arrancar su servicio y verla"
svc
for _ in $(seq 1 18); do
  sleep 5
  ov=$(overlay_ok) && break
done
if [ -n "${ov:-}" ]; then pass "1) ventana flotante de Capri visible (tipo PHONE): $ov"; else bad "1) no hay ventana flotante de Capri (tipo PHONE) visible"; fi
PID0=$(pidof_pkg)
[ -n "$PID0" ] && echo "pid de Capri: $PID0" || bad "el proceso de Capri no está al arrancar"

# su página cuenta su WebView al arrancar: esperamos un poco a que salga la línea
WV=""
for _ in $(seq 1 12); do
  WV=$(webview_major)
  [ -n "$WV" ] && break
  sleep 5
done
WV=${WV:-0}
if [ "$WV" -ge "$MIN_WEBVIEW" ]; then old=0; wvtxt=$WV; else old=1; wvtxt=$WV; [ "$WV" = 0 ] && wvtxt="desconocida"; fi
echo "WebView de su página: $wvtxt (mínimo $MIN_WEBVIEW)"
[ "$old" = 1 ] && echo "modo WebView viejo: el chat no se prueba y la ventana no cuenta como fallo"

echo "=== 1b) la tarjeta «WebView demasiado viejo» en la pantalla principal"
if [ "$WV" -ge "$MIN_WEBVIEW" ]; then
  echo "1b) no aplica: WebView $WV (la tarjeta solo sale por debajo de $MIN_WEBVIEW)"
elif [ "$WV" = 0 ]; then
  # la app no muestra la tarjeta si no puede leer su versión (Perf.webViewTooOld)
  skip "1b) la app no muestra la tarjeta con la versión desconocida"
elif [ "$card" = 1 ]; then
  pass "1b) sale la tarjeta «Actualiza «Android System WebView»» (WebView $WV)"
elif [ "$card" = 0 ]; then
  bad "1b) WebView $WV y no sale la tarjeta «Actualiza «Android System WebView»» en la pantalla principal (captura: shot-webview.png)"
else
  bad "1b) no se pudo leer la pantalla principal para buscar la tarjeta (captura: shot-webview.png)"
fi

echo "=== 2) mensaje en su chat"
if [ "$old" = 1 ]; then
  if [ "$WV" = 0 ]; then vtxt="versión desconocida"; else vtxt="versión $WV"; fi
  skip "2) no se pudo probar el chat: el WebView del emulador es demasiado viejo ($vtxt); en un teléfono real se actualiza desde Play"
else
  svc -a capri.CHAT
  sleep 25
  svc -a capri.FLOWTEST --es do chat --es text "prueba android7 ci"
  ans=""
  for _ in $(seq 1 36); do
    sleep 5
    ans=$(chat_answer "prueba android7 ci") && break
  done
  shot chat "1"
  if [ -n "$ans" ]; then
    pass "2) contesta por escrito: \"$ans\""
  elif adb logcat -d 2>/dev/null | grep -qE "\[capri\] app chat|app chat: answer"; then
    pass "2) contesta: su página dijo un error explícito (la IA no respondió desde CI, pero el mensaje llegó al chat)"
  else
    bad "2) el mensaje no tuvo respuesta ni error explícito en su chat"
  fi
fi

echo "=== 3) 8 minutos viva (cada 20 s; cada minuto, presión de memoria)"
watch_logs() {
  adb logcat -d -b all 2>/dev/null | tr -d '\r' > capri-logcat-$TAG.txt
  if grep -q "FATAL EXCEPTION" capri-logcat-$TAG.txt; then bad "3) FATAL EXCEPTION en el log"; return 1; fi
  if grep -q "Process: $PKG" capri-logcat-$TAG.txt; then bad "3) el log trae un «Process: $PKG» (crash)"; return 1; fi
  if grep -E "(lowmemorykiller|lmkd|am_kill)" capri-logcat-$TAG.txt | grep -q "$PKG"; then bad "3) el sistema mató a Capri por memoria"; return 1; fi
  return 0
}
end=$(( $(date +%s) + 480 ))
i=0
ok4=1
while [ "$(date +%s)" -lt "$end" ]; do
  sleep 20
  i=$((i + 1))
  pid=$(pidof_pkg)
  if [ -z "$pid" ]; then bad "3) Capri murió (min $((i / 3)))"; ok4=0; break; fi
  if [ "$pid" != "$PID0" ]; then bad "3) Capri se reinició: pid $PID0 → $pid"; ok4=0; break; fi
  ovs=no; overlay_ok >/dev/null && ovs=sí
  # con un WebView viejo la ventana no cuenta como fallo (se registra igual)
  if [ "$ovs" = no ] && [ "$old" = 0 ]; then bad "3) se perdió la ventana flotante (min $((i / 3)))"; ok4=0; break; fi
  mem=$(adb shell dumpsys meminfo $PKG 2>/dev/null | tr -d '\r' | grep -m1 "TOTAL" | awk '{print $2 " KB"}')
  echo "tick $i: pid $pid, ventana $ovs, memoria TOTAL ${mem:-?}"
  if [ $((i % 3)) -eq 0 ]; then
    adb shell am send-trim-memory $PKG RUNNING_LOW >/dev/null 2>&1; sleep 3
    adb shell am send-trim-memory $PKG RUNNING_CRITICAL >/dev/null 2>&1
    echo "trim RUNNING_LOW y RUNNING_CRITICAL enviados"
  fi
  watch_logs || { ok4=0; break; }
done
if [ "$ok4" = 1 ]; then
  if [ "$old" = 1 ]; then pass "3) viva 8 minutos: mismo proceso, sin crash ni matamuertos (ventana sin contar: WebView viejo)"
  else pass "3) viva 8 minutos: mismo proceso, ventana siempre visible, sin crash ni matamuertos"; fi
fi
shot final "1"

echo "=== registro: los fallos de la app"
adb logcat -d -b all 2>/dev/null | tr -d '\r' > capri-logcat-$TAG.txt
grep -aE "FATAL|AndroidRuntime|capri-js.*E |\[capri\] app chat" capri-logcat-$TAG.txt | tail -20
echo "--- todo lo que dice el sistema de Capri (proceso muerto, servicio, memoria)"
grep -aiE "emmanuelquintana|capri|am_proc|am_kill|am_crash|Process .* has died|Force finishing|lowmemorykiller|lmkd" capri-logcat-$TAG.txt | grep -avE "RilRequest|uiautomator|Unknown permission|PackageParser|PackageManager|am_proc_bound|am_proc_start: \[0,[0-9]+,10[0-9]+,com\.(android|svox)|dexopt" | tail -120
exit $fail
# (relanzada sobre la candidata con el arreglo de SizePicker)
# candidata 11: 1798089740
# candidata 11b: 1798092406
# candidata 11c: 1798095638
