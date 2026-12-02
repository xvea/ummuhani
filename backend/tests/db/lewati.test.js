import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, callNext, recall, skip, finish, callDirect, listQueues, getDisplayState } from '../../src/services/antrian.service.js';
import { getReport } from '../../src/services/rekap.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';

// Keputusan 21 (B29): nomor yang dilewati kembali ke antrean setelah 3 pasien lain dipanggil (angka diatur RS),
// paling banyak 2 kali dilewati lalu berstatus Batal, dan bisa dipanggil langsung bila pasien datang.
const siti = { login: 'siti.loket1', grupuser: 'petugas', loket: 1 };
const dewi = { login: 'dewi.loket2', grupuser: 'petugas', loket: 2 };
const budi = { login: 'budi.loket3', grupuser: 'petugas', loket: 3 };
const ENV_ASLI = { kembali: process.env.ANTRIAN_KEMBALI_SETELAH, maks: process.env.ANTRIAN_MAKS_LEWATI };

beforeEach(async () => {
  delete process.env.ANTRIAN_KEMBALI_SETELAH;
  delete process.env.ANTRIAN_MAKS_LEWATI;
  if (skipDb) return;
  await resetDatabase();
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  for (const user of [siti, dewi, budi]) await buatPetugas({ login: user.login, namalengkap: user.login, loket: user.loket });
});
afterEach(() => {
  for (const [nama, nilai] of [['ANTRIAN_KEMBALI_SETELAH', ENV_ASLI.kembali], ['ANTRIAN_MAKS_LEWATI', ENV_ASLI.maks]]) {
    if (nilai === undefined) delete process.env[nama];
    else process.env[nama] = nilai;
  }
});
after(async () => { await prisma.$disconnect(); });

const jeda = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const status = async (tiketreg) => (await prisma.pendaftaran.findFirst({ where: { tiketreg } })).status_pendaftaran;

async function tiket(jumlah, poliCode = 'UMUM') {
  for (let i = 0; i < jumlah; i += 1) await createQueue({ poliCode });
}

test('lewati pertama mencatat jumlah lewati dan waktu dilewati, status Dilewati', { skip: skipDb }, async () => {
  await tiket(1);
  await callNext({ user: siti });
  const hasil = await skip('A-001', siti);
  assert.equal(hasil.actionType, 'skip');
  assert.equal(hasil.queue.status_pendaftaran, 'skipped');
  assert.equal(hasil.queue.jumlah_lewati, 1);
  assert.ok(hasil.queue.waktu_dilewati instanceof Date);
  assert.equal(hasil.queue.task.task3, null);
});

test('nomor yang dilewati kembali ke antrean setelah 3 pasien lain dipanggil, lalu dipanggil lebih dulu', { skip: skipDb }, async () => {
  await tiket(5);
  await callNext({ user: siti });
  const { queue: lama } = await skip('A-001', siti);
  await jeda(10);

  // Panggilan dari loket mana pun dihitung.
  const p1 = await callNext({ user: siti });
  assert.deepEqual(p1.kembali, []);
  await callNext({ user: dewi });
  assert.equal(await status('A-001'), 'skipped', 'baru 2 pasien lain dipanggil');
  const p3 = await callNext({ user: budi });
  assert.equal(p3.queue.tiketreg, 'A-004');
  assert.deepEqual(p3.kembali.map((row) => row.tiketreg), ['A-001'], 'kembali tepat setelah pasien ketiga');
  assert.equal(p3.kembali[0].status_pendaftaran, 'waiting');
  assert.equal(await status('A-001'), 'waiting');

  // Nomor yang kembali memakai urutan aslinya, jadi menjadi nomor berikutnya.
  await finish('A-002', siti);
  const { queue } = await callNext({ user: siti });
  assert.equal(queue.tiketreg, 'A-001');
  assert.equal(queue.status_pendaftaran, 'called');
  assert.equal(queue.jumlah_panggil, 1);
  assert.equal(queue.jumlah_lewati, 1);
  assert.equal(queue.loket, 1);
  // Mulai layan loket (task2) = panggilan yang membuat pasien datang, supaya Rata Pelayanan tidak ikut menghitung waktu pasien pergi.
  assert.ok(queue.task.task2 > lama.task.task2, 'task2 diperbarui ke panggilan baru');
  assert.equal(queue.task.task2.getTime(), queue.waktu_dipanggil.getTime());
  const { queue: selesai } = await finish('A-001', siti);
  assert.ok(selesai.task.task3 >= selesai.task.task2);
});

