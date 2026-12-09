import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, callNext, recall, skip, finish } from '../../src/services/antrian.service.js';
import { catatTask, TASK } from '../../src/services/task-antrian.service.js';
import { getReport } from '../../src/services/rekap.service.js';
import { jakartaDateString } from '../../src/utils/date.js';

const admin = { login: 'admin.tes', grupuser: 'admin' };

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await prisma.user.create({ data: { login: admin.login, password: 'x', grupuser: 'admin', namalengkap: 'Admin Tes' } });
});
after(async () => { await prisma.$disconnect(); });

test('ambil tiket menghasilkan nomor A-001, kodebooking, dan task1', { skip: skipDb }, async () => {
  await buatPoli();
  const tiket = await createQueue({ poliCode: 'umum', jenisantrian: 'BPJS' });
  const tanggal = jakartaDateString().replaceAll('-', '');
  assert.equal(tiket.tiketreg, 'A-001');
  assert.equal(tiket.nomor_tiket, 'A-001');
  assert.equal(tiket.kodebooking, `${tanggal}-A-001`);
  assert.equal(tiket.status_pendaftaran, 'waiting');
  assert.ok(tiket.task.task1 instanceof Date);
  assert.equal(tiket.task.task2, null);

  const kedua = await createQueue({ poliCode: 'UMUM' });
  assert.equal(kedua.tiketreg, 'A-002');
});

test('nomor tiket dihitung terpisah untuk setiap poli', { skip: skipDb }, async () => {
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  const anak = await createQueue({ poliCode: 'ANAK' });
  assert.equal(anak.tiketreg, 'B-001');
});

test('poli tutup menolak tiket dan tidak menyimpan data', { skip: skipDb }, async () => {
  await buatPoli({ aktifonline: 0 });
  await assert.rejects(createQueue({ poliCode: 'UMUM' }), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details.code, 'POLI_CLOSED');
    return true;
  });
  assert.equal(await prisma.pendaftaran.count(), 0);
  assert.equal(await prisma.taskAntrian.count(), 0);
});

test('tiket yang diambil bersamaan dari beberapa Kiosk mendapat nomor berurutan tanpa ganda', { skip: skipDb }, async () => {
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  const permintaan = Array.from({ length: 8 }, (_, i) => createQueue({ poliCode: i % 2 ? 'ANAK' : 'UMUM' }));
  const nomor = (await Promise.all(permintaan)).map((row) => row.tiketreg).sort();
  assert.deepEqual(nomor, ['A-001', 'A-002', 'A-003', 'A-004', 'B-001', 'B-002', 'B-003', 'B-004']);
  assert.equal(await prisma.taskAntrian.count(), 8);
});

test('poli yang ditutup saat tiket sedang diproses tidak mengeluarkan tiket', { skip: skipDb }, async () => {
  await buatPoli();
  await prisma.poli.update({ where: { kode_poli: 'UMUM' }, data: { aktifonline: 0 } });
  await assert.rejects(createQueue({ poliCode: 'UMUM' }), (error) => error.details?.code === 'POLI_CLOSED');
});

test('panggil mencatat waktu dipanggil, petugas, loket, dan task2 (US-019 & US-038)', { skip: skipDb }, async () => {
  await buatPoli();
  const petugas = await buatPetugas({ loket: 2 });
  await createQueue({ poliCode: 'UMUM' });
  const { queue } = await callNext({ poliCode: 'UMUM', user: { ...admin, login: petugas.login, loket: petugas.loket } });
  assert.equal(queue.status_pendaftaran, 'called');
  assert.ok(queue.waktu_dipanggil instanceof Date);
  assert.equal(queue.jumlah_panggil, 1);
  assert.equal(queue.petugas, 'petugas.tes');
  assert.equal(queue.loket, 2);
  // Aturan BPJS: task2 = akhir tunggu admisi / mulai layan admisi (dipanggil ke loket).
  assert.ok(queue.task.task2 instanceof Date);
  assert.equal(queue.task.task3, null);
});

