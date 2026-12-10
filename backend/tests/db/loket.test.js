import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, callNext, recall, skip, finish, listQueues, aturSkipLocked } from '../../src/services/antrian.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';

// Panel Loket (FR-03, Keputusan 3): satu antrean bersama untuk semua poli, setiap loket hanya punya
// satu antrian aktif, dan loket hanya mengubah antrian yang sedang ia layani.
const siti = { login: 'siti.loket1', grupuser: 'petugas', poli: 'UMUM', loket: 1 };
const dewi = { login: 'dewi.loket2', grupuser: 'petugas', poli: 'ANAK', loket: 2 };

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  await buatPetugas({ login: siti.login, namalengkap: 'Siti', poli: siti.poli, loket: siti.loket });
  await buatPetugas({ login: dewi.login, namalengkap: 'Dewi', poli: dewi.poli, loket: dewi.loket });
});
after(async () => { await prisma.$disconnect(); });

test('panggil tanpa memilih poli mengambil tiket paling awal dari semua poli', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'ANAK' });
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });

  const pertama = await callNext({ user: siti });
  assert.equal(pertama.queue.tiketreg, 'B-001', 'tiket yang diambil lebih dulu dipanggil lebih dulu');
  assert.equal(pertama.queue.loket, 1);
  const kedua = await callNext({ user: dewi });
  assert.equal(kedua.queue.tiketreg, 'A-001');
  assert.equal(kedua.queue.loket, 2);
});

test('poli penugasan petugas tidak membatasi panggilan di antrean bersama', { skip: skipDb }, async () => {
  // Siti hanya tercatat di Poli Umum, tetapi loket memanggil pasien semua poli.
  await createQueue({ poliCode: 'ANAK' });
  const { queue } = await callNext({ user: siti });
  assert.equal(queue.tiketreg, 'B-001');
  assert.equal(queue.petugas, siti.login);
  // Permintaan lama yang masih mengirim poli tetap bisa dipakai sebagai filter.
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });
  const { queue: anak } = await callNext({ poliCode: 'anak', user: dewi });
  assert.equal(anak.tiketreg, 'B-002');
});

test('satu loket hanya punya satu antrian aktif, loket lain tetap bisa memanggil', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });

  await assert.rejects(callNext({ user: siti }), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details.tiketreg, 'A-001');
    assert.match(error.message, /Masih ada antrean yang sedang dipanggil/);
    return true;
  });
  // Dulu loket lain ikut terkunci karena aturan per poli; sekarang Loket 2 tetap memanggil nomor berikutnya.
  const { queue } = await callNext({ user: dewi });
  assert.equal(queue.tiketreg, 'A-002');

  await finish('A-001', siti);
  const { queue: berikutnya } = await callNext({ user: siti });
  assert.equal(berikutnya.tiketreg, 'A-003');
});

test('dua loket menekan Panggil bersamaan tidak mendapat nomor yang sama', { skip: skipDb }, async () => {
  const lain = Array.from({ length: 4 }, (_, i) => ({ login: `loket.${i + 3}`, grupuser: 'petugas', loket: i + 3 }));
  for (const user of lain) await buatPetugas({ login: user.login, namalengkap: user.login, loket: user.loket });
  for (let i = 0; i < 6; i += 1) await createQueue({ poliCode: i % 2 ? 'ANAK' : 'UMUM' });

  const hasil = await Promise.allSettled([siti, dewi, ...lain].map((user) => callNext({ user })));
  const gagal = hasil.filter((item) => item.status === 'rejected');
  assert.equal(gagal.length, 0, gagal.map((item) => item.reason?.message).join('; '));
  const nomor = hasil.map((item) => item.value.queue.tiketreg);
  assert.equal(new Set(nomor).size, 6, `nomor ganda: ${nomor.join(', ')}`);
  const loket = hasil.map((item) => item.value.queue.loket);
  assert.equal(new Set(loket).size, 6);
  assert.equal(await prisma.pendaftaran.count({ where: { status_pendaftaran: 'called' } }), 6);
});

test('database lama tanpa SKIP LOCKED (MariaDB 10.4 bawaan XAMPP): Panggil tetap berjalan dan loket bersamaan mendapat nomor berbeda', { skip: skipDb }, async () => {
  aturSkipLocked(false);
  try {
    const lain = Array.from({ length: 4 }, (_, i) => ({ login: `loket.${i + 3}`, grupuser: 'petugas', loket: i + 3 }));
    for (const user of lain) await buatPetugas({ login: user.login, namalengkap: user.login, loket: user.loket });
    for (let i = 0; i < 7; i += 1) await createQueue({ poliCode: i % 2 ? 'ANAK' : 'UMUM' });

    const hasil = await Promise.allSettled([siti, dewi, ...lain].map((user) => callNext({ user })));
    const gagal = hasil.filter((item) => item.status === 'rejected');
    assert.equal(gagal.length, 0, gagal.map((item) => item.reason?.message).join('; '));
    const nomor = hasil.map((item) => item.value.queue.tiketreg);
    assert.equal(new Set(nomor).size, 6, `nomor ganda: ${nomor.join(', ')}`);

    await finish(hasil[0].value.queue.tiketreg, siti);
    const { queue } = await callNext({ user: siti, poliCode: 'UMUM' });
    assert.equal(queue.status_pendaftaran, 'called');
    assert.equal(await prisma.pendaftaran.count({ where: { status_pendaftaran: 'waiting' } }), 0);
  } finally {
    aturSkipLocked(null);
  }
});

