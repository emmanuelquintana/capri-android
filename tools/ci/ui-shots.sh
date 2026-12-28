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
tap "dejar como está"
sleep 1
for n in 1 3 4 5 2 6 7; do
  adb shell am start -n $PKG/.MainActivity --ei tab $n >/dev/null
  shot 17-tab-$n 3
  for d in 1 2 3; do
    adb shell input swipe 500 1700 500 600 500
    shot 17-tab-$n-d$d 1
  done
done
# 1.17.0: «Probar mi configuración» with Capri OFF (her service stopped): the bars must fill in the app's own window, and she must not start
adb shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null
adb shell am force-stop $PKG
sleep 2
adb shell am start -n $PKG/.MainActivity --ei tab 1 >/dev/null
sleep 3
tapdown "probar mi configuración" 14
shot 18-selftest-ask 1
shot 18-selftest-mic 1
sleep 1
shot 18-selftest-mic2 1
sleep 3
shot 18-selftest-ai 1
sleep 8
shot 18-selftest-done 2
adb shell dumpsys activity services $PKG | grep -c "CapriService" | sed 's/^/capri service lines after the test (0 = she stayed off): /'
tap "cerrar"
for sub in voice ai personal perms her phone persona screen modes player news home guides report; do
  adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub $sub >/dev/null
  shot 17-sub-$sub 3
  adb shell input swipe 500 1700 500 700 500
  shot 17-sub-$sub-d1 1
done
# (1.18) every page of the 30 improvements: find its row in Mi Capri › Funciones (or Personalizar for her room), tap it,
# and say whether a page opened. «WALK ok/FAIL id» lines are the table.
walk() { # id, title-in-the-app-language, tab, swipes
  adb shell am start -n $PKG/.MainActivity --ei tab "$3" >/dev/null
  sleep 3
  tapdown "$2" "${4:-14}"
  sleep 4
  if adb shell dumpsys activity activities | grep -i "topResumedActivity\|mResumedActivity" | grep -q "PageActivity"; then echo "WALK ok $1"; else echo "WALK FAIL $1"; fi
  shot "30-page-$1" 2
  adb shell input keyevent KEYCODE_BACK
  sleep 1
}
LOC=$(adb shell getprop persist.sys.locale | tr -d '\r'); echo "walk locale: $LOC"
for entry in "room|Her room|4" "room2|Her room|3" "friends|Friends|3" "widgets|My widgets|3" "moments|Moments|3" "journal|Diary|3" "mood|Your mood|3" "breathe|Breathe together|3" "stories|Bedtime stories|3" "cook|Cooking|3" "school|School|3" "meetings|Class and meeting notes|3" "care|Care for your money|3" "bills|Bills and budget|3" "meds|Medicines|3" "leave|Leave time|3" "breaks|Active breaks|3" "calendar|My agenda|3" "lists|Lists|3" "habits|Habits|3" "routines|Routines|3" "automations|Automations|3" "places|Where I left things|3"; do
  IFS='|' read -r id title tab <<< "$entry"
  walk "$id" "$title" "$tab" 16
done
# (1.17) a guide open on its first step (the Guías page itself is shot above, with its scroll)
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub guides --es guide ia >/dev/null
shot 17-guide-open 4
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub guides >/dev/null
# (1.17) Ajustes with «Avanzado» open (the card folded by default): its rows, and the one below
adb shell am start -n $PKG/.MainActivity --ei tab 6 >/dev/null
tapdown "más ajustes" 6
shot 17-advanced-open 2
adb shell input swipe 500 1700 500 900 500
shot 17-advanced-open-d1 1
# 1.11.0: the guided tour of what's new (tour.json), from Novedades › «Ver lo nuevo» (after an update it asks by itself)
tap "novedades"
tapdown "ver lo nuevo (recorrido)" 6
shot 11c-tour-ask 2
tap "sí, muéstrame"
for i in 1 2 3 4 5 6 7; do
  shot "11d-tour-$i" 2
  if [ $i -lt 7 ]; then tap "siguiente"; else tap "listo"; fi
