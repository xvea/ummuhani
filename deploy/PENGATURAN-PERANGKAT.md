# Pengaturan Perangkat – Kiosk, TV Ruang Tunggu, Loket, dan Printer

Lanjutan dari [PANDUAN-INSTALASI.md](PANDUAN-INSTALASI.md). Semua perangkat memakai **Google Chrome** dan membuka alamat server lewat HTTPS (contoh `https://192.168.1.10`). Sebelum mulai, pasang `rootCA.crt` dari server di setiap perangkat (PANDUAN-INSTALASI.md langkah 8.4).

Pintasan siap pakai ada di folder [`deploy/perangkat/`](perangkat/). Salin file `.bat` yang sesuai ke perangkat, lalu ubah baris `set SERVER=` (dan `set KIOSK_ID=` untuk Kiosk) dengan Notepad. Setiap pintasan memakai profil Chrome tersendiri, sehingga pengaturannya tidak tercampur dengan Chrome biasa.

Agar menyala sendiri saat komputer dinyalakan, tekan `Win + R`, ketik `shell:startup`, lalu salin pintasan `.bat` ke folder yang terbuka.

## 1. Kiosk ambil tiket (layar sentuh + printer thermal 58 mm)

| Pengaturan | Isi |
| --- | --- |
| Pintasan | `deploy/perangkat/kiosk.bat` |
| Alamat | `https://192.168.1.10/kiosk?kiosk=KSK-UMH-01` |
| Mode Chrome | `--kiosk` (layar penuh, tanpa bilah alamat) dan `--kiosk-printing` (tiket langsung tercetak tanpa jendela cetak) |
| Printer | Thermal 58 mm sebagai **printer default** Windows |

**Kiosk ID per perangkat.** Setiap Kiosk diberi ID sendiri lewat `set KIOSK_ID=` di pintasan, misalnya `KSK-UMH-01`, `KSK-UMH-02`. ID boleh berisi huruf, angka, dan tanda minus (maksimal 20 karakter). ID tampil di pojok kanan bawah layar Kiosk, sehingga petugas tahu Kiosk mana yang bermasalah saat ada laporan.

**Pengaturan printer 58 mm (sekali saja):**

1. Pasang driver printer thermal dari pabrikannya.
2. *Settings → Bluetooth & devices → Printers & scanners*: matikan **"Let Windows manage my default printer"**, pilih printer 58 mm → **Set as default**.
3. *Printing preferences* printer 58 mm: pilih ukuran kertas gulungan 58 mm (nama di driver biasanya "58mm", "58(48) x 210mm", atau "Roll Paper 58 x 297 mm"). Bila ada pilihan potong kertas otomatis (*cutter*), aktifkan "potong setelah dokumen".
4. **Atur sekali lewat jendela cetak.** Jalankan Chrome dengan profil Kiosk tetapi tanpa mode kiosk, agar jendela cetak muncul:
   ```bat
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="%LOCALAPPDATA%\AntrianRS\chrome-kiosk" https://192.168.1.10/kiosk
   ```
   Ambil satu tiket. Di jendela cetak pilih printer 58 mm, **More settings → Margins: None**, **hilangkan centang Headers and footers**, lalu Print. Chrome mengingat pilihan ini, dan `--kiosk-printing` memakainya untuk tiket berikutnya.
5. Tutup Chrome, lalu jalankan `kiosk.bat`. Tiket berikutnya langsung tercetak.

Keluar dari mode kiosk: sambungkan keyboard, lalu tekan **Alt+F4**.

## 2. TV ruang tunggu (Display 1920×1080 + suara panggilan)

| Pengaturan | Isi |
| --- | --- |
| Pintasan | `deploy/perangkat/display-tv.bat` |
| Alamat | `https://192.168.1.10/display` |
| Mode Chrome | `--kiosk` dan `--autoplay-policy=no-user-gesture-required` (suara panggilan berbunyi tanpa layar disentuh dulu) |
| Layar | 1920×1080, *Display scale* 100% |

**Suara Bahasa Indonesia.** Jaringan RS tidak punya internet, sehingga suara online seperti "Google Bahasa Indonesia" tidak bisa dipakai. Sistem otomatis memilih suara Bahasa Indonesia yang terpasang di komputer. Bila suara online gagal, panggilan diulang dengan suara bawaan komputer.

