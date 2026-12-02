import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, prisma } from '../helpers/database.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { env } from '../../src/config/env.js';
import { buatPasienBaru, perbaruiPasien, normBerikutnya, validasiDataPasien } from '../../src/services/patient.service.js';
import { seedDemoPasien, DEMO_PASIEN } from '../../scripts/demo-data.js';

// Data pasien untuk halaman Pendaftaran (Keputusan 20): cari pasien lama, No. RM otomatis, NIK/BPJS tidak ganda.
const app = createApp();
const PASSWORD = 'rahasia123';

function data(ubah = {}) {
  return validasiDataPasien({
    nama: 'Pasien Baru', nik: '3303011111110001', no_bpjs: '', tgllahir: '1990-01-01', jenis_kelamin: 'L',
    telp: '081234567890', alamat: 'Purbalingga', ...ubah
  });
}

async function cookiePetugas() {
  const res = await request(app).post('/api/auth/login').send({ login: 'siti.loket1', password: PASSWORD });
  assert.equal(res.status, 200);
  return (res.headers['set-cookie'] || []).find((item) => item.startsWith(`${env.cookieName}=`)).split(';')[0];
}

beforeEach(async () => {
  if (skipDb) return;
  await resetDatabase();
  await prisma.user.create({
    data: { login: 'siti.loket1', password: await hashPassword(PASSWORD), grupuser: 'petugas', namalengkap: 'Siti', loket: 1 }
  });
});
after(async () => { await prisma.$disconnect(); });

test('No. RM pasien baru dibuat otomatis 6 digit berurutan dan melewati No. RM lama berformat lain', { skip: skipDb }, async () => {
  assert.equal(await normBerikutnya(), '000001');
  await prisma.pasien.create({ data: { norm: 'RM-LAMA-9', nama: 'Format lama' } });
  const pertama = await buatPasienBaru(prisma, data());
  assert.equal(pertama.norm, '000001');
  const kedua = await buatPasienBaru(prisma, data({ nik: '3303011111110002' }));
  assert.equal(kedua.norm, '000002');
  await prisma.pasien.create({ data: { norm: '000041', nama: 'Data lama' } });
  const ketiga = await buatPasienBaru(prisma, data({ nik: '3303011111110003' }));
  assert.equal(ketiga.norm, '000042', 'melanjutkan dari No. RM 6 digit terbesar');
});

test('dua loket menyimpan pasien baru bersamaan tetap mendapat No. RM berbeda', { skip: skipDb }, async () => {
  const hasil = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      prisma.$transaction((tx) => buatPasienBaru(tx, data({ nik: `33030111111100${String(i + 10)}` })))
    )
  );
  const norm = hasil.map((p) => p.norm).sort();
  assert.deepEqual(norm, ['000001', '000002', '000003', '000004', '000005', '000006']);
  assert.equal(await prisma.pasien.count(), 6);
});

test('NIK yang sudah terdaftar ditolak dan diarahkan ke Pasien Lama dengan No. RM-nya', { skip: skipDb }, async () => {
  await buatPasienBaru(prisma, data({ nama: 'Ahmad' }));
  await assert.rejects(buatPasienBaru(prisma, data({ nama: 'Orang Lain' })), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details.field, 'nik');
    assert.equal(error.details.norm, '000001');
    assert.match(error.message, /NIK sudah terdaftar atas pasien Ahmad \(No\. RM 000001\)\. Gunakan menu Pasien Lama/);
    return true;
  });
  assert.equal(await prisma.pasien.count(), 1);
});

test('NIK sama yang disimpan dua loket bersamaan: satu berhasil, satu ditolak NIK terdaftar', { skip: skipDb }, async () => {
  const hasil = await Promise.allSettled([
    prisma.$transaction((tx) => buatPasienBaru(tx, data())),
    prisma.$transaction((tx) => buatPasienBaru(tx, data()))
  ]);
  assert.equal(hasil.filter((h) => h.status === 'fulfilled').length, 1);
  const gagal = hasil.find((h) => h.status === 'rejected').reason;
  assert.equal(gagal.status, 409);
  assert.equal(gagal.details.field, 'nik');
  assert.equal(await prisma.pasien.count(), 1);
});

test('No. BPJS yang sudah dipakai pasien lain ditolak', { skip: skipDb }, async () => {
  await buatPasienBaru(prisma, data({ no_bpjs: '0001234567801' }));
  await assert.rejects(buatPasienBaru(prisma, data({ nik: '3303011111110002', no_bpjs: '0001234567801' })), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details.field, 'no_bpjs');
    return true;
  });
});

test('data pasien lama bisa diperbarui, tetapi tidak boleh memakai NIK pasien lain', { skip: skipDb }, async () => {
  const ahmad = await buatPasienBaru(prisma, data({ nama: 'Ahmad' }));
  const budi = await buatPasienBaru(prisma, data({ nama: 'Budi', nik: '3303011111110002' }));
  const baru = await perbaruiPasien(prisma, ahmad.norm, data({ nama: 'Ahmad', alamat: 'Alamat Baru', telp: '085700001111' }));
  assert.equal(baru.alamat, 'Alamat Baru');
  assert.equal(baru.telp, '085700001111');
  // NIK miliknya sendiri boleh tetap sama.
  await perbaruiPasien(prisma, ahmad.norm, data({ nama: 'Ahmad' }));
  await assert.rejects(perbaruiPasien(prisma, budi.norm, data({ nama: 'Budi' })), (error) => error.status === 409);
  await assert.rejects(perbaruiPasien(prisma, '999999', data({ nik: '3303011111110009' })), (error) => error.status === 404);
});

