import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, callNext, skip, finish } from '../../src/services/antrian.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { jakartaWeekday } from '../../src/utils/date.js';

// Pendaftaran pasien di loket (Keputusan 20, F45): data pasien disimpan ke tiket yang sedang dilayani
// loket ini; tiket tidak pernah dibuat dari halaman Pendaftaran.
const PASSWORD = 'rahasia123';
const siti = { login: 'siti.loket1', grupuser: 'petugas', loket: 1 };
const dewi = { login: 'dewi.loket2', grupuser: 'petugas', loket: 2 };
const HARI_INI = jakartaWeekday();
const HARI_LAIN = (HARI_INI % 7) + 1;

let app;
let kabar;
let siaran;

const PASIEN_BARU = {
  mode: 'baru', nama: 'Wahyu Nugroho', nik: '3303011201900001', no_bpjs: '', tgllahir: '1990-01-12',
  jenis_kelamin: 'L', telp: '081234567890', alamat: 'Jl. Mayjend Sungkono No. 3, Purbalingga'
};

async function masuk(login) {
  const res = await request(app).post('/api/auth/login').send({ login, password: PASSWORD });
  assert.equal(res.status, 200, res.body.message);
  return res.headers['set-cookie'];
}

function simpan(cookie, tiket, body) {
  return request(app).put(`/api/antrian/${tiket}/pendaftaran`).set('Cookie', cookie).send(body);
}

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await buatPoli();
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  const password = await hashPassword(PASSWORD);
  await buatPetugas({ login: siti.login, namalengkap: 'Siti', loket: 1, password });
  await buatPetugas({ login: dewi.login, namalengkap: 'Dewi', loket: 2, password });
  await prisma.user.create({ data: { login: 'admin', password, grupuser: 'admin', namalengkap: 'Admin' } });
  await prisma.dokter.createMany({
    data: [
      { kodedokter: 'DOK-1', namadokter: 'dr. Andi', kode_poli: 'UMUM', aktif: 1 },
      { kodedokter: 'DOK-2', namadokter: 'dr. Budi', kode_poli: 'UMUM', aktif: 0 },
      { kodedokter: 'DOK-3', namadokter: 'dr. Citra', kode_poli: 'UMUM', aktif: 1 },
      { kodedokter: 'DOK-4', namadokter: 'dr. Dina, Sp.A', kode_poli: 'ANAK', aktif: 1 },
      { kodedokter: 'DOK-5', namadokter: 'dr. Eko', kode_poli: 'UMUM', aktif: 1 }
    ]
  });
  await prisma.jadwalDokter.createMany({
    data: [
      { kodedokter: 'DOK-1', hari: HARI_INI, jam_mulai: '13:00', jam_selesai: '16:00', kuota: 10 },
      { kodedokter: 'DOK-1', hari: HARI_INI, jam_mulai: '08:00', jam_selesai: '11:00', kuota: 20 },
      { kodedokter: 'DOK-2', hari: HARI_INI, jam_mulai: '07:00', jam_selesai: '10:00' },
      { kodedokter: 'DOK-3', hari: HARI_INI, jam_mulai: '09:00', jam_selesai: '12:00' },
      { kodedokter: 'DOK-4', hari: HARI_INI, jam_mulai: '08:00', jam_selesai: '12:00' },
      // dr. Eko hanya praktik di hari lain.
      { kodedokter: 'DOK-5', hari: HARI_LAIN, jam_mulai: '08:00', jam_selesai: '12:00' }
    ]
  });
  app = createApp();
  kabar = [];
  siaran = [];
  app.set('socketManager', {
    broadcastUpdate: (event) => siaran.push(event), emitTTS: () => {}, kabarkanPetugas: (event) => kabar.push(event)
  });
});
after(async () => { await prisma.$disconnect(); });

