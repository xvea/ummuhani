# Backend – Sistem Antrian RS Ummu Hani

Backend Sistem Antrian RS Ummu Hani Purbalingga: REST API dan Socket.io untuk Kiosk, Display TV, Panel Loket, dan Panel Admin. Acuan: SRS v1.0.5 dan SDD v1.0.3.

## Teknologi

- Node.js 18+ (JavaScript ES Modules), pnpm
- Express 5, Socket.io 4, `jsonwebtoken`, `bcrypt`, `cors`, `dotenv`
- Prisma ORM 6 + MySQL 8

## 1. Instalasi lokal

```bash
pnpm install
cp .env.example .env
```

Isi `.env` (penjelasan tiap variabel ada di `.env.example`):

- `DATABASE_URL` – database development, contoh `mysql://root:PASSWORD@localhost:3306/rs_ummu_hani`. Karakter khusus di password di-encode (`?` → `%3F`, `@` → `%40`, `#` → `%23`).
- `TEST_DATABASE_URL` – database khusus tes otomatis, nama wajib berakhiran `_test`.
- `JWT_SECRET` – string acak minimal 32 karakter.
- `SEED_ADMIN_PASSWORD` dan `SEED_PETUGAS_PASSWORD` – password akun admin dan akun demo petugas loket.
- `CORS_ORIGINS` – alamat Frontend yang boleh mengakses API. Bila sistem dibuka dari perangkat lain (Kiosk, TV, loket), tambahkan alamat IP server Frontend. Alamat yang belum terdaftar ditolak dengan status 403.
- `COOKIE_SECURE` – isi `true` bila sistem dibuka lewat HTTPS, agar cookie sesi hanya dikirim lewat koneksi aman.

## 2. Database

Struktur database dikelola lewat migrasi Prisma di `prisma/migrations/` (ikut di-commit). Setiap perubahan `prisma/schema.prisma` wajib disertai migrasi baru.

```bash
pnpm prisma:deploy     # menerapkan migrasi yang belum dijalankan (tidak pernah menghapus data)
pnpm prisma:generate   # memperbarui Prisma Client setelah schema berubah
pnpm db:seed           # mengisi data demo
```

Catatan:

- Gunakan `pnpm prisma:migrate` (`prisma migrate dev`) hanya saat membuat migrasi baru di database development. Jangan menyetujui tawaran reset database bila berisi data yang masih dipakai.
- View `vw_rekap_antrian_harian` dibuat oleh migrasi, tidak memerlukan `mysql` CLI. Waktu tunggu = tiket diambil → dipanggil ke loket; durasi layanan = dipanggil → selesai di loket.
- Pencatatan waktu dan penomoran tiket dilakukan kode Backend (tanpa trigger, stored procedure, atau event MySQL), sehingga mudah dipindahkan ke server dan database rumah sakit.
- Tanggal operasional memakai zona waktu WIB; Prisma menyimpan waktu dalam UTC.

### Data demo (`pnpm db:seed`)

Data demo mengikuti desain Figma dan hanya untuk development serta demo. Nama, jumlah, dan urutan poli yang sebenarnya diatur Admin RS lewat Manajemen Poli.

| Urutan | Kode | Huruf | Poli | Status awal |
| --- | --- | --- | --- | --- |
| 1 | UMUM | A | Poli Umum | Buka |
| 2 | ANAK | B | Poli Anak | Buka |
| 3 | OBGYN | C | Poli Kandungan (Obgyn) | Buka |
| 4 | INTERNA | D | Poli Penyakit Dalam | Buka |
| 5 | MATA | E | Poli Mata | Tutup |
| 6 | BEDAH | F | Poli Bedah Umum | Tutup |

