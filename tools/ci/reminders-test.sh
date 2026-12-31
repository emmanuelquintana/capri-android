#!/usr/bin/env bash
# (1.18) Recordatorios con la app CERRADA, en un emulador: medicina (con «Ya lo hice»), pausa y hora de salir,
# sembrados en config.json como los guardan las páginas; la alarma tiene que sonar sin abrir Capri, el botón de la
# notificación tiene que registrar la dosis y mover el siguiente aviso, y tras REINICIAR el teléfono el aviso de un
# recordatorio que se quedó a medias tiene que seguir saliendo. Falla (exit 1) si algo no ocurre.
set -u
PKG=io.github.emmanuelquintana.capri
APK=${1:-app/build/outputs/apk/github/debug/app-github-debug.apk}
mkdir -p shots
fail=0
ok() { echo "OK   $*"; }
bad() { echo "FALLA $*"; fail=1; }
adb install -r "$APK" >/dev/null || { echo "no instala"; exit 1; }
adb root >/dev/null 2>&1; adb wait-for-device; sleep 3
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell appops set $PKG SCHEDULE_EXACT_ALARM allow 2>/dev/null
adb shell settings put global window_animation_scale 0
now() { adb shell date +%s | tr -d '\r'; }
cfg() { adb shell "cat /data/data/$PKG/files/config.json" 2>/dev/null; }
# lo que hay en la barra de avisos que es de Capri (títulos y textos)
notes() { adb shell dumpsys notification --noredact 2>/dev/null | grep -E "NotificationRecord|android.text=|android.title=" | grep -E "$PKG|android.text=" ; }
shot() { adb exec-out screencap -p > "shots/$1.png" 2>/dev/null; echo "===SHOT=== $1 $(wc -c < shots/$1.png) B"; }
alarms() { adb shell dumpsys alarm 2>/dev/null | grep -c "$PKG" ; }

seed() { # $1 = segundos hasta el primero, $2 = ms de retraso de la pausa y la hora de salir (0: a la misma hora)
python3 - "$1" "$(now)" "${2:-0}" <<'PY' | adb shell "cat > /data/data/$PKG/files/config.json"
import json, sys, time
d, n, OFF = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
t = (n + d) * 1000
lt = time.localtime(n + d)
cfg = {"name": "Prueba", "lang": "en", "reminders": [
  {"id": "m1", "at": t, "due0": t, "text": "💊 Metformina — 500 mg", "rep": {"k": "day", "h": lt.tm_hour, "m": lt.tm_min},
   "insist": {"every": 2, "max": 3}, "med": "med1", "slot": "%02d:%02d" % (lt.tm_hour, lt.tm_min)},
  {"id": "b1", "at": t + OFF, "due0": t + OFF, "text": "Estira el cuello", "rep": {"k": "every", "ms": 3600000}, "break": "stretch"},
  {"id": "l1", "at": t + OFF, "due0": t + OFF, "text": "Es hora de salir", "leave": "l1"}]}
print(json.dumps(cfg))
PY
adb shell "chown \$(stat -c %u /data/data/$PKG) /data/data/$PKG/files/config.json; restorecon /data/data/$PKG/files/config.json" 2>/dev/null
}

# 1) abrir una vez (si no, Android la deja «detenida» y no oye ni el arranque) y dejarla cerrada
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 15
adb shell input keyevent HOME; sleep 2
adb shell am force-stop $PKG; sleep 2
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 12
adb shell input keyevent HOME; sleep 1
adb shell am kill $PKG
adb shell am force-stop $PKG   # el servicio y la página, cerrados del todo
seed 70 150000
# la alarma de Capri se arma al arrancar (el aviso de arranque que Android manda) — sin abrir la app
adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -n $PKG/.BootReceiver >/dev/null 2>&1
sleep 8
echo "alarmas de Capri armadas: $(alarms)"
[ "$(alarms)" -ge 1 ] && ok "la alarma quedó armada con la app cerrada" || bad "sin alarma armada con la app cerrada"
adb shell pidof $PKG >/dev/null 2>&1 && echo "(la app sigue viva por el aviso de arranque)"

# 2) esperar que suenen
for i in $(seq 1 40); do N=$(notes); echo "$N" | grep -q "Metformina" && break; sleep 5; done
echo "$N" | head -30
echo "$N" | grep -q "Metformina" && ok "medicina: salió el aviso con la app cerrada" || bad "medicina: no salió el aviso"
shot avisos-cerrada