test('daftar dokter hanya dari poli itu yang praktik hari ini, dokter hadir di atas, dua jadwal digabung', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  const res = await request(app).get('/api/poli/umum/dokter-hari-ini').set('Cookie', cookie);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.kode_poli, 'UMUM');
  assert.equal(res.body.data.hari, HARI_INI);
  assert.deepEqual(res.body.data.dokter.map((d) => [d.kodedokter, d.hadir]), [['DOK-1', true], ['DOK-3', true], ['DOK-2', false]]);
  assert.deepEqual(res.body.data.dokter[0].jadwal, [
    { jam_mulai: '08:00', jam_selesai: '11:00', kuota: 20 },
    { jam_mulai: '13:00', jam_selesai: '16:00', kuota: 10 }
  ]);
  const anak = await request(app).get('/api/poli/ANAK/dokter-hari-ini').set('Cookie', cookie);
  assert.deepEqual(anak.body.data.dokter.map((d) => d.namadokter), ['dr. Dina, Sp.A']);
  assert.equal((await request(app).get('/api/poli/TIDAKADA/dokter-hari-ini').set('Cookie', cookie)).status, 404);
  assert.equal((await request(app).get('/api/poli/UMUM/dokter-hari-ini')).status, 401, 'wajib login');
});

test('simpan Pasien Baru ke tiket yang sedang dilayani: No. RM otomatis, dokter, penjamin, keterangan', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  await callNext({ user: siti });

  const res = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM', dokter: 'DOK-1', keterangan: 'Demam 3 hari' });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.pasien_baru, true);
  assert.equal(res.body.data.pasien.norm, '000001');
  assert.equal(res.body.data.pasien.tgllahir, '1990-01-12');
  assert.equal(res.body.data.dokterRef.namadokter, 'dr. Andi');
  assert.equal(res.body.data.poliRef.poli, 'Poli Umum');
  assert.equal(res.body.data.status_pendaftaran, 'called', 'Simpan tidak menyelesaikan antrian; Selesai tetap di Panel Loket');

  const tiket = await prisma.pendaftaran.findFirst({ where: { tiketreg: 'A-001' }, include: { task: true } });
  assert.equal(tiket.norm, '000001');
  assert.equal(tiket.dokter, 'DOK-1');
  assert.equal(tiket.keterangan, 'Demam 3 hari');
  assert.equal(tiket.task.task3, null);
  assert.equal(await prisma.pendaftaran.count(), 1, 'tidak ada tiket baru yang dibuat');
  // Hanya perangkat petugas yang dikabari; Display/Kiosk tidak menerima data pasien.
  assert.equal(siaran.length, 0);
  assert.equal(kabar.length, 1);
  assert.equal(kabar[0].actionType, 'register');
  assert.equal(kabar[0].queue.pasien.nama, 'Wahyu Nugroho');
});

test('simpan Pasien Lama memperbarui datanya dan menautkannya ke tiket', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await prisma.pasien.create({
    data: { norm: '000007', nama: 'Siti Aminah', nik: '3303024203850002', tgllahir: new Date('1985-03-02T00:00:00Z'), jenis_kelamin: 'P', telp: '0857', alamat: 'Lama' }
  });
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  await callNext({ user: siti });

  const res = await simpan(cookie, 'A-001', {
    pasien: { mode: 'lama', norm: '000007', nama: 'Siti Aminah', nik: '3303024203850002', no_bpjs: '0001234567802', tgllahir: '1985-03-02', jenis_kelamin: 'P', telp: '085726110022', alamat: 'Alamat Baru' },
    jenisantrian: 'BPJS', dokter: ''
  });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.pasien_baru, false);
  assert.equal(res.body.data.norm, '000007');
  assert.equal(res.body.data.dokter, null, 'kosong = dokter jaga poliklinik');
  const pasien = await prisma.pasien.findUnique({ where: { norm: '000007' } });
  assert.equal(pasien.alamat, 'Alamat Baru');
  assert.equal(pasien.no_bpjs, '0001234567802');
  assert.equal(await prisma.pasien.count(), 1);
});

