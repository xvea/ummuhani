import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, resetPermintaanKiosk } from '../../src/services/antrian.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';

// Admin Chat 10 (FR-06, Keputusan 10, 11, 12): Admin membaca daftar antrian (B9), mengatur poli (ikon,
// buka/tutup semua, urutan Kiosk, hapus aman), serta menambah/mengubah dokter. Petugas ditolak 403.
const PASSWORD = 'rahasia123';
let app;
let siaran;

async function masuk(login) {
  const res = await request(app).post('/api/auth/login').send({ login, password: PASSWORD });
  assert.equal(res.status, 200, res.body.message);
  return res.headers['set-cookie'];
}

beforeEach(async () => {
  if (skipDb) return;
  resetPermintaanKiosk();
  await resetDatabase();
  await buatPoli({ kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', urutan: 1, aktifonline: 1 });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2, aktifonline: 0 });
  await buatPoli({ kode_poli: 'MATA', poli: 'Poli Mata', huruf_antrian: 'E', urutan: 3, aktifonline: 0 });
  const password = await hashPassword(PASSWORD);
  await buatPetugas({ login: 'siti.loket1', namalengkap: 'Siti', loket: 1, password });
  await prisma.user.create({ data: { login: 'admin', password, grupuser: 'admin', namalengkap: 'Admin' } });
  await prisma.dokter.createMany({
    data: [
      { kodedokter: 'DOK-001', namadokter: 'dr. Andi', kode_poli: 'UMUM', aktif: 1 },
      { kodedokter: 'DOK-009', namadokter: 'dr. Budi', kode_poli: 'ANAK', aktif: 1 }
    ]
  });
  app = createApp();
  siaran = [];
  app.set('socketManager', {
    broadcastUpdate: (event) => siaran.push(event), emitTTS: () => {}, kabarkanPetugas: () => {},
    broadcastPoliUpdate: (event) => siaran.push(event)
  });
});
after(async () => { await prisma.$disconnect(); });

test('Admin membaca daftar antrian (B9), tetapi tidak bisa memanggil; tanpa login 401', { skip: skipDb }, async () => {
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  const admin = await masuk('admin');
  const daftar = await request(app).get('/api/antrian').set('Cookie', admin);
  assert.equal(daftar.status, 200, daftar.body.message);
  assert.deepEqual(daftar.body.data.map((r) => r.tiketreg), ['A-001']);
  assert.equal((await request(app).post('/api/antrian/panggil').set('Cookie', admin).send({})).status, 403);
  assert.equal((await request(app).get('/api/antrian')).status, 401);
  const petugas = await masuk('siti.loket1');
  assert.equal((await request(app).get('/api/antrian').set('Cookie', petugas)).status, 200);
});

test('ikon poli: dipilih Admin, divalidasi, dikosongkan = otomatis, ikut tampil di Kiosk', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  const baru = await request(app).post('/api/admin/poli').set('Cookie', admin)
    .send({ kode_poli: 'gigi', poli: 'Poli Gigi', ikon: 'gigi', kuota: 20 });
  assert.equal(baru.status, 201, baru.body.message);
  assert.equal(baru.body.data.ikon, 'gigi');
  assert.equal(baru.body.data.aktifonline, 0);
  assert.equal(baru.body.data.urutan, 4);
  const salah = await request(app).put('/api/admin/poli/GIGI').set('Cookie', admin).send({ ikon: '<script>' });
  assert.equal(salah.status, 400);
  assert.equal(salah.body.details.fields.ikon, 'pilihan ikon tidak dikenal');
  await request(app).patch('/api/admin/poli/GIGI/status').set('Cookie', admin).send({ aktifonline: 1 });
  const kiosk = await request(app).get('/api/kiosk');
  assert.equal(kiosk.body.data.polies.find((p) => p.kode_poli === 'GIGI').ikon, 'gigi');
  const kosong = await request(app).put('/api/admin/poli/GIGI').set('Cookie', admin).send({ ikon: '' });
  assert.equal(kosong.body.data.ikon, null);
});

test('buka semua dan tutup semua: hanya poli yang berubah dihitung, disiarkan sekali', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  const buka = await request(app).patch('/api/admin/poli/status-semua').set('Cookie', admin).send({ aktifonline: 1 });
  assert.equal(buka.status, 200, buka.body.message);
  assert.deepEqual(buka.body.data, { aktifonline: 1, jumlah: 2 });
  assert.equal(await prisma.poli.count({ where: { aktifonline: 1 } }), 3);
  assert.equal(siaran.length, 1);
  const lagi = await request(app).patch('/api/admin/poli/status-semua').set('Cookie', admin).send({ aktifonline: 1 });
  assert.equal(lagi.body.data.jumlah, 0);
  assert.equal(siaran.length, 1, 'tidak ada perubahan = tidak disiarkan');
  const tutup = await request(app).patch('/api/admin/poli/status-semua').set('Cookie', admin).send({ aktifonline: 0 });
  assert.equal(tutup.body.data.jumlah, 3);
  assert.equal((await request(app).patch('/api/admin/poli/status-semua').set('Cookie', admin).send({ aktifonline: 'ya' })).status, 400);
});