test('panggil ulang menambah jumlah panggilan tanpa mengubah waktu dipanggil', { skip: skipDb }, async () => {
  await buatPoli();
  await createQueue({ poliCode: 'UMUM' });
  const { queue: dipanggil } = await callNext({ poliCode: 'UMUM', user: admin });
  const { queue: ulang } = await recall('A-001', admin);
  assert.equal(ulang.jumlah_panggil, 2);
  assert.equal(ulang.status_pendaftaran, 'called');
  assert.equal(ulang.waktu_dipanggil.getTime(), dipanggil.waktu_dipanggil.getTime());
});

test('selesai di loket mengubah status done dan mencatat task3 (US-022 & US-038)', { skip: skipDb }, async () => {
  await buatPoli();
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: admin });
  const { queue } = await finish('A-001', admin);
  assert.equal(queue.status_pendaftaran, 'done');
  // Aturan BPJS: task3 = akhir layan admisi / mulai tunggu poli. task4-task7 diisi SIMRS rumah sakit.
  assert.ok(queue.task.task2 instanceof Date);
  assert.ok(queue.task.task3 instanceof Date);
  assert.ok(queue.task.task3 >= queue.task.task2);
  for (const kolom of ['task4', 'task5', 'task6', 'task7']) assert.equal(queue.task[kolom], null, kolom);
});

test('selesai sebelum dipanggil ditolak tanpa mengubah data (AD #8)', { skip: skipDb }, async () => {
  await buatPoli();
  await createQueue({ poliCode: 'UMUM' });
  await assert.rejects(finish('A-001', admin), /Antrian belum dipanggil \/ tidak sedang dilayani/);
  const row = await prisma.pendaftaran.findFirst({ include: { task: true } });
  assert.equal(row.status_pendaftaran, 'waiting');
  assert.equal(row.task.task2, null);
  assert.equal(row.task.task3, null);
});

test('lewati mengubah status menjadi skipped', { skip: skipDb }, async () => {
  await buatPoli();
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: admin });
  const { queue } = await skip('A-001', admin);
  assert.equal(queue.status_pendaftaran, 'skipped');
  // Pasien tidak datang: tidak ada task3 (dikirim sebagai task 99 ke BPJS saat integrasi).
  assert.equal(queue.task.task3, null);
});

test('rekap menghitung waktu tunggu (task1->task2) dan durasi layanan loket (task2->task3) sebagai angka', { skip: skipDb }, async () => {
  await buatPoli();
  const tiket = await createQueue({ poliCode: 'UMUM' });
  // Atur waktu supaya durasi pasti: tiket 08:00, dipanggil 08:10, selesai 08:15.
  const dasar = new Date('2026-11-28T01:00:00.000Z');
  await prisma.taskAntrian.update({
    where: { kodebooking: tiket.kodebooking },
    data: { task1: dasar, task2: new Date(dasar.getTime() + 10 * 60000), task3: new Date(dasar.getTime() + 15 * 60000) }
  });
  await prisma.pendaftaran.update({
    where: { kodebooking: tiket.kodebooking },
    data: { status_pendaftaran: 'done', waktu_dipanggil: new Date(dasar.getTime() + 10 * 60000) }
  });
  const rekap = await getReport({ poli: 'UMUM' });
  assert.equal(rekap.total, 1);
  assert.equal(rekap.rows[0].durasi_tunggu_detik, 600);
  assert.equal(rekap.rows[0].durasi_pelayanan_detik, 300);
  assert.equal(rekap.rows[0].durasi_tunggu_label, '10 menit 0 detik');
  assert.equal(rekap.summary.selesai, 1);
  assert.doesNotThrow(() => JSON.stringify(rekap));
});

test('kuota poli harian menolak tiket saat kuota penuh (US-012 / US-014)', { skip: skipDb }, async () => {
  await buatPoli({ kuota: 2 });
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  await assert.rejects(createQueue({ poliCode: 'UMUM' }), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details?.code, 'POLI_FULL');
    return true;
  });
});

