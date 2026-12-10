# Panduan Instalasi Server – Sistem Antrian RS Ummu Hani

Panduan ini untuk petugas IT yang memasang sistem antrian di **server jaringan lokal (LAN) rumah sakit**. Sistem tidak membutuhkan internet dan tidak terhubung ke sistem luar.

Pengaturan perangkat Kiosk, TV ruang tunggu, komputer loket, dan printer ada di [PENGATURAN-PERANGKAT.md](PENGATURAN-PERANGKAT.md).

## 1. Gambaran sistem

```
Kiosk, TV, Loket, Admin  ──https://192.168.1.10──►  Nginx (port 443, sertifikat HTTPS)
                                                       │
                     /api/ dan /socket.io/  ◄──────────┤──────────►  semua alamat lain
                             │                                          │
                   Backend Express (127.0.0.1:3001)        Frontend Next.js (127.0.0.1:3000)
                             │
                      MySQL 8 (127.0.0.1:3306)
```

- Backend dan Frontend dijalankan **PM2** sehingga otomatis hidup lagi bila berhenti atau server dinyalakan ulang.
- Perangkat lain hanya membuka **port 443** (dan 80 yang langsung diarahkan ke 443). Port 3000, 3001, dan 3306 tidak dibuka di firewall.
- Contoh alamat server di panduan ini: `192.168.1.10`. Ganti dengan alamat IP tetap server RS.

## 2. Kebutuhan server

| Perangkat lunak | Versi | Keterangan |
| --- | --- | --- |
| Node.js | 22 LTS | Termasuk `corepack` untuk pnpm |
| pnpm | 10 (Backend) & 12 (Frontend) | `corepack enable` – versi dipilih otomatis per folder |
| MySQL | 8.0 | Database `rs_ummu_hani` |
| Nginx | 1.24 atau lebih baru | Reverse proxy + HTTPS |
| PM2 | 5 atau lebih baru | `npm install -g pm2` |
| Git | 2.x | Untuk mengambil dan memperbarui kode |
| mkcert | 1.4 | Membuat sertifikat HTTPS untuk jaringan lokal |

Server **wajib memakai alamat IP tetap** (atur di router/DHCP reservation), karena alamat ini ditulis di sertifikat HTTPS dan di pintasan semua perangkat.

Spesifikasi minimal: 2 core, RAM 4 GB, disk 20 GB.

## 3. Ambil kode

Linux:

```bash
sudo mkdir -p /opt/antrian-rs && sudo chown $USER /opt/antrian-rs
git clone https://github.com/xvea/ummuhani.git /opt/antrian-rs
cd /opt/antrian-rs && git checkout main
```

Windows (PowerShell):

```powershell
mkdir C:\AntrianRS; cd C:\AntrianRS
git clone https://github.com/xvea/ummuhani.git
cd ummuhani; git checkout main
```

Bila server tidak punya akses ke GitHub, salin folder repo dari laptop tim (tanpa folder `node_modules`, `.next`, dan file `.env`).

Selanjutnya, **folder repo** berarti `/opt/antrian-rs` (Linux) atau `C:\AntrianRS\ummuhani` (Windows).

## 4. MySQL

### 4.1 Database dan akun

Masuk sebagai root MySQL (Linux: `sudo mysql`; Windows: MySQL Workbench atau `mysql.exe -u root -p`), lalu jalankan:

```sql
CREATE DATABASE rs_ummu_hani CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'antrian'@'localhost' IDENTIFIED BY 'GANTI_PASSWORD_KUAT';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES,
      CREATE VIEW, SHOW VIEW, TRIGGER, EVENT, CREATE ROUTINE, ALTER ROUTINE, EXECUTE,
      LOCK TABLES, CREATE TEMPORARY TABLES
  ON rs_ummu_hani.* TO 'antrian'@'localhost';

-- Event harian (SDD 2.3) butuh penjadwal event menyala, juga setelah MySQL dinyalakan ulang.
SET PERSIST event_scheduler = ON;

-- MySQL 8 menyalakan binary log, sehingga akun selain root tidak bisa membuat trigger/procedure
-- (error 1419 "You do not have the SUPER privilege and binary logging is enabled").
-- Pilih salah satu: jalankan baris ini, ATAU jalankan `pnpm db:objects` memakai akun root (langkah 5.3).
SET PERSIST log_bin_trust_function_creators = 1;
```

