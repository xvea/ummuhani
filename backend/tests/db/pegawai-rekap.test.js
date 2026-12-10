import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, prisma } from '../helpers/database.js';
import { createQueue, callNext, finish, skip, resetPermintaanKiosk } from '../../src/services/antrian.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { jakartaDateString, prismaDate } from '../../src/utils/date.js';

// Chat 11: Manajemen Pegawai (FR-07, AD #10) dan Rekap Antrian (FR-08, AD #11).
const PASSWORD = 'rahasia123';
const HARI_INI = jakartaDateString();
let app;

async function masuk(login, grupuser) {
  const res = await request(app).post('/api/auth/login').send({ login, password: PASSWORD, grupuser });
  return res;
}
async function cookie(login) {
  const res = await masuk(login);
  assert.equal(res.status, 200, res.body.message);
  return res.headers['set-cookie'];
}

beforeEach(async () => {
  if (skipDb) return;
  resetPermintaanKiosk();
  await resetDatabase();
  await buatPoli({ kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', urutan: 1 });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  const password = await hashPassword(PASSWORD);
  await prisma.user.createMany({
    data: [
      { login: 'admin', password, grupuser: 'admin', namalengkap: 'Admin Utama' },
      { login: 'siti.loket1', password, grupuser: 'petugas', namalengkap: 'Siti', loket: 1, nip: '111' },
      { login: 'budi.loket3', password, grupuser: 'petugas', namalengkap: 'Budi', loket: 3 }
    ]
  });
  app = createApp();
  app.set('socketManager', { broadcastUpdate: () => {}, emitTTS: () => {}, kabarkanPetugas: () => {}, broadcastPoliUpdate: () => {} });
});
after(async () => { await prisma.$disconnect(); });

test('daftar pegawai memuat petugas dan admin (admin hanya tampil) beserta jumlah layanan', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  await callNext({ user: { login: 'siti.loket1', grupuser: 'petugas', loket: 1 } });
  const admin = await cookie('admin');
  const res = await request(app).get('/api/admin/users').set('Cookie', admin);
  assert.equal(res.status, 200);
  const peta = Object.fromEntries(res.body.data.map((u) => [u.login, u]));
  assert.equal(peta.admin.grupuser, 'admin');
  assert.equal(peta['siti.loket1'].jumlah_layanan, 1);
  assert.equal(peta['budi.loket3'].jumlah_layanan, 0);
  assert.ok(res.body.data.every((u) => u.password === undefined && u.token === undefined));
});

test('tambah petugas: validasi per isian, username/NIP ganda ditolak jelas, akun baru bisa login', { skip: skipDb }, async () => {
  const admin = await cookie('admin');
  const kirim = (body) => request(app).post('/api/admin/users').set('Cookie', admin).send(body);
  assert.equal((await kirim({ login: 'ani loket', password: 'Password1', namalengkap: 'Ani' })).body.details.field, 'login');
  assert.equal((await kirim({ login: 'ani', password: 'pendek', namalengkap: 'Ani' })).body.details.field, 'password');
  assert.equal((await kirim({ login: 'ani', password: 'Password1', namalengkap: 'Ani', loket: 100 })).body.details.field, 'loket');
  const ganda = await kirim({ login: 'siti.loket1', password: 'Password1', namalengkap: 'Siti 2' });
  assert.equal(ganda.status, 409);
  assert.equal(ganda.body.details.field, 'login');
  const nip = await kirim({ login: 'ani', password: 'Password1', namalengkap: 'Ani', nip: '111' });
  assert.equal(nip.status, 409);
  assert.equal(nip.body.details.field, 'nip');
  const ok = await kirim({ login: 'ani.loket5', password: PASSWORD, namalengkap: 'Ani Lestari', nip: '222', loket: 5 });
  assert.equal(ok.status, 201, ok.body.message);
  assert.equal((await masuk('ani.loket5')).status, 200);
});

test('ubah petugas: nonaktif → tidak bisa login dan sesi lama berakhir; ganti password; NIP milik orang lain ditolak', { skip: skipDb }, async () => {
  const admin = await cookie('admin');
  const budi = await cookie('budi.loket3');
  const nonaktif = await request(app).put('/api/admin/users/budi.loket3').set('Cookie', admin).send({ aktif: 0, loket: 4 });
  assert.equal(nonaktif.status, 200);
  assert.equal((await request(app).get('/api/auth/me').set('Cookie', budi)).status, 401);
  assert.equal((await masuk('budi.loket3')).status, 403);
  await request(app).put('/api/admin/users/budi.loket3').set('Cookie', admin).send({ aktif: 1, password: 'PasswordBaru1' });
  assert.equal((await request(app).post('/api/auth/login').send({ login: 'budi.loket3', password: 'PasswordBaru1' })).status, 200);
  const nip = await request(app).put('/api/admin/users/budi.loket3').set('Cookie', admin).send({ nip: '111' });
  assert.equal(nip.status, 409);
  assert.equal((await request(app).put('/api/admin/users/siti.loket1').set('Cookie', admin).send({ nip: '111' })).status, 200, 'NIP sendiri boleh');
  const diriSendiri = await request(app).put('/api/admin/users/admin').set('Cookie', admin).send({ aktif: 0 });
  assert.equal(diriSendiri.status, 409);
  assert.match(diriSendiri.body.message, /sedang digunakan/);
});

test('administrator: admin bisa menambah dan mengelola admin lain, tanpa nomor loket, peran tetap, tidak menonaktifkan diri sendiri', { skip: skipDb }, async () => {
  const admin = await cookie('admin');
  const kirim = (body) => request(app).post('/api/admin/users').set('Cookie', admin).send(body);
  assert.equal((await kirim({ login: 'dina', password: 'Password1', namalengkap: 'Dina', grupuser: 'kepala' })).body.details.field, 'grupuser');
  const denganLoket = await kirim({ login: 'dina', password: 'Password1', namalengkap: 'Dina', grupuser: 'admin', loket: 2 });
  assert.equal(denganLoket.status, 400);
  assert.equal(denganLoket.body.details.field, 'loket');
  const baru = await kirim({ login: 'dina.admin', password: PASSWORD, namalengkap: 'Dina Admin', grupuser: 'admin', loket: null });
  assert.equal(baru.status, 201, baru.body.message);
  assert.equal(baru.body.data.grupuser, 'admin');
  assert.equal(baru.body.data.loket, null);
  // Admin baru bisa login sebagai Administrator dan membuka menu Admin
  const dina = (await masuk('dina.admin', 'admin')).headers['set-cookie'];
  assert.equal((await request(app).get('/api/admin/users').set('Cookie', dina)).status, 200);

  const peran = await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ grupuser: 'petugas' });
  assert.equal(peran.status, 400);
  assert.equal(peran.body.details.field, 'grupuser');
  assert.equal((await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ loket: 3 })).status, 400);
  const ubah = await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ namalengkap: 'Dina Lestari', nip: '999', loket: null });
  assert.equal(ubah.status, 200, ubah.body.message);
  assert.equal(ubah.body.data.namalengkap, 'Dina Lestari');

  // Admin mengganti password sendiri: sesinya tetap berjalan. Mengganti password admin lain: sesi admin itu berakhir.
  assert.equal((await request(app).put('/api/admin/users/admin').set('Cookie', admin).send({ password: 'PasswordBaru1' })).status, 200);
  assert.equal((await request(app).get('/api/auth/me').set('Cookie', admin)).status, 200);
  assert.equal((await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ password: 'PasswordDina1' })).status, 200);
  assert.equal((await request(app).get('/api/auth/me').set('Cookie', dina)).status, 401);

  // Nonaktifkan admin lain: sesinya berakhir dan tidak bisa login; diaktifkan lagi bisa login.
  assert.equal((await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ aktif: 0 })).status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ login: 'dina.admin', password: 'PasswordDina1', grupuser: 'admin' })).status, 403);
  assert.equal((await request(app).put('/api/admin/users/dina.admin').set('Cookie', admin).send({ aktif: 1 })).status, 200);
  assert.equal((await request(app).post('/api/auth/login').send({ login: 'dina.admin', password: 'PasswordDina1', grupuser: 'admin' })).status, 200);

  // Hapus admin lain boleh; hapus diri sendiri tidak.
  assert.equal((await request(app).delete('/api/admin/users/admin').set('Cookie', admin)).status, 409);
  assert.equal((await request(app).delete('/api/admin/users/dina.admin').set('Cookie', admin)).status, 200);
  assert.equal(await prisma.user.count({ where: { login: 'dina.admin' } }), 0);

  // Petugas tetap tidak boleh membuat akun apa pun
  const petugas = await cookie('siti.loket1');
  assert.equal((await request(app).post('/api/admin/users').set('Cookie', petugas).send({ login: 'x', password: 'Password1', namalengkap: 'X', grupuser: 'admin' })).status, 403);
});

