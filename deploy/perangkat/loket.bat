@echo off
rem Pintasan komputer Petugas Loket dan Admin (Chrome biasa agar jendela cetak bisa memilih printer:
rem printer thermal 80 mm untuk Bukti Pendaftaran, printer A4 untuk Rekap).
set SERVER=https://192.168.1.10
set CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe

start "" "%CHROME%" --start-maximized ^
  --user-data-dir="%LOCALAPPDATA%\AntrianRS\chrome-loket" ^
  --no-first-run --disable-translate ^
  "%SERVER%/login"