Bila password memuat karakter khusus, tulis di `DATABASE_URL` dalam bentuk ter-encode: `@` → `%40`, `#` → `%23`, `?` → `%3F`.

### 4.2 Catatan Linux dan Windows

- Di **Linux nama tabel peka huruf besar/kecil** (`Pendaftaran` ≠ `pendaftaran`). Sistem ini sudah memakai nama yang konsisten. Yang perlu dihindari adalah memindahkan backup dari MySQL **Windows** ke MySQL **Linux**, karena Windows menyimpan nama tabel dalam huruf kecil. Bila harus pindah, buat database Linux baru lewat langkah 5.3, lalu salin data per tabel.
- Zona waktu MySQL boleh dibiarkan bawaan. Aplikasi menyimpan waktu dalam UTC dan menampilkannya dalam WIB.

## 5. Backend

### 5.1 Pasang dependensi

```bash
cd backend
corepack enable
pnpm install
```

### 5.2 Isi `backend/.env`

Salin `backend/.env.example` menjadi `backend/.env`, lalu isi seperti contoh berikut. **File ini berisi rahasia, jangan dibagikan atau di-commit.**

| Nama | Isi untuk server RS | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | `production` | |
| `HOST` | `127.0.0.1` | Backend hanya menerima koneksi dari Nginx di server yang sama |
| `PORT` | `3001` | Harus sama dengan `proxy_pass` di Nginx |
| `CORS_ORIGINS` | `https://192.168.1.10` | Semua alamat yang dipakai perangkat untuk membuka sistem, pisahkan dengan koma (contoh `https://192.168.1.10,https://antrian.rs.local`). Alamat yang belum didaftarkan ditolak dengan pesan "belum diizinkan mengakses API" |
| `DATABASE_URL` | `mysql://antrian:PASSWORD@localhost:3306/rs_ummu_hani` | |
| `TEST_DATABASE_URL` | (kosongkan) | Hanya untuk tes di laptop tim |
| `JWT_SECRET` | string acak ≥ 32 karakter | Buat dengan `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `8h` | Lama sesi login satu shift |
| `COOKIE_NAME` | `rs_queue_token` | Harus sama dengan `COOKIE_NAME` Frontend |
| `COOKIE_SECURE` | `true` | **Wajib `true` di server HTTPS.** Bila `true` tetapi sistem dibuka lewat `http://`, login seolah berhasil lalu kembali ke halaman login |
| `ANTRIAN_KEMBALI_SETELAH` | `3` | Nomor yang dilewati kembali ke antrean setelah sekian pasien lain dipanggil (angka resmi dari RS) |
| `ANTRIAN_MAKS_LEWATI` | `2` | Dilewati sebanyak ini → status Batal (angka resmi dari RS) |
| `DATA_ENCRYPTION_KEY` | (boleh kosong) | Disiapkan untuk enkripsi data; belum dipakai fitur apa pun |
| `SEED_ADMIN_LOGIN`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | (boleh kosong) | Hanya dipakai `pnpm db:seed`; untuk server RS lebih aman memakai `pnpm admin:create` |
| `SEED_SAMPLE_POLI` | `false` | **`false` di server RS** agar data demo (poli, dokter, pasien fiktif, akun contoh) tidak dibuat |
| `SEED_PETUGAS_PASSWORD` | (kosong) | Hanya untuk data demo |

### 5.3 Buat tabel, objek database, dan akun Admin

