import test from 'node:test';
import assert from 'node:assert/strict';
import { jakartaDateString, prismaDate, jakartaWeekday, jakartaTimeString } from '../src/utils/date.js';
import {
  assertQueueStatus, isQueueStatus, makeTicket, makeKodebooking, normalizeHurufAntrian, sortPoliForKiosk, nextUrutan, QUEUE_STATUS,
  normalizeJenisAntrian, kuotaHariIni, aturanLewati
} from '../src/utils/aturan-antrian.js';
import { AppError } from '../src/utils/http.js';
import { mendukungSkipLocked } from '../src/utils/versi-database.js';
import { taskFieldFor, TASK } from '../src/services/task-antrian.service.js';

test('nomor tiket memakai huruf antrian poli dan 3 digit (A-033)', () => {
  assert.equal(makeTicket('A', 1), 'A-001');
  assert.equal(makeTicket('A', 33), 'A-033');
  assert.equal(makeTicket('B', 1005), 'B-1005');
});

test('kodebooking menggabungkan tanggal operasional dan nomor tiket', () => {
  assert.equal(makeKodebooking('2026-11-28', 'A-033'), '20261128-A-033');
});

test('huruf antrian 1-3 karakter dan diawali huruf', () => {
  assert.equal(normalizeHurufAntrian(' a '), 'A');
  assert.equal(normalizeHurufAntrian('an'), 'AN');
  assert.equal(normalizeHurufAntrian('A1'), 'A1');
  assert.equal(normalizeHurufAntrian('1A'), null);
  assert.equal(normalizeHurufAntrian('ABCD'), null);
  assert.equal(normalizeHurufAntrian(''), null);
  assert.equal(normalizeHurufAntrian(undefined), null);
});

test('urutan poli di Kiosk: Buka dulu, lalu urutan Admin, lalu nama', () => {
  const polies = [
    { kode_poli: 'MATA', poli: 'Poli Mata', aktifonline: 0, urutan: 1 },
    { kode_poli: 'BEDAH', poli: 'Poli Bedah Umum', aktifonline: 1, urutan: 6 },
    { kode_poli: 'ANAK', poli: 'Poli Anak', aktifonline: 1, urutan: 2 },
    { kode_poli: 'GIGI', poli: 'Poli Gigi', aktifonline: 1, urutan: 2 },
    { kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1, urutan: 1 }
  ];
  assert.deepEqual(sortPoliForKiosk(polies).map((p) => p.kode_poli), ['UMUM', 'ANAK', 'GIGI', 'BEDAH', 'MATA']);
  assert.equal(polies[0].kode_poli, 'MATA', 'data asli tidak ikut berubah');
});

test('poli baru mendapat urutan terakhir', () => {
  assert.equal(nextUrutan(6), 7);
  assert.equal(nextUrutan(null), 1);
});

test('status antrean hanya menerima status pada backlog', () => {
  assert.equal(isQueueStatus('waiting'), true);
  assert.equal(isQueueStatus('called'), true);
  assert.equal(isQueueStatus('done'), true);
  assert.equal(isQueueStatus('Dipanggil'), false);
  assert.equal(isQueueStatus('serving'), false);
});

test('status Batal (cancelled) dikenal untuk nomor yang melewati batas lewati (Keputusan 21)', () => {
  assert.equal(QUEUE_STATUS.CANCELLED, 'cancelled');
  assert.equal(isQueueStatus('cancelled'), true);
  assert.equal(isQueueStatus('skipped'), true);
});

test('aturan nomor dilewati dibaca dari .env dengan bawaan 3 pasien dan 2 kali lewati', () => {
  assert.deepEqual(aturanLewati({}), { kembaliSetelah: 3, maksLewati: 2 });
  assert.deepEqual(aturanLewati({ ANTRIAN_KEMBALI_SETELAH: '5', ANTRIAN_MAKS_LEWATI: '3' }), { kembaliSetelah: 5, maksLewati: 3 });
  for (const salah of ['0', '-1', 'abc', '2.5', '']) {
    assert.deepEqual(aturanLewati({ ANTRIAN_KEMBALI_SETELAH: salah, ANTRIAN_MAKS_LEWATI: salah }), { kembaliSetelah: 3, maksLewati: 2 }, salah);
  }
});

test('assertQueueStatus menolak transisi yang tidak sesuai', () => {
  assert.doesNotThrow(() => assertQueueStatus('called', QUEUE_STATUS.CALLED, 'error'));
  assert.throws(() => assertQueueStatus('waiting', QUEUE_STATUS.CALLED, 'Antrian belum dipanggil'), (error) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.status, 400);
    return true;
  });
});