test('panggil ulang tidak dihitung sebagai pasien lain', { skip: skipDb }, async () => {
  await tiket(4);
  await callNext({ user: siti });
  await skip('A-001', siti);
  await jeda(10);
  await callNext({ user: dewi });
  await recall('A-002', dewi);
  await recall('A-002', dewi);
  await callNext({ user: budi });
  assert.equal(await status('A-001'), 'skipped', '2 pasien lain + 2 panggil ulang belum cukup');
  await finish('A-002', dewi);
  await callNext({ user: dewi });
  assert.equal(await status('A-001'), 'waiting', 'pasien lain ketiga membuat nomor kembali');
});

test('dilewati kedua kali menjadi Batal dan tidak pernah kembali', { skip: skipDb }, async () => {
  await tiket(9);
  await callNext({ user: siti });
  await skip('A-001', siti);
  await jeda(10);
  for (const user of [siti, dewi, budi]) await callNext({ user });
  assert.equal(await status('A-001'), 'waiting');
  for (const kode of ['A-002', 'A-003']) await finish(kode, kode === 'A-002' ? siti : dewi);
  const { queue } = await callNext({ user: siti });
  assert.equal(queue.tiketreg, 'A-001');

  const kedua = await skip('A-001', siti);
  assert.equal(kedua.actionType, 'cancel');
  assert.equal(kedua.queue.status_pendaftaran, 'cancelled');
  assert.equal(kedua.queue.jumlah_lewati, 2);
  await jeda(10);
  for (const user of [siti, dewi]) await callNext({ user });
  await finish('A-004', budi);
  await callNext({ user: budi });
  assert.equal(await status('A-001'), 'cancelled', 'Batal adalah status akhir');

  await assert.rejects(callDirect('A-001', { ...budi, loket: 4, login: 'lain' }), (error) => {
    assert.equal(error.status, 409);
    assert.match(error.message, /Batal/);
    return true;
  });
});

test('angka kembali dan batas lewati bisa diatur rumah sakit lewat .env', { skip: skipDb }, async () => {
  process.env.ANTRIAN_KEMBALI_SETELAH = '1';
  process.env.ANTRIAN_MAKS_LEWATI = '1';
  await tiket(3);
  await callNext({ user: siti });
  const { actionType, queue } = await skip('A-001', siti);
  assert.equal(actionType, 'cancel', 'batas 1 kali: langsung Batal');
  assert.equal(queue.status_pendaftaran, 'cancelled');

  process.env.ANTRIAN_MAKS_LEWATI = '3';
  await callNext({ user: siti });
  await skip('A-002', siti);
  await jeda(10);
  const { kembali } = await callNext({ user: dewi });
  assert.deepEqual(kembali.map((row) => row.tiketreg), ['A-002'], 'kembali setelah 1 pasien lain');
});

test('nilai .env yang tidak valid memakai bawaan 3 pasien dan 2 kali lewati', { skip: skipDb }, async () => {
  process.env.ANTRIAN_KEMBALI_SETELAH = 'abc';
  process.env.ANTRIAN_MAKS_LEWATI = '0';
  await tiket(1);
  await callNext({ user: siti });
  const { queue } = await skip('A-001', siti);
  assert.equal(queue.status_pendaftaran, 'skipped');
  const [row] = await listQueues({ status: 'skipped' });
  assert.equal(row.kembali_dalam, 3);
  assert.equal(row.maks_lewati, 2);
});

test('petugas bisa memanggil langsung nomor yang dilewati bila pasien datang, dari loket mana pun', { skip: skipDb }, async () => {
  await tiket(2);
  await callNext({ user: siti });
  const { queue: lama } = await skip('A-001', siti);
  await jeda(10);
  const hasil = await callDirect('A-001', dewi);
  assert.equal(hasil.actionType, 'call');
  assert.equal(hasil.queue.status_pendaftaran, 'called');
  assert.equal(hasil.queue.loket, 2);
  assert.equal(hasil.queue.petugas, dewi.login);
  assert.equal(hasil.queue.jumlah_panggil, 1);
  assert.ok(hasil.queue.task.task2 > lama.task.task2);

  // Panggil langsung tetap mengikuti aturan satu loket satu antrian aktif.
  await skip('A-001', dewi);
  await callNext({ user: siti });
  await assert.rejects(callDirect('A-001', siti), (error) => error.status === 409 && /Masih ada antrean/.test(error.message));
});

