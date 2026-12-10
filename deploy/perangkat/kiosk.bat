@echo off
rem Pintasan Kiosk ambil tiket (komputer Kiosk + printer thermal 58 mm sebagai printer default).
rem Ubah SERVER dan KIOSK_ID untuk setiap perangkat Kiosk, contoh KSK-UMH-01, KSK-UMH-02.
rem Keluar dari mode kiosk: tekan Alt+F4.
set SERVER=https://192.168.1.10
set KIOSK_ID=KSK-UMH-01
rem "chrome" dicari otomatis oleh Windows (Program Files atau Program Files (x86)).
rem Untuk Microsoft Edge, ganti menjadi: set CHROME=msedge
set CHROME=chrome

start "" %CHROME% --kiosk --kiosk-printing ^
  --user-data-dir="%LOCALAPPDATA%\AntrianRS\chrome-kiosk" ^
  --no-first-run --noerrdialogs --disable-session-crashed-bubble --disable-translate ^
  --disable-pinch --overscroll-history-navigation=0 ^
  "%SERVER%/kiosk?kiosk=%KIOSK_ID%"