test('administrator: dua admin yang saling menonaktifkan bersamaan tetap menyisakan satu admin aktif', { skip: skipDb }, async () => {
  const password = await hashPassword(PASSWORD);
  await prisma.user.create({ data: { login: 'admin2', password, grupuser: 'admin', namalengkap: 'Admin Dua' } });
  const a1 = await cookie('admin');
  await new Promise((r) => setTimeout(r, 1100)); // dua login di detik yang sama menghasilkan token identik
  const a2 = await cookie('admin2');
  const [r1, r2] = await Promise.all([
    request(app).put('/api/admin/users/admin2').set('Cookie', a1).send({ aktif: 0 }),
    request(app).put('/api/admin/users/admin').set('Cookie', a2).send({ aktif: 0 })
  ]);
  const berhasil = [r1, r2].filter((r) => r.status === 200).length;
  assert.ok(berhasil <= 1, `hanya satu yang boleh berhasil: ${r1.status} ${r2.status}`);
  assert.ok([r1, r2].every((r) => [200, 401, 409].includes(r.status)), `${r1.status} ${r2.status}`);
  assert.equal(await prisma.user.count({ where: { grupuser: 'admin', aktif: 1 } }) >= 1, true);
});

test('hapus petugas: admin tidak bisa menghapus akunnya sendiri; petugas yang pernah melayani hanya bisa dinonaktifkan', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  await callNext({ user: { login: 'siti.loket1', grupuser: 'petugas', loket: 1 } });
  const admin = await cookie('admin');
  assert.equal((await request(app).delete('/api/admin/users/admin').set('Cookie', admin)).status, 409);
  const riwayat = await request(app).delete('/api/admin/users/siti.loket1').set('Cookie', admin);
  assert.equal(riwayat.status, 409);
  assert.match(riwayat.body.message, /nonaktifkan/);
  assert.equal((await request(app).delete('/api/admin/users/budi.loket3').set('Cookie', admin)).status, 200);
  assert.equal((await request(app).delete('/api/admin/users/budi.loket3').set('Cookie', admin)).status, 404);
  const petugas = await cookie('siti.loket1');
  assert.equal((await request(app).get('/api/admin/users').set('Cookie', petugas)).status, 403);
});