test('panggil langsung hanya untuk nomor yang pernah dilewati', { skip: skipDb }, async () => {
  await tiket(3);
  await assert.rejects(callDirect('A-001', siti), (error) => {
    assert.equal(error.status, 409);
    assert.match(error.message, /Hanya nomor yang dilewati/);
    return true;
  });
  await callNext({ user: siti });
  await assert.rejects(callDirect('A-001', dewi), (error) => error.status === 409);
  await assert.rejects(callDirect('Z-999', dewi), (error) => error.status === 404);

  // Nomor yang sudah kembali ke antrean (menunggu, pernah dilewati) juga boleh dipanggil langsung.
  await skip('A-001', siti);
  await jeda(10);
  for (const user of [siti, dewi]) await callNext({ user });
  await finish('A-002', siti);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  assert.equal(await status('A-001'), 'waiting');
  await finish('A-003', dewi);
  const { queue } = await callDirect('A-001', dewi);
  assert.equal(queue.status_pendaftaran, 'called');
});

test('dua loket memanggil langsung nomor yang sama bersamaan: hanya satu yang berhasil', { skip: skipDb }, async () => {
  await tiket(1);
  await callNext({ user: siti });
  await skip('A-001', siti);
  const hasil = await Promise.allSettled([callDirect('A-001', dewi), callDirect('A-001', budi)]);
  assert.equal(hasil.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(hasil.find((item) => item.status === 'rejected').reason.status, 409);
});

test('daftar antrian menunjukkan sisa pasien sebelum nomor dilewati kembali', { skip: skipDb }, async () => {
  await tiket(3);
  await callNext({ user: siti });
  await skip('A-001', siti);
  await jeda(10);
  let [row] = await listQueues({ status: 'skipped' });
  assert.equal(row.kembali_dalam, 3);
  assert.equal(row.maks_lewati, 2);
  await callNext({ user: dewi });
  [row] = await listQueues({ status: 'skipped' });
  assert.equal(row.kembali_dalam, 2);
  const semua = await listQueues({});
  assert.equal(semua.find((item) => item.tiketreg === 'A-002').kembali_dalam, undefined, 'hanya nomor dilewati yang punya hitungan');
});

test('Display dan rekap menghitung Dilewati dan Batal terpisah', { skip: skipDb }, async () => {
  process.env.ANTRIAN_MAKS_LEWATI = '1';
  await tiket(2);
  await callNext({ user: siti });
  await skip('A-001', siti);
  process.env.ANTRIAN_MAKS_LEWATI = '2';
  await callNext({ user: siti });
  await skip('A-002', siti);

  const display = await getDisplayState();
  const umum = display.polies.find((poli) => poli.kode_poli === 'UMUM');
  assert.equal(umum.totalDilewati, 1);
  assert.equal(umum.totalBatal, 1);
  const rekap = await getReport({});
  assert.equal(rekap.summary.dilewati, 1);
  assert.equal(rekap.summary.batal, 1);
});

test('API: panggil langsung lewat REST dan nomor yang kembali ikut disiarkan ke semua layar', { skip: skipDb }, async () => {
  const password = await hashPassword('rahasia123');
  await prisma.user.updateMany({ data: { password } });
  const app = createApp();
  const siaran = [];
  const suara = [];
  app.set('socketManager', { broadcastUpdate: (event) => siaran.push(event), emitTTS: (event) => suara.push(event) });
  const cookie = async (login) => (await request(app).post('/api/auth/login').send({ login, password: 'rahasia123', grupuser: 'petugas' })).headers['set-cookie'];
  const [c1, c2, c3] = [await cookie(siti.login), await cookie(dewi.login), await cookie(budi.login)];

  await tiket(4);
  await request(app).post('/api/antrian/panggil').set('Cookie', c1).send({});
  const lewati = await request(app).post('/api/antrian/A-001/lewati').set('Cookie', c1);
  assert.equal(lewati.status, 200);
  assert.equal(lewati.body.data.status_pendaftaran, 'skipped');
  await jeda(10);
  for (const c of [c1, c2]) await request(app).post('/api/antrian/panggil').set('Cookie', c).send({});
  siaran.length = 0;
  await request(app).post('/api/antrian/panggil').set('Cookie', c3).send({});
  assert.deepEqual(siaran.map((item) => [item.actionType, item.queue.tiketreg]), [['call', 'A-004'], ['return', 'A-001']]);

  suara.length = 0;
  await request(app).post('/api/antrian/A-002/selesai').set('Cookie', c1);
  const langsung = await request(app).post('/api/antrian/A-001/panggil-langsung').set('Cookie', c1);
  assert.equal(langsung.status, 200, langsung.body.message);
  assert.equal(langsung.body.data.loket, 1);
  assert.equal(suara.length, 1, 'Display memanggil nomor dan loketnya');
  assert.equal(suara[0].queue.tiketreg, 'A-001');
});