test('stored procedure sp_reset_antrean_harian mengembalikan nomor 1 untuk poli tanpa antrian hari ini (US-037)', { skip: skipDb }, async () => {
  await buatPoli();
  const rows = await prisma.$queryRawUnsafe('CALL sp_reset_antrean_harian()');
  assert.ok(Array.isArray(rows) && rows.length >= 1);
  const first = rows[0];
  assert.equal(Number(first.f4 ?? first.next_noantripoli), 1);
});

async function adaTrigger(nama) {
  const rows = await prisma.$queryRawUnsafe(`SELECT TRIGGER_NAME AS nama FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = '${nama}'`);
  return rows.length === 1;
}

test('trigger SDD 2.3 mencatat task2 saat dipanggil dan task3 saat selesai, dalam UTC (US-038)', { skip: skipDb }, async (t) => {
  if (!(await adaTrigger('trg_log_status_pendaftaran'))) return t.skip('trigger belum dipasang (pnpm db:objects)');
  await buatPoli();
  const tiket = await createQueue({ poliCode: 'UMUM' });
  // Ubah status langsung di database (tanpa Backend) agar yang mencatat hanya trigger.
  const sebelum = Date.now();
  await prisma.pendaftaran.update({ where: { kodebooking: tiket.kodebooking }, data: { status_pendaftaran: 'called' } });
  let task = await prisma.taskAntrian.findUnique({ where: { kodebooking: tiket.kodebooking } });
  assert.ok(task.task2 instanceof Date, 'task2 diisi trigger');
  assert.equal(task.task3, null);
  // Waktu trigger harus sama dengan jam aplikasi (UTC), bukan bergeser 7 jam karena jam lokal MySQL.
  assert.ok(Math.abs(task.task2.getTime() - sebelum) < 5 * 60000, `task2 bergeser ${Math.round((task.task2.getTime() - sebelum) / 60000)} menit`);
  await prisma.pendaftaran.update({ where: { kodebooking: tiket.kodebooking }, data: { status_pendaftaran: 'done' } });
  task = await prisma.taskAntrian.findUnique({ where: { kodebooking: tiket.kodebooking } });
  assert.ok(task.task3 instanceof Date, 'task3 diisi trigger');
  for (const kolom of ['task4', 'task5', 'task6', 'task7']) assert.equal(task[kolom], null, kolom);
});

test('waktu task sama dengan waktu aplikasi walaupun trigger dan Backend sama-sama mencatat', { skip: skipDb }, async () => {
  await buatPoli();
  const sebelum = Date.now();
  const tiket = await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: admin });
  const { queue } = await finish('A-001', admin);
  const batas = 5 * 60000;
  assert.ok(Math.abs(queue.task.task1.getTime() - sebelum) < batas, 'task1 sesuai jam aplikasi');
  assert.ok(Math.abs(queue.task.task2.getTime() - queue.waktu_dipanggil.getTime()) < batas, 'task2 sama dengan waktu_dipanggil');
  assert.ok(queue.task.task1 <= queue.task.task2 && queue.task.task2 <= queue.task.task3);
  assert.equal(tiket.kodebooking, queue.kodebooking);
});

test('Backend tetap mencatat task sendiri dan tidak menimpa waktu yang sudah ada (server tanpa trigger)', { skip: skipDb }, async () => {
  await buatPoli();
  const tiket = await createQueue({ poliCode: 'UMUM' });
  const kb = tiket.kodebooking;
  await prisma.taskAntrian.update({ where: { kodebooking: kb }, data: { task2: null, task3: null } });
  const waktu = new Date('2026-11-29T02:00:00.000Z');
  await catatTask(prisma, kb, TASK.DIPANGGIL, waktu);
  await catatTask(prisma, kb, TASK.SELESAI_DI_LOKET, new Date(waktu.getTime() + 60000));
  await catatTask(prisma, kb, TASK.DIPANGGIL, new Date(waktu.getTime() + 120000));
  const task = await prisma.taskAntrian.findUnique({ where: { kodebooking: kb } });
  assert.equal(task.task2.getTime(), waktu.getTime(), 'pencatatan ulang tidak menimpa');
  assert.equal(task.task3.getTime(), waktu.getTime() + 60000);
});