test('urutan Kiosk: daftar kode lengkap disimpan 1..n; daftar tidak lengkap, ganda, atau poli tak dikenal ditolak', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  const res = await request(app).put('/api/admin/poli/urutan').set('Cookie', admin).send({ urutan: ['mata', 'UMUM', 'ANAK'] });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.data.map((p) => [p.kode_poli, p.urutan]), [['MATA', 1], ['UMUM', 2], ['ANAK', 3]]);
  for (const urutan of [['UMUM', 'ANAK'], ['UMUM', 'UMUM', 'ANAK'], ['UMUM', 'ANAK', 'GIGI'], [], 'UMUM', [1, 2, 3]]) {
    const salah = await request(app).put('/api/admin/poli/urutan').set('Cookie', admin).send({ urutan });
    assert.ok([400, 409].includes(salah.status), `${JSON.stringify(urutan)} → ${salah.status}`);
  }
  // Kiosk: poli Buka dulu, lalu urutan Admin.
  await request(app).patch('/api/admin/poli/status-semua').set('Cookie', admin).send({ aktifonline: 1 });
  const kiosk = await request(app).get('/api/kiosk');
  assert.deepEqual(kiosk.body.data.polies.map((p) => p.kode_poli), ['MATA', 'UMUM', 'ANAK']);
});

test('hapus poli: ditolak bila punya histori antrian atau dokter; poli kosong bisa dihapus; tidak ada → 404', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  const histori = await request(app).delete('/api/admin/poli/UMUM').set('Cookie', admin);
  assert.equal(histori.status, 409);
  assert.match(histori.body.message, /histori/);
  const dokter = await request(app).delete('/api/admin/poli/ANAK').set('Cookie', admin);
  assert.equal(dokter.status, 409);
  assert.match(dokter.body.message, /1 dokter/);
  assert.equal((await request(app).delete('/api/admin/poli/MATA').set('Cookie', admin)).status, 200);
  assert.equal(await prisma.poli.count({ where: { kode_poli: 'MATA' } }), 0);
  assert.equal((await request(app).delete('/api/admin/poli/MATA').set('Cookie', admin)).status, 404);
});

