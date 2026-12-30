#!/usr/bin/env bash
# Capturas del reloj para el video 1.18: la app real, en español e inglés, con el estado «Capri lista».
pkg=io.github.emmanuelquintana.capri
act=$pkg/io.github.emmanuelquintana.capri.wear.MainActivity
apk=$(ls wear/build/outputs/apk/debug/*.apk | head -1)
mkdir -p vshots
adb install -r "$apk" | tail -1
adb shell dumpsys battery unplug >/dev/null 2>&1
adb shell svc power stayon true >/dev/null 2>&1
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell wm dismiss-keyguard >/dev/null 2>&1
for perm in RECORD_AUDIO POST_NOTIFICATIONS; do adb shell pm grant $pkg android.permission.$perm >/dev/null 2>&1; done
for loc in es en-US; do
  adb shell cmd locale set-app-locales $pkg --locales $loc
  adb shell am force-stop $pkg; sleep 2
  adb shell am start -n $act --ez demo_ready true; sleep 8
  for try in 1 2 3 4 5; do
    adb shell dumpsys activity activities | grep -iE "ResumedActivity" | grep -q wear.MainActivity && break
    sleep 20; adb shell am start -n $act --ez demo_ready true >/dev/null; sleep 6
  done
  sleep 30
  adb exec-out screencap -p > vshots/wear-${loc%%-*}.png
  echo "wear $loc: $(ls -la vshots/wear-${loc%%-*}.png)"
done