test('rekap: rentang tanggal, filter poli & status, waktu tunggu & layanan, nama pasien/petugas, dilewati', { skip: skipDb }, async () => {
  const siti = { login: 'siti.loket1', grupuser: 'petugas', loket: 1 };
  await prisma.pasien.create({ data: { norm: '000001', nama: 'Ahmad', nik: '3303010101800001' } });
  const a1 = await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  const a2 = await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  await createQueue({ poliCode: 'ANAK', jenisantrian: 'BPJS' });
  await prisma.pendaftaran.update({ where: { noindex: a1.noindex }, data: { norm: '000001' } });
  await callNext({ user: siti });
  await finish(a1.tiketreg, siti);
  await callNext({ user: siti });
  await skip(a2.tiketreg, siti);
  // Waktu task dibuat pasti: tunggu 10 menit, layanan 4 menit.
  await prisma.taskAntrian.update({
    where: { kodebooking: a1.kodebooking },
    data: { task1: new Date('2026-12-02T01:00:00Z'), task2: new Date('2026-12-02T01:10:00Z'), task3: new Date('2026-12-02T01:14:00Z') }
  });
  // Antrian kemarin untuk uji rentang.
  const kemarin = prismaDate(HARI_INI);
  kemarin.setUTCDate(kemarin.getUTCDate() - 1);
  const tglKemarin = kemarin.toISOString().slice(0, 10);
  await prisma.pendaftaran.create({ data: { tiketreg: 'A-001', noantripoli: 1, tanggalberobat: kemarin, poli: 'UMUM', jamdatang: '08:00:00', jenisantrian: 'BPJS', status_pendaftaran: 'done', kodebooking: `${tglKemarin.replaceAll('-', '')}-A-001` } });

  const admin = await cookie('admin');
  const hari = await request(app).get('/api/admin/rekap').set('Cookie', admin);
  assert.equal(hari.status, 200);
  assert.equal(hari.body.data.total, 3);
  const baris = Object.fromEntries(hari.body.data.rows.map((r) => [r.tiketreg, r]));
  assert.equal(baris['A-001'].nama_pasien, 'Ahmad');
  assert.equal(baris['A-001'].nama_petugas, 'Siti');
  assert.equal(baris['A-001'].durasi_tunggu_detik, 600);
  assert.equal(baris['A-001'].durasi_pelayanan_detik, 240);
  assert.equal(baris['A-002'].jumlah_lewati, 1);
  assert.equal(hari.body.data.summary.selesai, 1);
  assert.equal(hari.body.data.summary.dilewati, 1);
  assert.equal(hari.body.data.summary.rata_rata_pelayanan_detik, 240);

  const rentang = await request(app).get('/api/admin/rekap').set('Cookie', admin).query({ tanggal_mulai: tglKemarin, tanggal_selesai: HARI_INI, poli: 'umum' });
  assert.equal(rentang.body.data.total, 3);
  assert.equal(rentang.body.data.rows[0].tiketreg, 'A-001');
  const status = await request(app).get('/api/admin/rekap').set('Cookie', admin).query({ status: 'skipped' });
  assert.deepEqual(status.body.data.rows.map((r) => r.tiketreg), ['A-002']);

  for (const query of [
    { tanggal_mulai: HARI_INI, tanggal_selesai: tglKemarin },
    { tanggal_mulai: '2026-01-01', tanggal_selesai: '2026-12-31' },
    { tanggal_mulai: '2026-02-30' },
    { status: 'semua' },
    { tanggal: "2026-12-02' OR 1=1 --" }
  ]) {
    const salah = await request(app).get('/api/admin/rekap').set('Cookie', admin).query(query);
    assert.equal(salah.status, 400, JSON.stringify(query));
  }
  const aneh = await request(app).get('/api/admin/rekap').set('Cookie', admin).query({ poli: "UMUM' OR '1'='1" });
  assert.equal(aneh.status, 200);
  assert.equal(aneh.body.data.total, 0);
});
