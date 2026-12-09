import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createApp } from '../../src/app.js';
import { createQueue, callNext, recall, finish, skip } from '../../src/services/antrian.service.js';

// Data awal Display TV ruang tunggu (FR-04, AD #2): nomor yang dipanggil + loket, status tiap loket,
// dan jumlah pasien menunggu di antrean bersama. Endpoint publik, tanpa data pasien (B13).
const app = createApp();
const siti = { login: 'siti.loket1', grupuser: 'petugas', poli: 'UMUM,ANAK', loket: 1 };
const dewi = { login: 'dewi.loket2', grupuser: 'petugas', poli: 'UMUM,ANAK', loket: 2 };

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  await buatPetugas({ login: siti.login, namalengkap: 'Siti Aminah', poli: siti.poli, loket: 1 });
  await buatPetugas({ login: dewi.login, namalengkap: 'Dewi Lestari', poli: dewi.poli, loket: 2 });
  await buatPetugas({ login: 'budi.loket3', namalengkap: 'Budi', poli: 'UMUM', loket: 3 });
  // Akun nonaktif dan akun tanpa nomor loket tidak dihitung sebagai loket.
  await buatPetugas({ login: 'rina.loket4', namalengkap: 'Rina', loket: 4, aktif: 0 });
  await buatPetugas({ login: 'tanpa.loket', namalengkap: 'Tanpa Loket', loket: null });
});
after(async () => { await prisma.$disconnect(); });

async function ambilDisplay() {
  const res = await request(app).get('/api/antrian/display');
  assert.equal(res.status, 200, 'data Display bisa dibuka tanpa login');
  return res.body.data;
}

const jeda = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('Display tanpa panggilan: semua loket aktif tampil Siap dan jumlah menunggu dihitung', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  await createQueue({ poliCode: 'ANAK', jenisantrian: 'UMUM' });

  const data = await ambilDisplay();
  assert.equal(data.panggilanTerakhir, null);
  assert.deepEqual(data.loket, [
    { nomor: 1, antrian: null },
    { nomor: 2, antrian: null },
    { nomor: 3, antrian: null }
  ]);
  assert.equal(data.totalMenunggu, 2);
});

test('Display menampilkan panggilan terakhir dan nomor yang sedang dilayani di setiap loket', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: siti });
  await jeda(20);
  await callNext({ poliCode: 'ANAK', user: dewi });

  const data = await ambilDisplay();
  assert.equal(data.panggilanTerakhir.tiketreg, 'B-001', 'panggilan paling baru tampil paling besar');
  assert.equal(data.panggilanTerakhir.loket, 2);
  assert.deepEqual(data.loket.map((item) => [item.nomor, item.antrian?.tiketreg ?? null]), [[1, 'A-001'], [2, 'B-001'], [3, null]]);
  assert.equal(data.totalMenunggu, 1);
});

test('setelah Selesai atau Lewati, loket kembali Siap dan panggilan terakhir pindah ke panggilan aktif sebelumnya', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });
  await callNext({ poliCode: 'UMUM', user: siti });
  await jeda(20);
  await callNext({ poliCode: 'ANAK', user: dewi });
  await finish('B-001', dewi);

  let data = await ambilDisplay();
  assert.equal(data.panggilanTerakhir.tiketreg, 'A-001');
  assert.equal(data.loket.find((item) => item.nomor === 2).antrian, null);

  await skip('A-001', siti);
  data = await ambilDisplay();
  assert.equal(data.panggilanTerakhir, null);
  assert.ok(data.loket.every((item) => item.antrian === null));
});

test('panggil ulang tetap menampilkan nomor yang sama dengan jumlah panggilan bertambah', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: siti });
  await recall('A-001', siti);

  const data = await ambilDisplay();
  assert.equal(data.panggilanTerakhir.tiketreg, 'A-001');
  assert.equal(data.panggilanTerakhir.jumlah_panggil, 2);
});

test('data Display tidak memuat nama pasien, No RM, dokter, petugas, atau kode booking (B13)', { skip: skipDb }, async () => {
  await prisma.pasien.create({ data: { norm: 'RM-000001', nama: 'Budi Santoso' } });
  await createQueue({ poliCode: 'UMUM', norm: 'RM-000001' });
  await callNext({ poliCode: 'UMUM', user: siti });

  const data = await ambilDisplay();
  const teks = JSON.stringify(data);
  assert.doesNotMatch(teks, /Budi Santoso|RM-000001|siti\.loket1|Siti Aminah|kodebooking|noindex/);
  assert.deepEqual(Object.keys(data.panggilanTerakhir).sort(), ['jumlah_panggil', 'loket', 'noantripoli', 'poli', 'status_pendaftaran', 'tiketreg']);
});

test('kartu poli Display: nomor menunggu paling awal per poli, termasuk nomor yang kembali setelah dilewati, tanpa data pasien', { skip: skipDb }, async () => {
  await prisma.pasien.create({ data: { norm: 'RM-000002', nama: 'Sari Dewi' } });
  await createQueue({ poliCode: 'UMUM', norm: 'RM-000002' });
  for (const poliCode of ['ANAK', 'UMUM', 'UMUM', 'ANAK', 'UMUM', 'UMUM']) await createQueue({ poliCode });
  let data = await ambilDisplay();
  const nomor = (kode) => data.polies.find((poli) => poli.kode_poli === kode).waitingQueue.map((q) => q.tiketreg);
  assert.deepEqual(nomor('UMUM'), ['A-001', 'A-002', 'A-003'], 'paling banyak 3, urutan panggil');
  assert.deepEqual(nomor('ANAK'), ['B-001', 'B-002']);
  assert.doesNotMatch(JSON.stringify(data), /Sari Dewi|RM-000002|kodebooking|noindex/);

  // A-001 dipanggil lalu dilewati, 3 pasien lain dipanggil → A-001 kembali menjadi nomor berikutnya Poli Umum.
  await callNext({ user: siti });
  await skip('A-001', siti);
  await jeda(10);
  await callNext({ user: siti });
  await callNext({ user: dewi });
  await callNext({ user: { login: 'budi.loket3', grupuser: 'petugas', loket: 3 } });
  data = await ambilDisplay();
  assert.equal(nomor('UMUM')[0], 'A-001');
});
