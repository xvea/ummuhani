@echo off
rem Pintasan Display TV ruang tunggu (layar 1920x1080, suara panggilan otomatis tanpa disentuh).
rem Keluar dari mode layar penuh: tekan Alt+F4.
set SERVER=https://192.168.1.10
rem "chrome" dicari otomatis oleh Windows (Program Files atau Program Files (x86)).
rem Untuk Microsoft Edge, ganti menjadi: set CHROME=msedge
set CHROME=chrome

start "" %CHROME% --kiosk --autoplay-policy=no-user-gesture-required ^
  --user-data-dir="%LOCALAPPDATA%\AntrianRS\chrome-display" ^
  --no-first-run --noerrdialogs --disable-session-crashed-bubble --disable-translate ^
  "%SERVER%/display"