done
sleep 1
adb shell input swipe 500 600 500 1800 300
# 1.11.0: the app opens on her chat; Novedades is the second tab
tap "novedades"
shot 12a-news 2
adb shell input swipe 500 1800 500 600 300
shot 12-main-scrolled 2
# 1.11.0: Comunidad and Comandos are tabs again; «Tú» is Ajustes › Ajustes personales
tap "comunidad"
shot 12b-community-tab 2
tap "comandos"
shot 12c-commands-tab 2
tap "ajustes"
shot 12d-settings-menu 2
# 1.17: every screen of Ajustes by intent (the old taps looked for rows that moved), then the folded parts inside voice and account
for k in perms ai persona screen modes phone news home player report; do
  adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub $k >/dev/null
  shot "12-set-$k" 2
done
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub voice >/dev/null
shot 12j-set-voice 2
adb shell input swipe 500 1800 500 900 300
sleep 1
tap "sus oídos"
shot 12k-voice-ears 2
adb shell input swipe 500 1800 500 700 300
shot 12k2-voice-ears-down 2
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub personal >/dev/null
shot 13-you-tab 2
tap "cuenta"
shot 13-account 2
adb shell input swipe 500 1800 500 700 300
shot 13a-you-more 2
tap "personalizar"
shot 13b-style-tab 2
# 1.8: the wardrobe's presentation, first in Personalizar
adb shell input swipe 500 1800 500 700 300
shot 14w-settings-wardrobe 2
# 1.8.1: her Vestuario as a screen of its own (ClosetActivity), then back
tap "abrir su vestuario"
shot 14x-closet 12
echo "--- closet: crashes and its log"; adb logcat -d -b crash | tail -40; adb logcat -d | grep -iE "closet|AndroidRuntime|ActivityTaskManager: START" | tail -25
adb shell input keyevent KEYCODE_BACK
sleep 2
adb shell input swipe 500 1800 500 700 300
shot 13c-style-more 2
tap "ajustes"
shot 14-settings-tab 2
# the app in another language (Ajustes › Idioma y su IA), then back to the phone's
tap "idioma y su ia"
tapdown "français" 10
shot 14f-french 4
tap "nouveautés"
tap "changements"
shot 14g-french-news 2
tap "réglages"
sleep 2
tap "langue et son ia"
tapdown "automatique" 10
sleep 4
# what she remembers about you (empty on a fresh install), in Ajustes › Ajustes personales
tap "ajustes personales"
adb shell input swipe 500 1800 500 900 300
shot 14m-memory 3
# 1.11.0: the games' tab and her chat (Comandos behind its «?»)
tap "juegos"
shot 14a-games-tab 2
tap "conecta 4"
shot 14a2-connect4 4
adb shell input keyevent KEYCODE_BACK
sleep 2
# 1.13.0: the music tab
adb shell am start -n $PKG/.MainActivity --ei tab 5 >/dev/null
shot 14n-music-tab 5
tap "spotify"
shot 14n2-music-spotify 3
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub player >/dev/null
shot 14n4-player-settings 3
tap "conectar spotify"
shot 14n5-player-guide 3
tap "chat"
shot 14b-chat-tab 2
tap "¿qué le puedo pedir?"
shot 14c-commands 2
tap "novedades"
adb shell input swipe 500 1800 500 600 300
shot 14d-news-folded 2
tap "cambios"
shot 14e-news-open 2
adb shell input swipe 500 600 500 1800 300
tap "novedades"
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell input swipe 500 600 500 1800 300
tap "iniciar capri"
shot 15-capri-on 14
adb shell input keyevent KEYCODE_HOME
shot 16-capri-home 6
# her quick menu (as holding her, or her notification's "menu"), all her settings, her AI in two steps
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.MENU
shot 16b-quick-menu 4
tap "todos los ajustes"
shot 16c-all-settings 3
tap "modelo de ia"
shot 16d-ai-model 4
adb shell input tap 20 200
sleep 2
adb shell input tap 20 200
# her chat (as "Talk to her" in her menu: a debug build lets adb ask her service), then typing
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.CHAT
shot 17-chat 12
# what her panel says (her WebView's text, as accessibility sees it)
dump; python3 - <<'PY2'
import re
xml = open('/tmp/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?class="([^"]*)"[^>]*?package="([^"]*)"[^>]*?bounds="([^"]*)"', xml):
    if 'capri' in m.group(3) and (m.group(1) or 'EditText' in m.group(2)):
        print('ui:', m.group(2), repr(m.group(1)), m.group(4))