test('cari pasien lama dengan No. RM, No. RM pendek, NIK, No. BPJS, dan nama', { skip: skipDb }, async () => {
  await seedDemoPasien(prisma);
  const cookie = await cookiePetugas();
  const cari = async (kata) => request(app).get('/api/pasien').query({ cari: kata }).set('Cookie', cookie);

  const norm = await cari('000002');
  assert.equal(norm.status, 200);
  assert.deepEqual(norm.body.data.pasien.map((p) => p.nama), ['Siti Aminah']);
  assert.deepEqual((await cari('2')).body.data.pasien.map((p) => p.norm), ['000002'], 'No. RM pendek dilengkapi nol');
  assert.deepEqual((await cari('3303011506780001')).body.data.pasien.map((p) => p.norm), ['000001']);
  assert.deepEqual((await cari('0001234567804')).body.data.pasien.map((p) => p.norm), ['000004']);
  assert.deepEqual((await cari('sari')).body.data.pasien.map((p) => p.nama), ['Dewi Kartika Sari']);
  assert.deepEqual((await cari('  BUDI  ')).body.data.pasien.map((p) => p.nama), ['Budi Hartono'], 'nama tanpa membedakan huruf besar');

  // Seluruh data pasien dikirim agar formulir terisi otomatis.
  const siti = norm.body.data.pasien[0];
  const demo = DEMO_PASIEN.find((p) => p.norm === '000002');
  assert.deepEqual(siti, {
    norm: '000002', nama: demo.nama, nik: demo.nik, no_bpjs: demo.no_bpjs, tgllahir: demo.tgllahir,
    jenis_kelamin: 'P', telp: demo.telp, alamat: demo.alamat
  });
  // Karakter pengganti database dicari apa adanya, tidak memunculkan semua pasien.
  for (const kata of ['%%%', '___', 'a_i', "'; DROP TABLE Pasien; --"]) {
    assert.deepEqual((await cari(kata)).body.data.pasien, [], `"${kata}" tidak boleh cocok dengan pasien mana pun`);
  }
  assert.equal(await prisma.pasien.count(), DEMO_PASIEN.length);
  const panjang = await cari('x'.repeat(101));
  assert.equal(panjang.status, 400);
  assert.match(panjang.body.message, /terlalu panjang/);
  const tidakAda = await cari('Tidak Ada Orangnya');
  assert.equal(tidakAda.status, 200);
  assert.deepEqual(tidakAda.body.data.pasien, []);
});

test('cari pasien: kata kosong atau nama terlalu pendek ditolak, hasil dibatasi 10', { skip: skipDb }, async () => {
  const cookie = await cookiePetugas();
  assert.equal((await request(app).get('/api/pasien').set('Cookie', cookie)).status, 400);
  const pendek = await request(app).get('/api/pasien').query({ cari: 'ab' }).set('Cookie', cookie);
  assert.equal(pendek.status, 400);
  assert.match(pendek.body.message, /minimal 3 huruf/);

  for (let i = 1; i <= 12; i += 1) {
    await prisma.pasien.create({ data: { norm: String(i).padStart(6, '0'), nama: `Pasien Sama ${i}` } });
  }
  const banyak = await request(app).get('/api/pasien').query({ cari: 'pasien sama' }).set('Cookie', cookie);
  assert.equal(banyak.body.data.pasien.length, 10);
  assert.equal(banyak.body.data.lebih, true);
  // Nomor yang persis cocok selalu tampil paling atas walau ada banyak nama mirip.
  const persis = await request(app).get('/api/pasien').query({ cari: '12' }).set('Cookie', cookie);
  assert.equal(persis.body.data.pasien[0].norm, '000012');
});

test('cari dan buka data pasien wajib login petugas atau admin', { skip: skipDb }, async () => {
  await seedDemoPasien(prisma);
  assert.equal((await request(app).get('/api/pasien').query({ cari: 'Siti' })).status, 401);
  const cookie = await cookiePetugas();
  const detail = await request(app).get('/api/pasien/000005').set('Cookie', cookie);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.nama, 'Rizky Pratama');
  assert.equal(detail.body.data.tgllahir, '2019-02-04');
  assert.equal((await request(app).get('/api/pasien/999999').set('Cookie', cookie)).status, 404);
});

test('seed demo pasien bisa dijalankan ulang tanpa data ganda', { skip: skipDb }, async () => {
  await seedDemoPasien(prisma);
  await seedDemoPasien(prisma);
  assert.equal(await prisma.pasien.count(), DEMO_PASIEN.length);
  assert.equal(await normBerikutnya(), '000006', 'pasien baru setelah data demo mendapat No. RM 000006');
});