test('tanggal operasional dihitung dalam zona waktu Asia/Jakarta', () => {
  assert.equal(jakartaDateString(new Date('2026-10-16T18:00:00.000Z')), '2026-10-17');
  assert.equal(prismaDate('2026-10-17').toISOString(), '2026-10-17T00:00:00.000Z');
  assert.throws(() => prismaDate('2026-02-30'), /Tanggal tidak valid/);
  assert.throws(() => prismaDate('17-10-2026'), /Format tanggal harus YYYY-MM-DD/);
});

test('hari dan jam jadwal dokter dihitung dalam WIB (1 = Senin ... 7 = Minggu)', () => {
  // Sabtu 28 Nov 2026 pukul 23.30 WIB = 16.30 UTC
  assert.equal(jakartaWeekday(new Date('2026-11-28T16:30:00.000Z')), 6);
  // Minggu 29 Nov 2026 pukul 00.30 WIB masih Sabtu di UTC
  assert.equal(jakartaWeekday(new Date('2026-11-28T17:30:00.000Z')), 7);
  assert.equal(jakartaWeekday(new Date('2026-11-30T02:00:00.000Z')), 1);
  assert.equal(jakartaTimeString(new Date('2026-11-28T01:05:00.000Z')), '08:05');
  assert.equal(jakartaTimeString(new Date('2026-11-28T17:00:00.000Z')), '00:00');
});

test('jenis antrian diseragamkan menjadi BPJS atau UMUM', () => {
  assert.equal(normalizeJenisAntrian('bpjs'), 'BPJS');
  assert.equal(normalizeJenisAntrian(' Umum '), 'UMUM');
  assert.equal(normalizeJenisAntrian(undefined), 'UMUM');
  assert.equal(normalizeJenisAntrian(''), 'UMUM');
  assert.equal(normalizeJenisAntrian('asuransi'), null);
});

test('kuota hari ini memakai jadwal dokter yang hadir dan kuota poli, diambil yang lebih kecil', () => {
  assert.equal(kuotaHariIni(null, []), null);
  assert.equal(kuotaHariIni(60, []), 60);
  assert.equal(kuotaHariIni(null, [{ kuota: 20 }, { kuota: 15 }]), 35);
  assert.equal(kuotaHariIni(30, [{ kuota: 20 }, { kuota: 15 }]), 30);
  assert.equal(kuotaHariIni(60, [{ kuota: 40 }]), 40);
  // Jadwal tanpa kuota berarti dokter itu tidak membatasi; yang berlaku kuota poli.
  assert.equal(kuotaHariIni(60, [{ kuota: 40 }, { kuota: null }]), 60);
  assert.equal(kuotaHariIni(null, [{ kuota: null }]), null);
});


test('AES-256-GCM encrypt/decrypt round-trip', async () => {
  process.env.DATA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  const { encryptSensitive, decryptSensitive } = await import('../src/utils/crypto.js');
  const secret = 'data sensitif uji';
  const encrypted = encryptSensitive(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSensitive(encrypted), secret);
  assert.throws(() => decryptSensitive('malformed'), /Payload AES-256 tidak valid/);
});


test('TaskAntrian maps task number to database field and rejects invalid tasks', () => {
  assert.equal(taskFieldFor(1), 'task1');
  assert.equal(taskFieldFor(5), 'task5');
  // Aturan BPJS/Kemenkes: 1 ambil tiket, 2 dipanggil ke loket, 3 selesai di loket.
  assert.deepEqual({ ...TASK }, { TIKET_DIAMBIL: 1, DIPANGGIL: 2, SELESAI_DI_LOKET: 3 });
  assert.equal(taskFieldFor('7'), 'task7');
  assert.throws(() => taskFieldFor(8), (error) => error instanceof AppError && error.status === 400);
});

test('SKIP LOCKED hanya dipakai di MySQL 8 ke atas dan MariaDB 10.6 ke atas', () => {
  assert.equal(mendukungSkipLocked('8.0.40'), true);
  assert.equal(mendukungSkipLocked('8.4.3'), true);
  assert.equal(mendukungSkipLocked('5.7.44-log'), false);
  assert.equal(mendukungSkipLocked('10.4.32-MariaDB'), false);
  assert.equal(mendukungSkipLocked('5.5.5-10.4.32-MariaDB'), false);
  assert.equal(mendukungSkipLocked('10.6.18-MariaDB-log'), true);
  assert.equal(mendukungSkipLocked('11.4.2-MariaDB'), true);
  assert.equal(mendukungSkipLocked(''), false);
  assert.equal(mendukungSkipLocked(undefined), false);
});