Seed juga membuat 6 dokter beserta jadwal praktik, 5 contoh pasien lama (No. RM `000001`–`000005`, data fiktif untuk mencoba menu Pasien Lama), akun petugas `siti.loket1`, `dewi.loket2`, `budi.loket3` (Loket 1–3) dan `rina.loket4` (nonaktif), serta akun admin dari `.env`. Seed boleh dijalankan ulang; data demo akan kembali ke kondisi awal. Untuk database rumah sakit isi `SEED_SAMPLE_POLI=false`. Admin juga dapat dibuat manual:

```bash
pnpm admin:create admin 'PasswordAman123!' 'Administrator'
```

## 3. Menjalankan server

```bash
pnpm dev
```

- Health: `GET http://localhost:3001/api/health`
- Kesiapan database: `GET http://localhost:3001/api/health/ready`

## 4. Login dan sesi

- `POST /api/auth/login` dengan `{ login, password, grupuser }`. `login` boleh username atau NIP; `grupuser` (`petugas`/`admin`) adalah tab yang dipilih di halaman Login dan dicek sebelum sesi dibuat.
- Login berhasil membuat cookie sesi **HttpOnly** (`COOKIE_NAME`) yang umurnya sama dengan token (`JWT_EXPIRES_IN`), dan mencatat `terakhir_login`. Satu akun hanya punya satu sesi aktif: login di perangkat lain mengakhiri sesi sebelumnya.
- Password salah atau akun tidak ada → 401 `Login Gagal`. Akun nonaktif (`aktif = 0`) → 403 dan sesinya yang sedang berjalan ikut berakhir.
- `GET /api/auth/me` mengembalikan data pengguna yang sedang login. `POST /api/auth/logout` menghapus sesi dan cookie, tetap berhasil walaupun sesi sudah kedaluwarsa.
- Endpoint petugas/admin (termasuk `GET /api/pasien/:norm`) menerima cookie sesi atau header `Authorization: Bearer <token>`. Token tidak dikirim di isi respons login (hanya di cookie HttpOnly).

## 5. Alur antrian

Satu tiket, satu kali panggilan ke loket (status mengikuti SDD Bab 8: `waiting` → `called` → `done` atau `skipped`, ditambah `cancelled` = Batal untuk nomor yang dilewati berulang kali):

1. Kiosk memanggil `GET /api/kiosk` (publik, tanpa data pasien): jumlah antrian menunggu BPJS/UMUM dan daftar poli (Buka dulu, lalu urutan dari Admin) beserta dokter, jadwal praktik hari ini, kuota, dan sisa kuota. Tiket diambil lewat `POST /api/antrian` dengan `{ poli, jenisantrian, kunci }`:
   - `jenisantrian` disimpan `BPJS` atau `UMUM` (nilai lain ditolak 400).
   - Poli tutup ditolak (`POLI_CLOSED`). Poli yang kuota hari ini habis ditolak (`POLI_FULL`). Kuota = jumlah kuota jadwal dokter yang hadir hari ini dan kuota poli; bila keduanya ada, dipakai yang lebih kecil.
   - `kunci` (8–64 huruf/angka/tanda minus) dibuat Kiosk sekali untuk setiap pasien. Permintaan berulang dengan kunci yang sama dalam 2 menit mengembalikan tiket yang sama (200), sehingga sentuhan ganda tidak membuat dua tiket.
   - Respons memuat `sisa_antrian`: jumlah tiket yang masih menunggu di depan pada antrean loket bersama.