test('Admin menambah dokter: kode otomatis, validasi, poli harus ada; muncul di jadwal dokter', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  const res = await request(app).post('/api/admin/dokter').set('Cookie', admin)
    .send({ namadokter: '  dr. Citra, Sp.M ', spesialisasi: 'Spesialis Mata', kode_poli: 'mata' });
  assert.equal(res.status, 201, res.body.message);
  assert.equal(res.body.data.kodedokter, 'DOK-010');
  assert.equal(res.body.data.namadokter, 'dr. Citra, Sp.M');
  assert.equal(res.body.data.kode_poli, 'MATA');
  assert.equal(res.body.data.aktif, true);
  assert.deepEqual(res.body.data.jadwal, []);
  assert.equal(siaran.at(-1).actionType, 'dokter');

  const kosong = await request(app).post('/api/admin/dokter').set('Cookie', admin).send({ namadokter: ' ', kode_poli: '' });
  assert.equal(kosong.status, 400);
  assert.deepEqual(Object.keys(kosong.body.details.fields).sort(), ['kode_poli', 'namadokter']);
  const panjang = await request(app).post('/api/admin/dokter').set('Cookie', admin).send({ namadokter: 'x'.repeat(41), kode_poli: 'UMUM' });
  assert.equal(panjang.body.details.fields.namadokter, 'Nama dokter maksimal 40 karakter');
  const poli = await request(app).post('/api/admin/dokter').set('Cookie', admin).send({ namadokter: 'dr. X', kode_poli: 'TIDAKADA' });
  assert.equal(poli.status, 400);
  assert.equal(poli.body.details.field, 'kode_poli');

  const daftar = await request(app).get('/api/admin/dokter').set('Cookie', admin);
  assert.equal(daftar.status, 200);
  assert.ok(daftar.body.data.dokter.some((d) => d.kodedokter === 'DOK-010'));
});

test('Admin mengubah dokter: nama, pindah poli (dua poli disiarkan), nonaktif; dokter tidak ada 404', { skip: skipDb }, async () => {
  const admin = await masuk('admin');
  const res = await request(app).put('/api/admin/dokter/DOK-001').set('Cookie', admin)
    .send({ namadokter: 'dr. Andi Wijaya', kode_poli: 'ANAK', aktif: false });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.namadokter, 'dr. Andi Wijaya');
  assert.equal(res.body.data.kode_poli, 'ANAK');
  assert.equal(res.body.data.aktif, false);
  assert.deepEqual(siaran.slice(-2).map((s) => s.poli.kode_poli), ['ANAK', 'UMUM']);
  assert.equal((await request(app).put('/api/admin/dokter/DOK-404').set('Cookie', admin).send({ aktif: true })).status, 404);
  assert.equal((await request(app).put('/api/admin/dokter/DOK-001').set('Cookie', admin).send({ aktif: 'ya' })).status, 400);
  assert.equal((await request(app).put('/api/admin/dokter/DOK-001').set('Cookie', admin).send({})).status, 400);
  // Dokter nonaktif tidak bisa ditandai hadir oleh petugas.
  const petugas = await masuk('siti.loket1');
  const hadir = await request(app).patch('/api/dokter/DOK-001/kehadiran').set('Cookie', petugas).send({ hadir: false });
  assert.equal(hadir.status, 409);
});

test('petugas ditolak 403 untuk semua endpoint Admin poli dan dokter', { skip: skipDb }, async () => {
  const petugas = await masuk('siti.loket1');
  const cek = [
    request(app).get('/api/admin/poli'),
    request(app).post('/api/admin/poli').send({ kode_poli: 'X', poli: 'X' }),
    request(app).patch('/api/admin/poli/status-semua').send({ aktifonline: 1 }),
    request(app).put('/api/admin/poli/urutan').send({ urutan: ['UMUM', 'ANAK', 'MATA'] }),
    request(app).delete('/api/admin/poli/MATA'),
    request(app).get('/api/admin/dokter'),
    request(app).post('/api/admin/dokter').send({ namadokter: 'dr. X', kode_poli: 'UMUM' }),
    request(app).put('/api/admin/dokter/DOK-001').send({ aktif: false })
  ];
  for (const req of cek) assert.equal((await req.set('Cookie', petugas)).status, 403);
  assert.equal(await prisma.poli.count({ where: { aktifonline: 1 } }), 1);
  assert.equal((await prisma.dokter.findUnique({ where: { kodedokter: 'DOK-001' } })).aktif, 1);
});
