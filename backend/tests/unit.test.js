import test from 'node:test';
import assert from 'node:assert/strict';
import { jakartaDateString, prismaDate } from '../src/utils/date.js';
import {
  assertQueueStatus, isQueueStatus, makeTicket, makeKodebooking, normalizeHurufAntrian, sortPoliForKiosk, nextUrutan, QUEUE_STATUS
} from '../src/utils/queue-rules.js';
import { AppError } from '../src/utils/http.js';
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
  assert.equal(TASK.SELESAI_DI_LOKET, 2);
  assert.equal(taskFieldFor('7'), 'task7');
  assert.throws(() => taskFieldFor(8), (error) => error instanceof AppError && error.status === 400);
});