2. Nomor tiket = huruf antrian poli + 3 digit, contoh `A-033`, dihitung per poli per tanggal. `kodebooking` (contoh `20261128-A-033`) unik lintas hari dan menjadi kunci ke `Task_Antrian`.
3. Petugas loket memanggil (`POST /api/antrian/panggil`, tanpa isi) dari **satu antrean bersama untuk semua poli**: yang dipanggil adalah tiket menunggu yang diambil paling awal. Poli penugasan petugas tidak membatasi panggilan; `{ "poli": "ANAK" }` hanya dipakai bila petugas sengaja memfilter satu poli. Waktu dipanggil (`task2`), petugas, dan nomor loket dicatat. Panggil ulang menambah jumlah panggilan.
   - Satu loket hanya punya satu antrian aktif: selama masih ada nomor yang dipanggil, Panggil berikutnya ditolak (409) sampai nomor itu Selesai atau Dilewati.
   - Beberapa loket yang menekan Panggil bersamaan selalu mendapat nomor berbeda; bila tinggal satu tiket, loket yang lain menerima "Tidak ada antrian menunggu".
   - Panggil Ulang, Lewati, dan Selesai hanya bisa dilakukan loket yang memanggil nomor tersebut (atau petugas yang memanggilnya bila nomor loketnya dipindah Admin); loket lain menerima 403 "Antrian A-001 sedang dilayani Loket 01".
   - **Nomor yang dilewati** (`POST /api/antrian/:tiketreg/lewati`) tidak langsung hilang. Setelah `ANTRIAN_KEMBALI_SETELAH` pasien lain dipanggil (bawaan 3, Panggil Ulang tidak dihitung), nomor itu otomatis kembali `waiting` di urutan aslinya, jadi biasanya menjadi nomor berikutnya. Setelah dilewati `ANTRIAN_MAKS_LEWATI` kali (bawaan 2), statusnya `cancelled` (Batal) dan tidak kembali lagi. `GET /api/antrian` menambahkan `kembali_dalam` (sisa pasien sebelum kembali) dan `maks_lewati` pada nomor yang dilewati.
   - **Panggil langsung** (`POST /api/antrian/:tiketreg/panggil-langsung`): bila pasien yang nomornya dilewati datang ke loket, petugas loket mana pun bisa langsung memanggil nomor itu (status Dilewati, atau sudah kembali menunggu setelah dilewati). Nomor Batal tidak bisa dipanggil lagi.
   - Saat nomor yang pernah dilewati dipanggil lagi, `task2` diganti dengan waktu panggilan itu, karena pelayanan loket baru dimulai saat pasien datang.
4. Di halaman Pendaftaran, petugas mencari pasien lama dengan `GET /api/pasien?cari=...` (No. RM, NIK, No. BPJS, atau nama minimal 3 huruf; No. RM pendek dilengkapi nol, contoh `12` → `000012`; paling banyak 10 hasil, nomor yang persis cocok di urutan teratas). `GET /api/pasien/:norm` mengembalikan data lengkap pasien. Pasien baru mendapat **No. RM otomatis 6 digit berurutan** (`000001`, `000002`, …), tetap berbeda walaupun beberapa loket menyimpan bersamaan. NIK wajib 16 digit dan No. Kartu BPJS 13 digit; NIK atau No. BPJS yang sudah dipakai pasien lain ditolak (409) dengan No. RM pemiliknya agar petugas memakai menu Pasien Lama. Tidak ada pemeriksaan ke sistem luar (Dukcapil/BPJS); petugas memeriksa KTP dan kartu pasien.
   - Pilihan dokter: `GET /api/poli/:kode_poli/dokter-hari-ini` (petugas/admin) – hanya dokter poli itu yang punya jadwal praktik hari ini, dengan jam praktik dan tanda `hadir`; dokter yang hadir di urutan atas.
   - Simpan: `PUT /api/antrian/:tiketreg/pendaftaran` dengan `{ pasien: { mode: 'lama'|'baru', norm, nama, nik, no_bpjs, tgllahir, jenis_kelamin, telp, alamat }, jenisantrian, dokter, keterangan }`. Hanya untuk tiket yang **sedang dipanggil loket ini**; tiket baru tidak pernah dibuat di sini. Poli dan tanggal mengikuti tiket; penjamin boleh diganti (BPJS wajib No. Kartu BPJS); dokter harus dari poli tiket, praktik hari ini, dan hadir (kosong = dokter jaga poliklinik). Tiket yang belum dipanggil → 400 "Antrian belum dipanggil / tidak sedang dilayani"; sudah Selesai/Batal → 409; dilayani loket lain → 403. Simpan ulang untuk koreksi boleh selama tiket masih dilayani; Pasien Baru yang dikirim ulang dengan NIK yang sama tidak membuat pasien kedua. Data tersimpan dikabarkan lewat Socket.io `queue:update` (`actionType: 'register'`) hanya ke perangkat petugas.