1. Windows: *Settings → Time & language → Speech → Manage voices → Add voices →* **Indonesian (Indonesia)**.
2. *Settings → System → Sound*: pastikan keluaran suara mengarah ke speaker/TV yang benar dan volume cukup.
3. Uji: jalankan `display-tv.bat`, lalu minta petugas memanggil satu nomor. Nomor harus tampil dan terdengar "Nomor antrian A, kosong, kosong, satu, silakan menuju Loket satu".
4. Bila nomor tampil tetapi tidak terdengar, cek `pm2 logs antrian-backend` di server dan cari baris `display.audio.error`:
   - `TTS_BLOCKED` berarti pintasan tidak memakai `--autoplay-policy=no-user-gesture-required`, atau layar perlu disentuh sekali ("Aktifkan Audio").
   - `TTS_VOICE_FALLBACK` atau `TTS_PLAYBACK_ERROR` berarti suara Bahasa Indonesia belum bisa dipakai Chrome. Pasang ulang langkah 1. Bila masih tidak terdengar, ganti program di `display-tv.bat` menjadi Microsoft Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, pilihan lain sama), karena Edge memakai suara yang dipasang lewat Settings Windows.

Matikan *screen saver* dan *sleep* di TV/komputer TV (*Settings → System → Power → Screen and sleep: Never*).

## 3. Komputer Petugas Loket dan Admin (printer thermal 80 mm + printer A4)

| Pengaturan | Isi |
| --- | --- |
| Pintasan | `deploy/perangkat/loket.bat` |
| Alamat | `https://192.168.1.10/login` |
| Mode Chrome | Jendela biasa (bukan kiosk), agar jendela cetak bisa memilih printer |
| Layar | 1920×1080 (minimal 1366×768) |

Satu akun hanya bisa dipakai di satu komputer pada saat yang sama. Login di komputer lain membuat sesi di komputer pertama berakhir.

**Bukti Pendaftaran 80 mm** (halaman Pendaftaran → *Simpan & Cetak Bukti Pendaftaran*):

1. *Printing preferences* printer 80 mm: ukuran kertas gulungan 80 mm (contoh "80mm", "80(72) x 297mm", "Roll Paper 80 x 297 mm"), lalu aktifkan potong kertas otomatis bila ada.
2. Saat pertama mencetak, di jendela cetak pilih printer 80 mm, **Margins: None**, dan **hilangkan centang Headers and footers**. Chrome mengingat pilihan ini untuk berikutnya.

**Rekap Antrian (Petugas) dan Laporan Rekap (Admin) A4**:

1. Di jendela cetak pilih printer A4. Rekap Petugas tercetak tegak (*portrait*), Laporan Admin mendatar (*landscape*). Arah kertas sudah diatur sistem.
2. **Hilangkan centang Headers and footers** (agar alamat dan tanggal browser tidak ikut tercetak) dan **centang Background graphics** (agar kotak berwarna ikut tercetak).
3. Untuk menyimpan sebagai PDF, pilih tujuan **Save as PDF**.

Bila Bukti Pendaftaran dan Rekap dicetak dari komputer yang sama, Chrome mengingat printer terakhir. Periksa pilihan printer setiap kali berganti jenis lembar.

## 4. Daftar periksa sebelum hari pertama

- [ ] Semua perangkat membuka `https://<alamat server>` tanpa peringatan sertifikat.
- [ ] Setiap Kiosk punya Kiosk ID berbeda dan tiket tercetak utuh (tidak terpotong kanan/kiri), langsung dipotong.
- [ ] TV menampilkan nomor yang dipanggil dan suaranya terdengar jelas di ruang tunggu.
- [ ] Penanda koneksi Kiosk dan TV hijau; saat kabel jaringan dicabut berubah merah, lalu hijau lagi saat dipasang.
- [ ] Setiap komputer loket bisa mencetak Bukti Pendaftaran 80 mm dan Rekap A4.
- [ ] Setiap petugas punya akun sendiri (Manajemen Pegawai), dengan nomor loket yang sesuai.
- [ ] Backup database harian sudah terjadwal dan sudah dicoba dipulihkan sekali.