test('NIK yang sudah terdaftar di Pasien Baru ditolak dan tiket tidak berubah', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await prisma.pasien.create({ data: { norm: '000003', nama: 'Wahyu Lama', nik: PASIEN_BARU.nik } });
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  const res = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM' });
  assert.equal(res.status, 409);
  assert.match(res.body.message, /NIK sudah terdaftar atas pasien Wahyu Lama \(No\. RM 000003\)\. Gunakan menu Pasien Lama/);
  assert.equal(res.body.details.norm, '000003');
  assert.equal((await prisma.pendaftaran.findFirst()).norm, null);
  assert.equal(await prisma.pasien.count(), 1);
});

test('tiket yang belum dipanggil, sudah Selesai, atau Batal tidak bisa didaftarkan dan tidak membuat tiket', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });

  const belum = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU });
  assert.equal(belum.status, 400);
  assert.equal(belum.body.message, 'Antrian belum dipanggil / tidak sedang dilayani');

  await callNext({ user: siti });
  await finish('A-001', siti);
  const selesai = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU });
  assert.equal(selesai.status, 409);
  assert.match(selesai.body.message, /A-001 sudah selesai dilayani; tidak bisa didaftarkan lagi/);

  await callNext({ user: siti });
  await prisma.pendaftaran.updateMany({ where: { tiketreg: 'A-002' }, data: { status_pendaftaran: 'cancelled' } });
  const batal = await simpan(cookie, 'A-002', { pasien: PASIEN_BARU });
  assert.equal(batal.status, 409);
  assert.match(batal.body.message, /A-002 sudah batal/);

  assert.equal((await simpan(cookie, 'Z-999', { pasien: PASIEN_BARU })).status, 404);
  assert.equal(await prisma.pendaftaran.count(), 2, 'tidak ada tiket baru');
  assert.equal(await prisma.pasien.count(), 0);
});

test('loket lain tidak bisa mendaftarkan tiket yang sedang dilayani Loket 01; admin tanpa loket ditolak', { skip: skipDb }, async () => {
  const cookieDewi = await masuk(dewi.login);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  const res = await simpan(cookieDewi, 'A-001', { pasien: PASIEN_BARU });
  assert.equal(res.status, 403);
  assert.equal(res.body.message, 'Antrian A-001 sedang dilayani Loket 01');
  const admin = await simpan(await masuk('admin'), 'A-001', { pasien: PASIEN_BARU });
  assert.equal(admin.status, 403);
  assert.equal(await prisma.pasien.count(), 0);
});

test('penjamin boleh diubah petugas; pasien BPJS wajib No. Kartu BPJS 13 digit', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  await callNext({ user: siti });

  const tanpaKartu = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'BPJS' });
  assert.equal(tanpaKartu.status, 400);
  assert.match(tanpaKartu.body.details.fields.no_bpjs, /wajib/);
  // Penjamin tidak dikirim → mengikuti tiket Kiosk (BPJS) → tetap wajib kartu.
  assert.equal((await simpan(cookie, 'A-001', { pasien: PASIEN_BARU })).status, 400);
  assert.equal((await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'ASURANSI' })).status, 400);

  // Kartu BPJS pasien tidak berlaku → petugas mengganti ke Umum.
  const umum = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'umum' });
  assert.equal(umum.status, 200, umum.body.message);
  assert.equal(umum.body.data.jenisantrian, 'UMUM');
});

test('dokter harus dari poli tiket, praktik hari ini, dan hadir', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  const coba = (dokter) => simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM', dokter });

  const tidakHadir = await coba('DOK-2');
  assert.equal(tidakHadir.status, 409);
  assert.match(tidakHadir.body.message, /dr\. Budi tidak hadir hari ini/);
  const poliLain = await coba('DOK-4');
  assert.equal(poliLain.status, 409);
  assert.match(poliLain.body.message, /tidak praktik di poli ini hari ini/);
  assert.equal((await coba('DOK-5')).status, 409, 'dokter yang praktik di hari lain');
  assert.equal((await coba('DOK-99')).status, 404);
  assert.equal(await prisma.pasien.count(), 0, 'tidak ada pasien tersimpan saat dokter salah');
  const benar = await coba('DOK-3');
  assert.equal(benar.status, 200, benar.body.message);
  assert.equal(benar.body.data.dokter, 'DOK-3');
});