5. Selesai (`POST /api/antrian/:tiketreg/selesai`) mencatat `task3`; Lewati (`/lewati`) mengubah status menjadi `skipped`, atau `cancelled` (Batal) bila sudah mencapai batas lewati.
6. Display mengambil data awal dari `GET /api/antrian/display` (publik, tanpa data pasien): `panggilanTerakhir` (nomor terbaru yang sedang dipanggil + loket), `loket` (setiap loket petugas aktif dan nomor yang sedang dilayaninya; `antrian: null` = loket siap), `totalMenunggu` (antrean loket bersama), dan ringkasan `polies`. Setelah itu Display mendengarkan event Socket.io `queue:update`, `queue:tts`, dan `poli:update`. Kalimat panggilan hanya menyebut nomor dan loket, contoh "Nomor antrian A-033, silakan menuju Loket 01".
7. Jadwal Dokter (petugas/admin): `GET /api/dokter` mengembalikan semua dokter dengan jadwal praktik semua hari (hari 1 = Senin … 7 = Minggu, jam, kuota), tanda `aktif` (diatur Admin), `hadir` hari ini, `praktik_hari_ini`, serta ringkasan poli hari ini (`kuota_hari_ini`, `jumlah_tiket`, `sisa_kuota` – angka yang sama dengan Kiosk). Bagi petugas data ini hanya-baca.
   - Kehadiran: `PATCH /api/dokter/:kodedokter/kehadiran` dengan `{ "hadir": true|false }` (petugas/admin). **Tanda tidak hadir hanya berlaku untuk tanggal hari ini** (kolom `tidak_hadir_tanggal`); besoknya dokter otomatis hadir lagi. Hanya untuk dokter aktif yang praktik hari ini (selain itu 409). Dokter tidak hadir tidak dihitung dalam kuota poli hari ini dan tidak bisa dipilih di Pendaftaran. Perubahan disiarkan lewat `poli:update` dan `poli:status` (`actionType: 'kehadiran'`, berisi kode poli, kode dokter, dan tanda hadir saja).
   - Jadwal & kuota dokter **hanya Admin** (petugas ditolak 403): `POST /api/admin/dokter/:kodedokter/jadwal`, `PUT /api/admin/dokter/jadwal/:id`, `DELETE /api/admin/dokter/jadwal/:id` dengan `{ hari, jam_mulai, jam_selesai, kuota }` (jam `JJ:MM`, jam selesai setelah jam mulai, kuota 1–999 atau kosong = tanpa batas). Jadwal satu dokter yang jamnya bertumpuk di hari yang sama ditolak (409). Perubahan disiarkan `actionType: 'jadwal'`.