PY2
# her text box, tapped the way you'd tap it
python3 - <<'PY2' > /tmp/xy
import re
xml = open('/tmp/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*?class="android.widget.EditText"[^>]*?package="[^"]*capri[^"]*"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
    x1, y1, x2, y2 = map(int, m.groups()); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY2
[ -s /tmp/xy ] || echo "386 564" > /tmp/xy # where her box is on this screen (17-chat), if accessibility doesn't say
adb shell input tap $(cat /tmp/xy); echo "tapped her box at $(cat /tmp/xy)"
sleep 3
for k in H O L A; do adb shell input keyevent KEYCODE_$k; sleep 1; done
shot 18-typing 2
adb shell input keyevent KEYCODE_L
shot 19-typed-l 3
adb shell input text "choom"
shot 20-typed-text 3
adb shell input tap 1040 1300 # away from her (above the keyboard, beside her): her chat closes, the keyboard goes
shot 21-tap-away 3
# typing in another app (the launcher's search) with her on screen: its keyboard over her
adb shell input tap 300 2280
sleep 3
adb shell input text "hola"
shot 22-other-app 3
# her ears: the microphone allowed, "Activar" in Ajustes, then what she'd hear (a debug build lets
# adb hand her service the words: the emulator has no microphone)
adb shell input keyevent KEYCODE_BACK
adb shell pm grant $PKG android.permission.RECORD_AUDIO
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub voice # straight to Ajustes › Ajustes de voz
sleep 4
shot 23v-voice-screen 2
# 1.12.3: Fish Audio's key box, with «Pegar» beside the line
tapdown "poner mi clave" 8
shot 23v2-fish-key 2
adb shell input keyevent KEYCODE_BACK; sleep 1
adb shell am start -n $PKG/.MainActivity --ei tab 6 --es sub voice
sleep 3
adb shell input swipe 500 1800 500 700 300
shot 23w-voice-engines 2
adb shell input swipe 500 1800 500 700 300
shot 23x-voice-more 2
for i in 1 2 3 4 5 6 7 8 9 10; do adb shell input swipe 500 1800 500 700 150; done
shot 23-voice-card 2
adb shell input swipe 500 1800 500 700 300
shot 23b-settings-more 2
adb shell input swipe 500 1800 500 700 300
shot 23c-settings-more 2
adb shell input swipe 500 1800 500 700 300
shot 23d-settings-more 2
adb shell input swipe 500 1800 500 700 300
shot 23e-settings-end 2
for i in 1 2 3 4 5 6 7 8; do adb shell input swipe 500 700 500 1800 200; done
tapdown "activar" 14
shot 24-voice-on 3
adb shell input keyevent KEYCODE_HOME
sleep 4
hear() { adb shell am start-foreground-service -n $PKG/.CapriService -a capri.HEAR --es text "'$1'" >/dev/null; }
hear "Capri"
shot 25-heard-name 3
hear "Capri qué hora es"
shot 26-heard-time 3
hear "Capri prende la linterna"
shot 27-heard-torch 3
hear "Capri escóndete"
shot 28-heard-hide 4
hear "Capri ven"
shot 29-heard-back 4
# her icon mode: only her mask, still talking; then back out
hear "Capri modo ícono"
shot 30-icon 9
hear "Capri sal del ícono"
shot 31-icon-off 8
# her wardrobe, by voice; a tap above it closes it. Then the secret (wedding.js), said out loud
hear "Capri abre tu vestuario"
shot 32-wardrobe 9
adb shell input tap 540 300
sleep 2
hear "Capri cásate conmigo"
shot 33-wedding-gasp 2
shot 34-wedding-yes 5
shot 35-wedding-veil 6
# 1.9.0: her sign that she's listening (her name alone), her reaction to music playing, something
# shared with her, "tradúceme esto", streaming mode on and off
adb shell input tap 540 300
sleep 2
hear "Capri"
shot 36-hearing 2
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.SENSE --ez sound true --es kind '""' >/dev/null
shot 37-react-music 14
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.SENSE --ez sound false --es kind '""' >/dev/null
adb shell am start -n $PKG/.ShareActivity -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "'mira esto, choom'" >/dev/null
shot 38-share-text 12
# her class reminder (Agenda.kt), with her special notification and her face in the status bar
adb shell am start-foreground-service -n $PKG/.CapriService -a capri.AGENDA >/dev/null
sleep 3
adb shell cmd statusbar expand-notifications
shot 39-agenda 3
adb shell cmd statusbar collapse
adb shell input keyevent KEYCODE_BACK
adb shell input tap 540 300
sleep 2
hear "Capri tradúceme esto al inglés"
shot 39-translate 14
adb shell input keyevent KEYCODE_BACK
adb shell input tap 540 300
sleep 2
hear "Capri modo streaming"
shot 40-streaming 5
adb shell input keyevent KEYCODE_BACK
hear "Capri quita el modo streaming"
shot 41-streaming-off 4
adb logcat -d -s capri capri-js | grep -iE "share|stream|webgl|GPU|picture|busy|answered instead|in front" | tail -20
adb shell dumpsys activity services $PKG | grep -iE "foregroundServiceType|types=" | head -4
adb logcat -d | grep -iE "capri|chromium|torch" | grep -viE "regions|keyboard" | tail -40
adb shell dumpsys window windows | grep -E "Window #" | head -16
adb shell dumpsys window windows | grep -E "Window #|mFrame=|mAttrs=.*ty=" | grep -B1 -A1 -iE "capri|InputMethod" | head -40
adb shell wm size; adb shell wm density
adb logcat -d -s capri capri-js chromium | grep -v "regions" | tail -80
adb logcat -d -s capri | grep -E "keyboard|size|regions" | tail -30
# (1.17) the chat's header with its three round buttons (call, search, campanita): at this width, then on a narrow screen (320 dp) in German
# (the longest words), the call button and the title and «Dormida · escríbele para despertarla» must not crowd each other
chatopen() { # $1: extra args; a fresh process, straight on her chat, given time to settle
  adb shell am force-stop $PKG
  sleep 2
  adb shell am start -n $PKG/.MainActivity --ei tab 0 $1 >/dev/null
  sleep 3
}
chatopen "--ez chatHide false"
shot 19-chat-header 2
adb shell cmd locale set-app-locales $PKG --locales de-DE
adb shell wm size 640x1138; adb shell wm density 320
chatopen "--ez chatHide false"
shot 19-chat-header-de-narrow 2
adb shell wm size reset; adb shell wm density reset
adb shell cmd locale set-app-locales $PKG --locales es-ES
# «Sin Capri en el chat» on: no Capri sitting by the line to write in
chatopen "--ez chatHide false"
shot 19-chat-sit-visible 2
chatopen "--ez chatHide true"
shot 19-chat-sit-hidden 2
# the setting must stay after closing and opening the app: a fresh process, no extra, still without her
chatopen ""
shot 19-chat-sit-hidden-after-restart 2
chatopen "--ez chatHide false"
# her memory: idle on the home screen for a while, then what Android says she uses (PSS, MB)
adb shell input keyevent KEYCODE_HOME
sleep 45
echo "===MEMINFO==="
for i in 1 2 3; do
  app=$(adb shell pidof $PKG | tr -d '\r')
  web=$(adb shell top -b -n 1 | grep sandboxed_process | awk '{print $1}' | head -1)
  a=$(adb shell dumpsys meminfo $app | grep "TOTAL PSS" | awk '{print $3}')
  # Android lists RSS first, then PSS: the second match is her web engine's PSS
  w=$(adb shell dumpsys meminfo | grep "K: com.google.android.webview:sandboxed" | sed -n 2p | awk '{print $1}' | tr -d 'K,:')
  w=${w:-0}; a=${a:-0}
  echo "pss app=$a web=$w total=$(( (a + w) / 1024 )) MB"
  sleep 10
done
t1=$(adb shell cat /proc/$app/stat | awk '{print $14+$15}'); w1=$(adb shell cat /proc/$web/stat | awk '{print $14+$15}')
sleep 30
t2=$(adb shell cat /proc/$app/stat | awk '{print $14+$15}'); w2=$(adb shell cat /proc/$web/stat | awk '{print $14+$15}')
echo "cpu ticks in 30 s idle: app=$((t2 - t1)) web=$((w2 - w1)) (100 per second = one core)"
adb shell dumpsys gfxinfo $PKG reset >/dev/null
sleep 20
echo "frames drawn in 20 s idle:"; adb shell dumpsys gfxinfo $PKG | grep -E "Total frames" | head -2
adb shell top -b -n 1 -H -p $app | head -20
echo "===END MEMINFO==="
# (1.17) the welcome's size page and the update popup on a SMALL screen (720x1280 at 240 dpi): fresh data, same walk as above
adb shell wm size 720x1280; adb shell wm density 240
adb shell pm clear $PKG >/dev/null
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell cmd locale set-app-locales $PKG --locales es-ES
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 8; tap "wait"
tap "empezar"
adb shell input text "Emma"
tap "siguiente"
shot 19-small-size 3
tap "mini"
shot 19b-small-size-mini 2
tap "siguiente"
tap "omitir"
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
tap "siguiente"
adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
tap "iniciar"
shot 19c-small-main 3
tap "ahora no"
tap "dejar como está"
# as for someone who UPDATES: she has never been asked her size (the app is stopped first: prefs are cached while it runs)
adb shell am force-stop $PKG
adb shell run-as $PKG sed -i '/sizeAsked/d' shared_prefs/app.xml
adb shell am start -n $PKG/.MainActivity >/dev/null
sleep 8
shot 19d-small-popup 2
adb shell input swipe 360 900 360 500 300
shot 19e-small-popup-down 1
adb shell wm size reset; adb shell wm density reset
# (1.17) the whole welcome in German and Russian (the longest texts) on the small screen, fresh data each time
for loc in de-DE ru-RU; do
  case $loc in
    de-DE) START="los"; NEXT="weiter";;
    ru-RU) START="начать"; NEXT="далее";;
  esac
  adb shell wm size 720x1280; adb shell wm density 240
  adb shell pm clear $PKG >/dev/null
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
  adb shell cmd locale set-app-locales $PKG --locales $loc
  adb shell am start -n $PKG/.MainActivity >/dev/null
  sleep 8; tap "wait"
  shot "20-$loc-boot" 8
  tap "$START"
  shot "20-$loc-name" 5
  tap "$NEXT"
  shot "20-$loc-size" 4
  tap "$NEXT"
  shot "20-$loc-voice" 4
  tap "$NEXT"
  shot "20-$loc-perms" 4
  adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
  tap "$NEXT"
  shot "20-$loc-done" 5
  adb shell appops set $PKG SYSTEM_ALERT_WINDOW deny
done
adb shell wm size reset; adb shell wm density reset
adb shell cmd locale set-app-locales $PKG --locales es-ES