```bash
pnpm prisma:deploy      # membuat/memperbarui tabel (aman diulang, tidak menghapus data)
pnpm db:objects         # view rekap, procedure, event, dan trigger (SDD 2.3)
pnpm prisma:generate
pnpm admin:create admin "PasswordAdminKuat" "Administrator RS"
```

- `pnpm db:objects` gagal dengan error 1419 → jalankan `SET PERSIST log_bin_trust_function_creators = 1;` (langkah 4.1), atau jalankan sekali dengan akun root: `DATABASE_URL="mysql://root:...@localhost:3306/rs_ummu_hani" pnpm db:objects`. Sistem tetap berjalan tanpa trigger karena Backend juga mencatat waktu antrian.
- `pnpm admin:create` cukup dipakai sekali untuk **Admin pertama**. Setelah itu Admin bisa menambah Administrator lain dan akun Petugas Loket dari menu **Manajemen Pegawai** (pilih peran saat menambah akun), serta poli, dokter, dan jadwal praktik dari menu **Manajemen Poli**.
- Untuk **demo** (bukan server RS), `SEED_SAMPLE_POLI=true` + `pnpm db:seed` mengisi 6 poli, 6 dokter + jadwal, 5 pasien fiktif, dan akun petugas contoh.

## 6. Frontend

Salin `frontend/.env.example` menjadi `frontend/.env.local`:

| Nama | Isi | Keterangan |
| --- | --- | --- |
| `BACKEND_URL` | `http://127.0.0.1:3001` | Dipakai server Next.js, bukan browser |
| `COOKIE_NAME` | `rs_queue_token` | Sama dengan Backend |
| `NEXT_PUBLIC_RS_NAMA` | `RS Ummu Hani` | Nama di tiket Kiosk dan lembar cetak |
| `NEXT_PUBLIC_RS_ALAMAT` | alamat resmi RS | Alamat di tiket Kiosk dan lembar cetak |
| `NEXT_PUBLIC_KIOSK_CETAK_OTOMATIS` | `true` | Tiket langsung tercetak di Kiosk |
| `NEXT_PUBLIC_TARGET_PELAYANAN_MENIT` | `5` | Target lama pelayanan di loket (angka resmi dari RS) |
| `NEXT_PUBLIC_TARGET_TUNGGU_MENIT` | `15` | Target waktu tunggu pasien (angka resmi dari RS) |

Lalu:

```bash
cd frontend
pnpm install
pnpm build
```

**Setiap kali `.env.local` diubah, jalankan `pnpm build` lagi** lalu `pm2 restart antrian-frontend`, karena isinya ditanam saat build.

## 7. Menjalankan dengan PM2

Dari folder repo:

```bash
npm install -g pm2
pm2 start deploy/ecosystem.config.cjs
pm2 status            # antrian-backend dan antrian-frontend harus "online"
pm2 logs              # melihat log (Ctrl+C untuk keluar)
pm2 save              # simpan daftar layanan
```

Menyala otomatis saat server dinyalakan ulang:

- **Linux:** `pm2 startup` lalu jalankan perintah `sudo env PATH=...` yang ditampilkannya, kemudian `pm2 save`.
- **Windows:** buat tugas di **Task Scheduler** → *Create Task* → *Triggers: At startup* → *Actions: Start a program* `cmd.exe` dengan argumen `/c pm2 resurrect`. Centang *Run whether user is logged on or not*, dan jalankan dengan akun yang sama saat `pm2 save`.

## 8. Sertifikat HTTPS (mkcert)

HTTPS dibutuhkan agar cookie login aman (`COOKIE_SECURE=true`) dan agar browser tidak menampilkan peringatan. Di LAN tanpa domain publik, sertifikat dibuat sendiri dengan **mkcert**, lalu "sertifikat induk"-nya dipasang di setiap perangkat.