8. Admin (semua endpoint `/api/admin/...` menolak petugas dengan 403):
   - Daftar antrian untuk monitoring: `GET /api/antrian` juga boleh untuk Admin (aksi panggil/simpan tetap khusus petugas).
   - Poli: `GET|POST /api/admin/poli`, `PUT|DELETE /api/admin/poli/:kode_poli`, `PATCH /api/admin/poli/:kode_poli/status`. Isian `ikon` (pilihan ikon Kiosk, kosong = otomatis dari nama poli). Buka/tutup semua: `PATCH /api/admin/poli/status-semua` `{ aktifonline: 1|0 }`. Urutan Kiosk: `PUT /api/admin/poli/urutan` `{ urutan: ['UMUM', 'ANAK', ...] }` (semua kode poli tepat sekali). Poli yang punya histori antrian atau masih punya dokter tidak bisa dihapus (409) – tutup saja.
   - Dokter: `GET /api/admin/dokter` (sama dengan `GET /api/dokter`), `POST /api/admin/dokter` `{ namadokter, spesialisasi, kode_poli, aktif }` (kode `DOK-xxx` otomatis), `PUT /api/admin/dokter/:kodedokter`. Dokter nonaktif tidak tampil di Kiosk/Pendaftaran.
   - Akun pegawai (FR-07): `GET /api/admin/users` (petugas + admin, beserta `jumlah_layanan`), `POST /api/admin/users` `{ login, password, namalengkap, nip, loket, aktif, grupuser }` (`grupuser` = `petugas` (bawaan) atau `admin`; Administrator tanpa `loket`/`poli`), `PUT /api/admin/users/:login` (password kosong = tidak diganti; nonaktif/ganti password mengakhiri sesi akun itu, kecuali Admin yang mengganti password-nya sendiri; peran tidak bisa diubah), `DELETE /api/admin/users/:login`. Akun Petugas Loket dan Administrator sama-sama dikelola dari sini; `pnpm admin:create` dipakai untuk Admin pertama di server baru. Admin tidak bisa menonaktifkan/menghapus akunnya sendiri dan minimal satu Administrator aktif selalu tersisa (409); petugas yang pernah melayani antrian hanya bisa dinonaktifkan agar riwayat rekap tetap lengkap. Username/NIP ganda → 409 dengan `details.field`.
   - Rekap (FR-08): `GET /api/admin/rekap?tanggal_mulai=YYYY-MM-DD&tanggal_selesai=YYYY-MM-DD&poli=UMUM&status=done` (rentang maksimal 92 hari; `tanggal` tunggal tetap bisa dipakai). Setiap baris berisi waktu tunggu (`durasi_tunggu_detik`, task1 → task2), durasi layanan loket (`durasi_pelayanan_detik`, task2 → task3), `jumlah_lewati`, `nama_pasien`, `nama_dokter`, `nama_petugas`; `summary` berisi jumlah per status serta rata-rata tunggu dan layanan (layanan hanya pasien Selesai).

Kolom task mengikuti aturan antrean BPJS/Kemenkes: `task1` = tiket diambil, `task2` = dipanggil ke loket, `task3` = selesai di loket. `task4`–`task7` (poli, dokter, farmasi) diisi sistem rumah sakit saat integrasi.

### Socket.io dan data pasien

- Perangkat umum (Display TV lewat `join:display`, Kiosk lewat `join:kiosk`) tidak perlu login dan hanya menerima data umum antrean: nomor tiket, poli, status, loket, dan jumlah panggilan. Nama pasien, No RM, dokter, dan petugas tidak dikirim.
- Perangkat yang tersambung dengan cookie sesi petugas/admin yang masih berlaku otomatis masuk ruang petugas dan menerima data antrean lengkap. `join:loket`/`join:poli` hanya berlaku untuk perangkat yang login.
- Setiap siaran dikirim sekali ke setiap perangkat walaupun perangkat itu ada di beberapa ruang.

## 6. Pengujian

```bash
pnpm test          # unit test dan tes API (tanpa database)
pnpm test:db       # tes service dengan database sungguhan, memakai TEST_DATABASE_URL
pnpm test:syntax   # pemeriksaan sintaks semua file
```

`pnpm test:db` membuat database tes bila belum ada, menerapkan migrasi, lalu menghapus isinya di setiap tes. Script menolak database yang namanya tidak berakhiran `_test`, sehingga database development aman.

## 7. Password dan enkripsi

Password disimpan sebagai hash bcrypt. `src/utils/crypto.js` menyediakan AES-256-GCM untuk data yang perlu dienkripsi dan dibaca kembali; isi `DATA_ENCRYPTION_KEY` dengan 32 byte base64 atau 64 karakter hex. Di server rumah sakit, HTTPS/WSS disediakan Nginx sebagai reverse proxy.