test('simpan ulang untuk koreksi tidak membuat pasien kedua; setelah Selesai tercatat task3 dan tidak bisa disimpan lagi', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });

  const pertama = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM' });
  assert.equal(pertama.status, 200);
  // Klik ganda / jawaban server hilang: Pasien Baru yang sama dikirim lagi.
  const ulang = await simpan(cookie, 'A-001', { pasien: { ...PASIEN_BARU, telp: '081299990000' }, jenisantrian: 'UMUM' });
  assert.equal(ulang.status, 200, ulang.body.message);
  assert.equal(ulang.body.data.pasien.norm, '000001');
  assert.equal(ulang.body.data.pasien_baru, false);
  // Koreksi lewat Pasien Lama (halaman berpindah ke data pasien yang tersimpan).
  const koreksi = await simpan(cookie, 'A-001', { pasien: { ...PASIEN_BARU, mode: 'lama', norm: '000001', nama: 'Wahyu Nugroho Putra' }, jenisantrian: 'UMUM', dokter: 'DOK-1' });
  assert.equal(koreksi.status, 200, koreksi.body.message);
  assert.equal(await prisma.pasien.count(), 1);
  assert.equal((await prisma.pasien.findUnique({ where: { norm: '000001' } })).nama, 'Wahyu Nugroho Putra');

  await finish('A-001', siti);
  const tiket = await prisma.pendaftaran.findFirst({ include: { task: true } });
  assert.equal(tiket.status_pendaftaran, 'done');
  assert.ok(tiket.task.task3, 'task3 tercatat saat Selesai');
  assert.equal(tiket.norm, '000001');
  assert.equal((await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM' })).status, 409);
});

test('tiket yang dilewati saat petugas mengisi data: simpan ditolak', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  await skip('A-001', siti);
  const res = await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM' });
  assert.equal(res.status, 400);
  assert.equal(await prisma.pasien.count(), 0);
});

test('dua loket menyimpan pasien baru bersamaan mendapat No. RM berbeda', { skip: skipDb }, async () => {
  const [cookieSiti, cookieDewi] = [await masuk(siti.login), await masuk(dewi.login)];
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'ANAK' });
  await callNext({ user: siti });
  await callNext({ user: dewi });
  const [a, b] = await Promise.all([
    simpan(cookieSiti, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM' }),
    simpan(cookieDewi, 'B-001', { pasien: { ...PASIEN_BARU, nama: 'Anak Dewi', nik: '3303014505200002', tgllahir: '2020-05-05' }, jenisantrian: 'UMUM', dokter: 'DOK-4' })
  ]);
  assert.equal(a.status, 200, a.body.message);
  assert.equal(b.status, 200, b.body.message);
  assert.deepEqual([a.body.data.pasien.norm, b.body.data.pasien.norm].sort(), ['000001', '000002']);
});

test('isian tidak lengkap ditolak dengan daftar kesalahan; Pasien Lama tanpa No. RM ditolak', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ user: siti });
  const kosong = await simpan(cookie, 'A-001', { pasien: { mode: 'baru' }, jenisantrian: 'UMUM' });
  assert.equal(kosong.status, 400);
  assert.deepEqual(Object.keys(kosong.body.details.fields).sort(), ['alamat', 'jenis_kelamin', 'nama', 'nik', 'telp', 'tgllahir']);
  assert.equal((await simpan(cookie, 'A-001', { pasien: { ...PASIEN_BARU, mode: 'lama' } })).status, 400);
  assert.equal((await simpan(cookie, 'A-001', { pasien: { ...PASIEN_BARU, mode: 'apa' } })).status, 400);
  assert.equal((await simpan(cookie, 'A-001', { pasien: PASIEN_BARU, jenisantrian: 'UMUM', keterangan: 'x'.repeat(256) })).status, 400);
  assert.equal((await simpan(cookie, 'A-001', { pasien: { ...PASIEN_BARU, mode: 'lama', norm: '999999' }, jenisantrian: 'UMUM' })).status, 404);
  assert.equal(await prisma.pasien.count(), 0);
});
