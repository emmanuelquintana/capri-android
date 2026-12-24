#!/usr/bin/env bash
# ¿Suena de verdad un recordatorio? En un emulador, con la app de depuración: se escribe un recordatorio en su configuración,
# la app se cierra, y se mira que su notificación llegue a la hora. Casos: (A) app cerrada, (B) sin el permiso de alarmas exactas,
# (C) tras reiniciar el emulador (Android 14 quita el permiso de alarmas exactas al reiniciar: la alarma es inexacta y puede llegar casi 3 min tarde), (D) mañana, adelantando el reloj (este no hace fallar la prueba).
pkg=io.github.emmanuelquintana.capri
apk=app/build/outputs/apk/github/debug/app-github-debug.apk
fail=0
adb root >/dev/null 2>&1; adb wait-for-device
sh() { adb shell "$@" | tr -d '\r'; }

echo "=== Android $(sh getprop ro.build.version.release) (API $(sh getprop ro.build.version.sdk))"
adb install -r -g "$apk" | tail -1
sh pm grant $pkg android.permission.POST_NOTIFICATIONS 2>/dev/null
sh appops set $pkg SCHEDULE_EXACT_ALARM allow 2>/dev/null
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 25   # abre una vez: así Android no la trata como «detenida» y le llegan sus avisos

# reminder <id> <texto> <segundos desde ahora | epoch en ms si es >1e12>: lo escribe en su configuración privada, con la app cerrada
reminder() {
  local id=$1 text=$2 at=$3
  if [ "$at" -lt 1000000000000 ]; then at=$(( ($(sh date +%s) + at) * 1000 )); fi
  sh am kill $pkg; sleep 1   # (nunca force-stop: dejaría la app «detenida» y no le llegaría el aviso de encendido)
  adb shell "run-as $pkg cat files/config.json" 2>/dev/null | tr -d '\r' > cfg.json
  python3 - "$id" "$text" "$at" <<'PY'
import json,sys
i,t,at=sys.argv[1],sys.argv[2],int(sys.argv[3])
try: c=json.load(open('cfg.json'))
except Exception: c={}
c['reminders']=[{'id':i,'at':at,'text':t,'made':at-60000}]
json.dump(c,open('cfg.json','w'))
PY
  adb push cfg.json /data/local/tmp/cfg.json >/dev/null
  adb shell "run-as $pkg sh -c 'cat /data/local/tmp/cfg.json > files/config.json'"
  # lo que hace el teléfono al encender: la app recalcula su próxima alarma sin abrirse (la bienvenida no deja que lo haga al abrirla)
  sh am broadcast -a android.intent.action.BOOT_COMPLETED -n $pkg/.BootReceiver >/dev/null
  sleep 8
  echo "alarmas de Capri: $(sh dumpsys alarm | grep -c "$pkg")"
}
# rang <texto> <segundos máximos de espera>: ¿está su aviso en las notificaciones?
rang() {
  local text=$1 wait=$2 t=0
  while [ $t -lt $wait ]; do
    if sh dumpsys notification --noredact | grep -q "$text"; then echo "SUENA: «$text» a los ${t}s"; return 0; fi
    sleep 5; t=$((t+5))
  done
  echo "NO LLEGÓ: «$text» en ${wait}s"; sh dumpsys notification --noredact | grep -i "$pkg" | head -5; return 1
}

echo "=== A) app cerrada, recordatorio a 2 minutos"
reminder a "PRUEBA-A-cerrada" 120
rang "PRUEBA-A-cerrada" 200 || fail=1

echo "=== B) sin el permiso de alarmas exactas: debe sonar igual"
sh appops set $pkg SCHEDULE_EXACT_ALARM deny 2>/dev/null
reminder b "PRUEBA-B-sin-exactas" 120
rang "PRUEBA-B-sin-exactas" 400 || fail=1
sh appops set $pkg SCHEDULE_EXACT_ALARM allow 2>/dev/null

echo "=== C) tras reiniciar el emulador"
reminder c "PRUEBA-C-reinicio" 270
adb reboot
adb wait-for-device
until [ "$(sh getprop sys.boot_completed)" = "1" ]; do sleep 3; done
adb root >/dev/null 2>&1; adb wait-for-device; sleep 5
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do n=$(sh dumpsys alarm | grep -c "$pkg"); [ "$n" -gt 0 ] && break; sleep 5; done
echo "reiniciado; alarmas de Capri a los $((i*5))s: $n"
echo "diagnóstico: $(sh dumpsys package $pkg | grep -E 'stopped=|firstInstallTime' | tr -s ' ' | tr '\n' ' ')"
adb logcat -d | grep -E "BOOT_COMPLETED|BootReceiver|Agenda|agenda:" | head -8
if ! rang "PRUEBA-C-reinicio" 480; then
  fail=1
  echo "hora del teléfono: $(sh date) (epoch $(sh date +%s)); el recordatorio era para epoch $(sh grep -o '"at":[0-9]*' /dev/null 2>/dev/null)"
  adb shell "run-as $pkg cat files/config.json" | head -c 400; echo
  sh dumpsys alarm | grep -B1 -A4 "$pkg" | head -40
  adb logcat -d | grep -iE "capri|agenda|Fire" | grep -viE "BootReceiver: (Copy|Check)|NotificationService" | tail -25
fi

echo "=== D) mañana, adelantando el reloj (no bloquea)"
if [ "$(adb shell id -u | tr -d '\r')" = 0 ]; then
  tomorrow=$(( ($(sh date +%s) + 86400) * 1000 ))
  reminder d "PRUEBA-D-manana" $tomorrow
  echo "D: alarma de Capri antes de mover el reloj:"; sh dumpsys alarm | grep -A3 "Alarm{.*$pkg" | grep -E "origWhen|tag=" | head -6
  sh settings put global auto_time 0; sh settings put global auto_time_zone 0
  echo "D: hora antes: $(sh date) ($(sh date +%s))"
  target=$(( tomorrow / 1000 - 45 ))
  sh date @$target || sh toybox date -D %s $target || sh date -s @$target
  echo "D: hora después: $(sh date) ($(sh date +%s)); esperaba epoch $target"
  sh am broadcast -a android.intent.action.TIME_SET >/dev/null 2>&1
  sleep 20
  echo "D: alarma de Capri tras mover el reloj:"; sh dumpsys alarm | grep -A3 "Alarm{.*$pkg" | grep -E "origWhen|tag=" | head -6
  rang "PRUEBA-D-manana" 240 || { echo "D no sonó (informativo)"; adb logcat -d | grep -iE "agenda:|reminders:|capri.*Fire" | tail -8; }
else
  echo "D omitido: este emulador no deja adb root"
fi

adb exec-out screencap -p > shot-recordatorio.png 2>/dev/null
adb logcat -d | grep -E "agenda:|reminders:|AndroidRuntime: FATAL" | head -10
exit $fail