test('sisa satu tiket diperebutkan dua loket: satu mendapat tiket, satu diberi tahu antrean kosong', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  const hasil = await Promise.allSettled([callNext({ user: siti }), callNext({ user: dewi })]);
  const berhasil = hasil.filter((item) => item.status === 'fulfilled');
  const gagal = hasil.filter((item) => item.status === 'rejected');
  assert.equal(berhasil.length, 1);
  assert.equal(gagal.length, 1);
  assert.equal(gagal[0].reason.details?.code, 'QUEUE_EMPTY');
});

test('tombol Panggil ditekan dua kali bersamaan di loket yang sama hanya memanggil satu nomor', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  const hasil = await Promise.allSettled([callNext({ user: siti }), callNext({ user: siti })]);
  assert.equal(hasil.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(hasil.find((item) => item.status === 'rejected').reason.status, 409);
  assert.equal(await prisma.pendaftaran.count({ where: { status_pendaftaran: 'called', loket: 1 } }), 1);
});

test('loket lain tidak bisa memanggil ulang, melewati, atau menyelesaikan antrian milik loket lain', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  for (const aksi of [recall, skip, finish]) {
    await assert.rejects(aksi('A-001', dewi), (error) => {
      assert.equal(error.status, 403);
      assert.match(error.message, /sedang dilayani Loket 01/);
      return true;
    }, aksi.name);
  }
  const row = await prisma.pendaftaran.findFirst({ include: { task: true } });
  assert.equal(row.status_pendaftaran, 'called');
  assert.equal(row.jumlah_panggil, 1);
  assert.equal(row.task.task3, null);

  // Loket pemiliknya tetap bisa memproses.
  const { queue } = await finish('A-001', siti);
  assert.equal(queue.status_pendaftaran, 'done');
});

test('petugas yang loketnya dipindah Admin tetap bisa menyelesaikan antrian yang ia panggil', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  const { queue } = await finish('A-001', { ...siti, loket: 5 });
  assert.equal(queue.status_pendaftaran, 'done');
});

test('daftar antrian petugas memuat semua poli, bukan hanya poli penugasan', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });
  const semua = await listQueues({ user: siti });
  assert.deepEqual(semua.map((row) => row.tiketreg).sort(), ['A-001', 'B-001']);
  const anak = await listQueues({ user: siti, poliCode: 'ANAK' });
  assert.deepEqual(anak.map((row) => row.tiketreg), ['B-001']);
});

test('API Panggil Berikutnya tanpa poli: siaran memuat loket petugas dan suara menyebut loketnya', { skip: skipDb }, async () => {
  await prisma.user.update({ where: { login: dewi.login }, data: { password: await hashPassword('rahasia123') } });
  const app = createApp();
  const siaran = [];
  const suara = [];
  app.set('socketManager', { broadcastUpdate: (event) => siaran.push(event), emitTTS: (event) => suara.push(event) });
  const masuk = await request(app).post('/api/auth/login').send({ login: dewi.login, password: 'rahasia123', grupuser: 'petugas' });
  assert.equal(masuk.status, 200);
  const cookie = masuk.headers['set-cookie'];

  await createQueue({ poliCode: 'UMUM' });
  const res = await request(app).post('/api/antrian/panggil').set('Cookie', cookie).send({});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.tiketreg, 'A-001');
  assert.equal(res.body.data.loket, 2);
  assert.equal(siaran[0].queue.loket, 2);
  assert.equal(suara[0].queue.loket, 2);

  const lagi = await request(app).post('/api/antrian/panggil').set('Cookie', cookie).send({});
  assert.equal(lagi.status, 409);
});

test('nomor yang belum dipanggil: Selesai/Lewati/Panggil Ulang memberi pesan status (AD #8), bukan "dilayani loket lain"', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM' });
  await assert.rejects(finish('A-001', siti), (error) => {
    assert.equal(error.status, 400);
    assert.equal(error.message, 'Antrian belum dipanggil / tidak sedang dilayani');
    return true;
  });
  await assert.rejects(skip('A-001', siti), (error) => error.status === 400 && /setelah dipanggil/.test(error.message));
  await assert.rejects(recall('A-001', siti), (error) => error.status === 400 && /berstatus called/.test(error.message));
  // Nomor yang sudah selesai di loket lain juga mendapat pesan status.
  await callNext({ user: dewi });
  await finish('A-001', dewi);
  await assert.rejects(finish('A-001', siti), (error) => error.status === 400);
  const row = await prisma.pendaftaran.findFirst();
  assert.equal(row.status_pendaftaran, 'done');
});
