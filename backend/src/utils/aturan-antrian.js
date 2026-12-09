import { AppError } from './http.js';

// Status SDD Bab 8 + Batal (Keputusan 21): `skipped` tidak lagi selalu status akhir. Nomor yang dilewati kembali
// menjadi `waiting` setelah beberapa pasien lain dipanggil, dan menjadi `cancelled` (Batal) setelah batas lewati.
export const QUEUE_STATUS = Object.freeze({ WAITING: 'waiting', CALLED: 'called', SKIPPED: 'skipped', DONE: 'done', CANCELLED: 'cancelled' });

// Aturan nomor yang dilewati (Keputusan 21), diatur rumah sakit lewat .env Backend:
// ANTRIAN_KEMBALI_SETELAH = jumlah pasien lain yang dipanggil sebelum nomor kembali ke antrean (bawaan 3),
// ANTRIAN_MAKS_LEWATI     = berapa kali nomor boleh dilewati sebelum berstatus Batal (bawaan 2).
export const ATURAN_LEWATI_BAWAAN = Object.freeze({ kembaliSetelah: 3, maksLewati: 2 });

function angkaPositif(value, bawaan) {
  const angka = Number(value);
  return Number.isInteger(angka) && angka >= 1 && angka <= 100 ? angka : bawaan;
}

export function aturanLewati(sumber = process.env) {
  return {
    kembaliSetelah: angkaPositif(sumber.ANTRIAN_KEMBALI_SETELAH, ATURAN_LEWATI_BAWAAN.kembaliSetelah),
    maksLewati: angkaPositif(sumber.ANTRIAN_MAKS_LEWATI, ATURAN_LEWATI_BAWAAN.maksLewati)
  };
}

// Nomor tiket = huruf antrian poli + nomor 3 digit, contoh A-033 (dihitung per poli per tanggal).
export function makeTicket(hurufAntrian, number) {
  return `${hurufAntrian}-${String(number).padStart(3, '0')}`;
}

// Kode booking unik lintas hari: tanggal operasional (YYYY-MM-DD) + nomor tiket, contoh 20261128-A-033.
export function makeKodebooking(tanggal, ticket) {
  return `${String(tanggal).replaceAll('-', '')}-${ticket}`;
}

// Huruf antrian: 1-3 karakter, diawali huruf, contoh A, B, AN, A1.
export function normalizeHurufAntrian(value) {
  if (typeof value !== 'string') return null;
  const huruf = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]{0,2}$/.test(huruf) ? huruf : null;
}

// Urutan tampil poli di Kiosk (Keputusan 12): poli Buka dulu, lalu urutan dari Admin, lalu nama.
export function comparePoliForKiosk(a, b) {
  return (b.aktifonline - a.aktifonline) || (a.urutan - b.urutan) || a.poli.localeCompare(b.poli, 'id');
}

export function sortPoliForKiosk(polies) {
  return [...polies].sort(comparePoliForKiosk);
}

// Poli baru otomatis mendapat urutan terakhir.
// Pilihan ikon kartu poli di Kiosk (sama dengan IkonPoli di Frontend). Kosong = ditentukan dari nama poli.
export const IKON_POLI = Object.freeze([
  'umum', 'dalam', 'anak', 'kandungan', 'gigi', 'mata', 'tht', 'jantung', 'paru', 'saraf',
  'kulit', 'tulang', 'bedah', 'jiwa', 'urologi', 'rehab', 'gizi', 'lainnya'
]);

export function nextUrutan(maxUrutan) {
  return (Number.isInteger(maxUrutan) ? maxUrutan : 0) + 1;
}

// Jenis antrian disimpan seragam: BPJS atau UMUM (data lama "Umum" tetap dikenali).
export const JENIS_ANTRIAN = Object.freeze(['BPJS', 'UMUM']);

export function normalizeJenisAntrian(value) {
  if (value === undefined || value === null || value === '') return 'UMUM';
  const jenis = String(value).trim().toUpperCase();
  return JENIS_ANTRIAN.includes(jenis) ? jenis : null;
}

// Kuota tiket per hari (Keputusan 10): jumlah kuota jadwal dokter yang hadir hari ini dan
// kuota poli dari Admin. Bila keduanya ada, dipakai yang lebih kecil; bila tidak ada, tanpa batas (null).
export function kuotaHariIni(kuotaPoli, jadwalHadir = []) {
  const batas = [];
  if (Number.isInteger(kuotaPoli) && kuotaPoli > 0) batas.push(kuotaPoli);
  if (jadwalHadir.length && jadwalHadir.every((jadwal) => Number.isInteger(jadwal.kuota) && jadwal.kuota > 0)) {
    batas.push(jadwalHadir.reduce((total, jadwal) => total + jadwal.kuota, 0));
  }
  return batas.length ? Math.min(...batas) : null;
}

export function assertQueueStatus(actual, expected, message, statusCode = 400) {
  if (actual !== expected) throw new AppError(statusCode, message, { actual, expected });
}

export function isQueueStatus(value) {
  return Object.values(QUEUE_STATUS).includes(value);
}

// Data antrean yang boleh tampil di layar umum (Display TV, Kiosk) – B13: tanpa nama pasien, No RM, dokter,
// petugas, dan kode booking.
export function dataAntrianPublik(queue) {
  return {
    tiketreg: queue.tiketreg,
    noantripoli: queue.noantripoli ?? null,
    poli: queue.poli ?? null,
    status_pendaftaran: queue.status_pendaftaran ?? null,
    loket: queue.loket ?? null,
    jumlah_panggil: queue.jumlah_panggil ?? 0
  };
}