1. Pasang mkcert (Linux: `sudo apt install mkcert`; Windows: unduh `mkcert-v1.4.4-windows-amd64.exe` dan ganti namanya menjadi `mkcert.exe`).
2. Di server:
   ```bash
   mkcert -install
   mkcert -cert-file antrian-rs.pem -key-file antrian-rs-key.pem 192.168.1.10 antrian.rs.local localhost
   mkcert -CAROOT      # menampilkan folder rootCA.pem
   ```
3. Pindahkan `antrian-rs.pem` dan `antrian-rs-key.pem` ke `/etc/nginx/ssl/` (Linux) atau `C:\nginx\ssl\` (Windows).
4. Salin `rootCA.pem` dari folder `mkcert -CAROOT` ke flashdisk, ganti namanya menjadi `rootCA.crt`, lalu pasang di **setiap perangkat** (Kiosk, TV, loket, admin): klik dua kali → *Install Certificate* → *Local Machine* → *Place all certificates in the following store* → **Trusted Root Certification Authorities**. **Jangan bagikan `rootCA-key.pem`.**
5. Sertifikat mkcert berlaku ±2 tahun. Catat tanggalnya dan ulangi langkah 2–3 sebelum habis.

## 9. Nginx

Contoh konfigurasi: [`deploy/nginx/antrian-rs.conf`](nginx/antrian-rs.conf). Ganti `192.168.1.10`, `antrian.rs.local`, dan lokasi sertifikat.

**Linux (Ubuntu):**

```bash
sudo apt install nginx
sudo cp deploy/nginx/antrian-rs.conf /etc/nginx/sites-available/antrian-rs
sudo ln -s /etc/nginx/sites-available/antrian-rs /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo ufw allow 80,443/tcp
```

**Windows:**

1. Unduh Nginx (versi *Stable*, zip) dan ekstrak ke `C:\nginx`.
2. Salin `deploy\nginx\antrian-rs.conf` ke `C:\nginx\conf\antrian-rs.conf`. Ubah lokasi sertifikat menjadi `C:/nginx/ssl/antrian-rs.pem` dan `C:/nginx/ssl/antrian-rs-key.pem` (pakai garis miring `/`).
3. Di `C:\nginx\conf\nginx.conf`, hapus blok `server { listen 80; ... }` bawaan, lalu tambahkan `include antrian-rs.conf;` di dalam blok `http { ... }`.
4. Tes dengan `cd C:\nginx; .\nginx.exe -t`, lalu jalankan `start nginx`. Muat ulang setelah mengubah konfigurasi dengan `.\nginx.exe -s reload`.
5. Supaya Nginx menyala saat server dinyalakan ulang, tambahkan tugas Task Scheduler *At startup* yang menjalankan `C:\nginx\nginx.exe` dengan *Start in* `C:\nginx`.
6. Buka port 80 dan 443 di Windows Defender Firewall (*Inbound Rules → New Rule → Port → TCP 80, 443*).

## 10. Uji setelah instalasi

Dari komputer loket (bukan dari server):

1. Buka `https://192.168.1.10/api/health` → tampil `"status":"ok"` tanpa peringatan sertifikat.
2. Buka `https://192.168.1.10/login` → login dengan akun Admin → menu **Manajemen Poli**: buat poli, dokter, dan jadwal praktik, lalu buka poli. **Manajemen Pegawai**: buat akun Petugas Loket.
3. Buka `/display` di TV dan `/kiosk` di Kiosk. Ambil satu tiket → login Petugas → **Panggil Berikutnya** → nomor muncul dan terdengar di TV dalam beberapa detik.
4. `pm2 restart all` → TV dan Kiosk tersambung lagi sendiri (penanda koneksi kembali hijau) tanpa dimuat ulang.

## 11. Backup database

Skrip backup menyimpan seluruh tabel, view, trigger, procedure, dan event setiap hari, lalu menghapus backup yang lebih lama dari 30 hari.

1. Buat file kredensial agar password tidak tertulis di perintah:
   ```ini
   [client]
   user=antrian
   password=PASSWORD_MYSQL
   ```
   Linux: `/etc/antrian-rs/backup.cnf` (`sudo chmod 600`). Windows: `C:\AntrianRS\backup.cnf` (hak baca hanya untuk Administrator).