# 3) tocar «I did it» en la notificación de la medicina
adb shell cmd statusbar expand-notifications; sleep 3
dump() { for i in 1 2 3 4 5; do adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1; grep -q '<hierarchy' /tmp/ui.xml 2>/dev/null && return 0; sleep 2; done; }
dump
xy=$(python3 - <<'PY'
import re
x = open('/tmp/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x):
    if m.group(1).strip().lower() in ('i did it', 'ya lo hice'):
        a, b, c, d = map(int, m.groups()[1:]); print((a + c) // 2, (b + d) // 2); break
PY
)
shot barra-avisos
if [ -n "$xy" ]; then
  adb shell input tap $xy; ok "tocó «I did it» en $xy"
else
  bad "no se ve el botón «I did it» en la barra de avisos"
  # (sigue con el mismo receptor para no esconder lo de después)
  adb shell am broadcast -n $PKG/.Agenda\$Done --es id m1 --ei nid 1 >/dev/null 2>&1
fi
sleep 6
adb shell cmd statusbar collapse
C=$(cfg); echo "$C" | python3 -c "
import json, sys, time
c = json.load(sys.stdin)
done = c.get('medsDone', [])
print('medsDone', done)
m = [r for r in c.get('reminders', []) if r['id'] == 'm1']
print('m1', m)
sys.exit(0 if done and m and m[0]['at'] > time.time() * 1000 + 3600e3 else 1)" && ok "medicina: dosis registrada y siguiente aviso movido al día siguiente" || bad "medicina: «Ya lo hice» no registró la dosis o no movió el aviso"
notes | grep -q "Metformina" && bad "la notificación de la medicina sigue ahí tras «Ya lo hice»" || ok "la notificación de la medicina se quitó"

for i in $(seq 1 50); do N=$(notes); echo "$N" | grep -q "hora de salir" && echo "$N" | grep -q "Estira" && break; sleep 5; done
echo "$N" | grep -q "Estira" && ok "pausa: salió el aviso (app cerrada)" || bad "pausa: no salió el aviso"
echo "$N" | grep -q "hora de salir" && ok "hora de salir: salió el aviso (app cerrada)" || bad "hora de salir: no salió el aviso"
# 4) reiniciar el teléfono con un recordatorio por sonar a mitad del reinicio
adb shell am force-stop $PKG
seed 100
adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -n $PKG/.BootReceiver >/dev/null 2>&1; sleep 6
adb shell input keyevent HOME
adb shell am kill $PKG
adb shell cmd statusbar collapse
adb reboot
adb wait-for-device
for i in $(seq 1 60); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 4; done
adb root >/dev/null 2>&1; adb wait-for-device; sleep 20
echo "tras reiniciar: alarmas de Capri: $(alarms), reloj $(now)"
echo "== alarmas tras reiniciar =="; adb shell dumpsys alarm 2>/dev/null | grep -B1 -A3 "capri" | head -40
echo "== arranque =="; adb logcat -d 2>/dev/null | grep -i "BootReceiver\|BOOT_COMPLETED\|Agenda\|AndroidRuntime" | grep -i "capri\|Agenda" | tail -15
for i in $(seq 1 40); do N=$(notes); echo "$N" | grep -q "Metformina" && echo "$N" | grep -q "hora de salir" && break; sleep 5; done
echo "$N" | head -30
echo "$N" | grep -q "Metformina" && ok "reinicio: el aviso salió después de reiniciar" || bad "reinicio: el aviso de la medicina no salió tras reiniciar"
echo "$N" | grep -q "hora de salir" && ok "reinicio: hora de salir salió" || bad "reinicio: hora de salir no salió"
shot avisos-reinicio
# 5) lo guardado sigue en su sitio
cfg | python3 -c "import json,sys; c=json.load(sys.stdin); print('claves', len(c)); sys.exit(0 if c.get('name')=='Prueba' and len(c.get('reminders',[]))==3 else 1)" && ok "config.json intacto tras reiniciar" || bad "config.json cambió tras reiniciar"
echo "---- Diag de Capri ----"; adb logcat -d 2>/dev/null | grep -i "agenda\|capri.*W" | tail -15
[ $fail = 0 ] && echo "TODO BIEN" || { echo "HAY FALLAS"; exit 1; }