2. Coba sekali:
   - Linux: `sudo deploy/backup/backup-database.sh` → `/var/backups/antrian-rs/rs_ummu_hani_YYYY-MM-DD_HHMM.sql.gz`
   - Windows: `powershell -ExecutionPolicy Bypass -File deploy\backup\backup-database.ps1` → `D:\Backup\AntrianRS\rs_ummu_hani_YYYY-MM-DD_HHMM.sql.zip` (ubah `-Folder`/`-MysqlDump` bila berbeda)
3. Jadwalkan harian:
   - Linux (`sudo crontab -e`): `30 23 * * * /opt/antrian-rs/deploy/backup/backup-database.sh >> /var/log/antrian-backup.log 2>&1`
   - Windows: Task Scheduler → *Daily 23:30* → `powershell.exe -ExecutionPolicy Bypass -File "C:\AntrianRS\ummuhani\deploy\backup\backup-database.ps1"`
4. Salin backup secara berkala ke tempat lain (NAS/flashdisk), karena backup di disk yang sama hilang bila disk rusak.

**Memulihkan** (hentikan layanan dulu: `pm2 stop all`):

```bash
# Linux
gunzip -c /var/backups/antrian-rs/rs_ummu_hani_2026-12-02_2330.sql.gz | mysql -u root -p rs_ummu_hani
# Windows: ekstrak .zip, lalu
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p rs_ummu_hani -e "source D:/Backup/AntrianRS/rs_ummu_hani_2026-12-02_2330.sql"
```

Lalu jalankan `pm2 start all`. Cobalah memulihkan ke database percobaan sebulan sekali untuk memastikan backup bisa dipakai.

## 12. Memperbarui ke versi baru

```bash
pm2 stop all
# backup dulu (langkah 11)
git pull
cd backend  && pnpm install && pnpm prisma:deploy && pnpm db:objects && pnpm prisma:generate
cd ../frontend && pnpm install && pnpm build
cd .. && pm2 start all
```

Di Windows, `pnpm prisma:generate` gagal bila Backend masih berjalan. Karena itu `pm2 stop all` dijalankan lebih dulu.

## 13. Masalah yang sering terjadi

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| Login "berhasil" tetapi kembali ke halaman login | `COOKIE_SECURE=true` tetapi dibuka lewat `http://` atau port 3000 | Selalu buka `https://alamat-server` |
| Pesan "Alamat https://… belum diizinkan mengakses API" | Alamat belum ada di `CORS_ORIGINS` | Tambahkan ke `backend/.env`, lalu `pm2 restart antrian-backend` |
| Browser menampilkan "Your connection is not private" | `rootCA.crt` belum dipasang di perangkat, atau alamat tidak ada di sertifikat | Langkah 8.4, atau buat ulang sertifikat dengan alamat tersebut |
| Penanda koneksi Kiosk/TV merah terus | Nginx tidak meneruskan WebSocket, atau Backend mati | Cek `pm2 status`, dan pastikan blok `location /socket.io/` ada |
| TV tidak bersuara | Suara Bahasa Indonesia belum terpasang di Windows TV, atau pintasan tanpa `--autoplay-policy` | Lihat PENGATURAN-PERANGKAT.md bagian TV. Log error suara tersimpan di log Backend (`pm2 logs antrian-backend`) |
| `pnpm db:objects` error 1419 | Binary log MySQL 8 | Langkah 4.1 (`log_bin_trust_function_creators`) atau jalankan dengan root |
| Perubahan `.env.local` tidak berpengaruh | Frontend belum di-build ulang | `pnpm build` lalu `pm2 restart antrian-frontend` |
| Petugas tiba-tiba keluar sendiri | Akun yang sama login di komputer lain (satu akun satu sesi) | Setiap petugas memakai akunnya sendiri |
