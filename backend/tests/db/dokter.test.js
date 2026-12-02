import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, buatPetugas, prisma } from '../helpers/database.js';
import { createQueue, callNext, resetPermintaanKiosk } from '../../src/services/antrian.service.js';
import { daftarJadwalDokter, ubahKehadiranDokter } from '../../src/services/dokter.service.js';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/utils/password.js';
import { jakartaDateString, jakartaWeekday, prismaDate } from '../../src/utils/date.js';

// Jadwal Dokter halaman Petugas (Keputusan 10): petugas membaca jadwal/jam/kuota dan hanya menandai
// hadir/tidak hadir hari ini; tanda tidak hadir hanya berlaku untuk tanggal itu (keputusan 2 Des 2026).
// Jadwal & kuota hanya bisa diubah Admin.
const PASSWORD = 'rahasia123';
const siti = { login: 'siti.loket1', grupuser: 'petugas', loket: 1 };
const HARI_INI = jakartaWeekday();
const HARI_LAIN = (HARI_INI % 7) + 1;
const TANGGAL = jakartaDateString();

function geserTanggal(tanggal, hari) {
  const d = prismaDate(tanggal);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

let app;
let siaran;

async function masuk(login) {
  const res = await request(app).post('/api/auth/login').send({ login, password: PASSWORD });
  assert.equal(res.status, 200, res.body.message);
  return res.headers['set-cookie'];
}

function ubahHadir(cookie, kode, body) {
  return request(app).patch(`/api/dokter/${encodeURIComponent(kode)}/kehadiran`).set('Cookie', cookie).send(body);
}

async function poliKiosk(kode) {
  const res = await request(app).get('/api/kiosk');
  assert.equal(res.status, 200);
  return res.body.data.polies.find((p) => p.kode_poli === kode);
}

beforeEach(async () => {
  if (skipDb) return;
  resetPermintaanKiosk();
  await resetDatabase();
  await buatPoli({ kuota: 50 });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  const password = await hashPassword(PASSWORD);
  await buatPetugas({ login: siti.login, namalengkap: 'Siti', loket: 1, password });
  await prisma.user.create({ data: { login: 'admin', password, grupuser: 'admin', namalengkap: 'Admin' } });
  await prisma.dokter.createMany({
    data: [
      { kodedokter: 'DOK-1', namadokter: 'dr. Andi', spesialisasi: 'Dokter Umum', kode_poli: 'UMUM', aktif: 1 },
      { kodedokter: 'DOK-2', namadokter: 'dr. Budi', kode_poli: 'UMUM', aktif: 0 },
      { kodedokter: 'DOK-3', namadokter: 'dr. Citra', kode_poli: 'UMUM', aktif: 1 },
      { kodedokter: 'DOK-4', namadokter: 'dr. Dina, Sp.A', kode_poli: 'ANAK', aktif: 1 }
    ]
  });
  await prisma.jadwalDokter.createMany({
    data: [
      { kodedokter: 'DOK-1', hari: HARI_INI, jam_mulai: '13:00', jam_selesai: '16:00', kuota: 2 },
      { kodedokter: 'DOK-1', hari: HARI_LAIN, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 30 },
      { kodedokter: 'DOK-2', hari: HARI_INI, jam_mulai: '07:00', jam_selesai: '10:00', kuota: 5 },
      { kodedokter: 'DOK-3', hari: HARI_INI, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 3 },
      // dr. Dina hanya praktik di hari lain.
      { kodedokter: 'DOK-4', hari: HARI_LAIN, jam_mulai: '09:00', jam_selesai: '12:00', kuota: 20 }
    ]
  });
  app = createApp();
  siaran = [];
  app.set('socketManager', {
    broadcastUpdate: () => {}, emitTTS: () => {}, kabarkanPetugas: () => {},
    broadcastPoliUpdate: (event) => siaran.push(event)
  });
});
after(async () => { await prisma.$disconnect(); });

test('petugas membaca jadwal semua dokter: jadwal semua hari, jam, kuota, hadir hari ini, kuota poli sama dengan Kiosk', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });

  const res = await request(app).get('/api/dokter').set('Cookie', cookie);
  assert.equal(res.status, 200, res.body.message);
  const { data } = res.body;
  assert.equal(data.tanggal, TANGGAL);
  assert.equal(data.hari, HARI_INI);
  assert.deepEqual(data.dokter.map((d) => d.kodedokter), ['DOK-1', 'DOK-2', 'DOK-3', 'DOK-4']);

  const andi = data.dokter[0];
  assert.equal(andi.poli, 'Poli Umum');
  assert.equal(andi.spesialisasi, 'Dokter Umum');
  assert.equal(andi.aktif, true);
  assert.equal(andi.hadir, true);
  assert.equal(andi.praktik_hari_ini, true);
  assert.deepEqual(andi.jadwal.map(({ hari, jam_mulai, jam_selesai, kuota }) => ({ hari, jam_mulai, jam_selesai, kuota })),
    [{ hari: HARI_INI, jam_mulai: '13:00', jam_selesai: '16:00', kuota: 2 }, { hari: HARI_LAIN, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 30 }]
      .sort((a, b) => a.hari - b.hari));
  assert.ok(andi.jadwal.every((j) => Number.isInteger(j.id)));

  const budi = data.dokter[1];
  assert.equal(budi.aktif, false, 'dokter nonaktif diatur Admin');
  assert.equal(budi.hadir, false);
  assert.equal(data.dokter[3].praktik_hari_ini, false);

  // Kuota hari ini = kuota jadwal dokter hadir (2 + 3, dr. Budi nonaktif tidak dihitung) vs kuota poli 50.
  const umum = data.poli.find((p) => p.kode_poli === 'UMUM');
  assert.deepEqual(umum, { kode_poli: 'UMUM', poli: 'Poli Umum', buka: true, kuota_poli: 50, kuota_hari_ini: 5, jumlah_tiket: 1, sisa_kuota: 4 });
  const kiosk = await poliKiosk('UMUM');
  assert.equal(kiosk.kuota, umum.kuota_hari_ini);
  assert.equal(kiosk.sisa_kuota, umum.sisa_kuota);
  assert.equal(data.poli.find((p) => p.kode_poli === 'ANAK').kuota_hari_ini, null, 'tanpa jadwal hadir & kuota poli = tanpa batas');

  assert.equal((await request(app).get('/api/dokter')).status, 401, 'wajib login');
  const admin = await masuk('admin');
  assert.equal((await request(app).get('/api/dokter').set('Cookie', admin)).status, 200, 'admin juga boleh membaca');
});

test('tandai tidak hadir: tersimpan untuk hari ini, disiarkan, kuota Kiosk berkurang, dokter tidak bisa dipilih di Pendaftaran', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  const res = await ubahHadir(cookie, 'DOK-3', { hadir: false });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.data.hadir, false);
  assert.equal(res.body.data.tidak_hadir_tanggal, TANGGAL);

  const dokter = await prisma.dokter.findUnique({ where: { kodedokter: 'DOK-3' } });
  assert.equal(dokter.aktif, 1, 'status aktif dari Admin tidak berubah');
  assert.equal(dokter.tidak_hadir_tanggal.toISOString().slice(0, 10), TANGGAL);

  assert.deepEqual(siaran, [{ actionType: 'kehadiran', poli: { kode_poli: 'UMUM' }, dokter: { kodedokter: 'DOK-3', hadir: false } }]);
  assert.equal((await poliKiosk('UMUM')).kuota, 2, 'jadwal dokter tidak hadir tidak dihitung');
  const pilihan = await request(app).get('/api/poli/UMUM/dokter-hari-ini').set('Cookie', cookie);
  assert.deepEqual(pilihan.body.data.dokter.map((d) => [d.kodedokter, d.hadir]), [['DOK-1', true], ['DOK-2', false], ['DOK-3', false]]);

  await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  await callNext({ user: siti });
  const simpan = await request(app).put('/api/antrian/A-001/pendaftaran').set('Cookie', cookie).send({
    pasien: { mode: 'baru', nama: 'Wahyu', nik: '3303011201900001', tgllahir: '1990-01-12', jenis_kelamin: 'L', telp: '081234567890', alamat: 'Purbalingga' },
    jenisantrian: 'UMUM', dokter: 'DOK-3'
  });
  assert.equal(simpan.status, 409);
  assert.match(simpan.body.message, /dr\. Citra tidak hadir hari ini/);

  const balik = await ubahHadir(cookie, 'DOK-3', { hadir: true });
  assert.equal(balik.status, 200);
  assert.equal(balik.body.data.hadir, true);
  assert.equal(balik.body.data.tidak_hadir_tanggal, null);
  assert.equal((await poliKiosk('UMUM')).kuota, 5);
  assert.equal(siaran.length, 2);
});

test('tanda tidak hadir hanya berlaku di tanggalnya: besok otomatis hadir lagi', { skip: skipDb }, async () => {
  const kemarin = geserTanggal(TANGGAL, -1);
  await prisma.dokter.update({ where: { kodedokter: 'DOK-3' }, data: { tidak_hadir_tanggal: prismaDate(kemarin) } });
  const cookie = await masuk(siti.login);

  const res = await request(app).get('/api/dokter').set('Cookie', cookie);
  const citra = res.body.data.dokter.find((d) => d.kodedokter === 'DOK-3');
  assert.equal(citra.hadir, true, 'tanda kemarin tidak berlaku hari ini');
  assert.equal((await poliKiosk('UMUM')).kuota, 5);
  const pilihan = await request(app).get('/api/poli/UMUM/dokter-hari-ini').set('Cookie', cookie);
  assert.equal(pilihan.body.data.dokter.find((d) => d.kodedokter === 'DOK-3').hadir, true);

  // Ditandai tidak hadir hari ini, lalu dilihat dari tanggal besok: hadir lagi.
  await ubahKehadiranDokter('DOK-3', false);
  const besok = geserTanggal(TANGGAL, 1);
  const dataBesok = await daftarJadwalDokter({ tanggal: besok });
  const citraBesok = dataBesok.dokter.find((d) => d.kodedokter === 'DOK-3');
  assert.equal(citraBesok.hadir, true);
  assert.equal(citraBesok.tidak_hadir_tanggal, TANGGAL);
});

test('tidak ada perubahan saat klik ganda dengan nilai sama: satu siaran saja', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  const [a, b] = await Promise.all([ubahHadir(cookie, 'DOK-1', { hadir: false }), ubahHadir(cookie, 'DOK-1', { hadir: false })]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(b.body.data.hadir, false, 'klik kedua menjawab nilai terakhir di database');
  const lagi = await ubahHadir(cookie, 'DOK-1', { hadir: false });
  assert.equal(lagi.status, 200);
  assert.ok(siaran.length <= 2, `paling banyak satu siaran per permintaan yang benar-benar mengubah (${siaran.length})`);
  const sebelum = siaran.length;
  await ubahHadir(cookie, 'DOK-1', { hadir: false });
  assert.equal(siaran.length, sebelum, 'nilai sama tidak disiarkan ulang');
});

test('isian kehadiran tidak valid, dokter tidak ada, nonaktif, atau tidak praktik hari ini ditolak', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  for (const body of [{}, { hadir: 'false' }, { hadir: 1 }, { hadir: null }, { hadir: 'ya' }]) {
    const res = await ubahHadir(cookie, 'DOK-1', body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.details?.field, 'hadir');
  }
  assert.equal((await ubahHadir(cookie, 'TIDAK-ADA', { hadir: false })).status, 404);
  assert.equal((await ubahHadir(cookie, `DOK-${'9'.repeat(300)}`, { hadir: false })).status, 404);
  assert.equal((await ubahHadir(cookie, "DOK-1' OR '1'='1", { hadir: false })).status, 404);
  assert.equal((await ubahHadir(cookie, 'DOK-%', { hadir: false })).status, 404);

  const nonaktif = await ubahHadir(cookie, 'DOK-2', { hadir: true });
  assert.equal(nonaktif.status, 409);
  assert.match(nonaktif.body.message, /nonaktif.*Admin/);
  const bukanHariIni = await ubahHadir(cookie, 'DOK-4', { hadir: false });
  assert.equal(bukanHariIni.status, 409);
  assert.match(bukanHariIni.body.message, /tidak praktik hari ini/);

  assert.equal((await request(app).patch('/api/dokter/DOK-1/kehadiran').send({ hadir: false })).status, 401);
  assert.equal(siaran.length, 0);
  const dokter = await prisma.dokter.findMany({ where: { tidak_hadir_tanggal: { not: null } } });
  assert.equal(dokter.length, 0, 'tidak ada data yang berubah');
});

test('kuota penuh setelah dokter ditandai tidak hadir: Kiosk PENUH dan tiket baru ditolak POLI_FULL', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'BPJS' });
  assert.equal((await poliKiosk('UMUM')).penuh, false);

  await ubahHadir(cookie, 'DOK-3', { hadir: false });
  const kiosk = await poliKiosk('UMUM');
  assert.equal(kiosk.kuota, 2);
  assert.equal(kiosk.sisa_kuota, 0);
  assert.equal(kiosk.penuh, true);
  await assert.rejects(createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' }), (error) => error.details?.code === 'POLI_FULL');

  await ubahHadir(cookie, 'DOK-3', { hadir: true });
  assert.equal((await poliKiosk('UMUM')).penuh, false);
  const tiket = await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  assert.equal(tiket.tiketreg, 'A-003');
});

test('petugas ditolak 403 saat mengubah jadwal, kuota dokter, atau kuota poli lewat API', { skip: skipDb }, async () => {
  const cookie = await masuk(siti.login);
  const jadwal = await prisma.jadwalDokter.findFirst({ where: { kodedokter: 'DOK-1', hari: HARI_INI } });
  const percobaan = [
    request(app).post('/api/admin/dokter/DOK-1/jadwal').set('Cookie', cookie).send({ hari: HARI_LAIN, jam_mulai: '14:00', jam_selesai: '16:00', kuota: 10 }),
    request(app).put(`/api/admin/dokter/jadwal/${jadwal.id}`).set('Cookie', cookie).send({ kuota: 99 }),
    request(app).delete(`/api/admin/dokter/jadwal/${jadwal.id}`).set('Cookie', cookie),
    request(app).put('/api/admin/poli/UMUM').set('Cookie', cookie).send({ kuota: 1 })
  ];
  for (const res of await Promise.all(percobaan)) assert.equal(res.status, 403, `${res.req.method} ${res.req.path}`);
  for (const res of await Promise.all([
    request(app).post('/api/admin/dokter/DOK-1/jadwal').send({ hari: 1, jam_mulai: '14:00', jam_selesai: '16:00' }),
    request(app).put(`/api/admin/dokter/jadwal/${jadwal.id}`).send({ kuota: 99 })
  ])) assert.equal(res.status, 401);

  const tetap = await prisma.jadwalDokter.findUnique({ where: { id: jadwal.id } });
  assert.equal(tetap.kuota, 2);
  assert.equal(await prisma.jadwalDokter.count(), 5);
  assert.equal((await prisma.poli.findUnique({ where: { kode_poli: 'UMUM' } })).kuota, 50);
  assert.equal(siaran.length, 0);
});

test('admin menambah, mengubah kuota, dan menghapus jadwal dokter; Kiosk ikut berubah dan disiarkan', { skip: skipDb }, async () => {
  const cookie = await masuk('admin');
  const tambah = await request(app).post('/api/admin/dokter/DOK-4/jadwal').set('Cookie', cookie)
    .send({ hari: String(HARI_INI), jam_mulai: '13:00', jam_selesai: '15:00', kuota: '7' });
  assert.equal(tambah.status, 201, tambah.body.message);
  assert.equal(tambah.body.data.kuota, 7);
  assert.equal(tambah.body.data.hari, HARI_INI);
  assert.equal(tambah.body.data.kode_poli, 'ANAK');
  assert.equal((await poliKiosk('ANAK')).kuota, 7);

  const jadwalAndi = await prisma.jadwalDokter.findFirst({ where: { kodedokter: 'DOK-1', hari: HARI_INI } });
  const ubah = await request(app).put(`/api/admin/dokter/jadwal/${jadwalAndi.id}`).set('Cookie', cookie).send({ kuota: 10 });
  assert.equal(ubah.status, 200, ubah.body.message);
  assert.equal(ubah.body.data.kuota, 10);
  assert.equal(ubah.body.data.jam_mulai, '13:00', 'isian yang tidak dikirim tetap');
  assert.equal((await poliKiosk('UMUM')).kuota, 13);

  const tanpaBatas = await request(app).put(`/api/admin/dokter/jadwal/${jadwalAndi.id}`).set('Cookie', cookie).send({ kuota: '' });
  assert.equal(tanpaBatas.body.data.kuota, null);
  assert.equal((await poliKiosk('UMUM')).kuota, 50, 'jadwal tanpa kuota = hanya kuota poli');

  const hapus = await request(app).delete(`/api/admin/dokter/jadwal/${tambah.body.data.id}`).set('Cookie', cookie);
  assert.equal(hapus.status, 200);
  assert.equal(await prisma.jadwalDokter.count({ where: { kodedokter: 'DOK-4' } }), 1);
  assert.equal((await request(app).delete(`/api/admin/dokter/jadwal/${tambah.body.data.id}`).set('Cookie', cookie)).status, 404, 'hapus dua kali');
  assert.deepEqual(siaran.map((s) => [s.actionType, s.poli.kode_poli]), [['jadwal', 'ANAK'], ['jadwal', 'UMUM'], ['jadwal', 'UMUM'], ['jadwal', 'ANAK']]);
});

test('isian jadwal admin diperiksa: hari, jam, urutan jam, kuota, tabrakan, dokter & id tidak ada', { skip: skipDb }, async () => {
  const cookie = await masuk('admin');
  const kirim = (body, kode = 'DOK-1') => request(app).post(`/api/admin/dokter/${encodeURIComponent(kode)}/jadwal`).set('Cookie', cookie).send(body);

  const kosong = await kirim({});
  assert.equal(kosong.status, 400);
  assert.deepEqual(Object.keys(kosong.body.details.fields).sort(), ['hari', 'jam_mulai', 'jam_selesai']);
  for (const body of [
    { hari: 0, jam_mulai: '08:00', jam_selesai: '10:00' },
    { hari: 8, jam_mulai: '08:00', jam_selesai: '10:00' },
    { hari: 1.5, jam_mulai: '08:00', jam_selesai: '10:00' },
    { hari: 1, jam_mulai: '8:00', jam_selesai: '10:00' },
    { hari: 1, jam_mulai: '24:00', jam_selesai: '10:00' },
    { hari: 1, jam_mulai: "08:00'; DROP TABLE Dokter; --", jam_selesai: '10:00' },
    { hari: 1, jam_mulai: '10:00', jam_selesai: '10:00' },
    { hari: 1, jam_mulai: '11:00', jam_selesai: '10:00' },
    { hari: 1, jam_mulai: '08:00', jam_selesai: '10:00', kuota: 0 },
    { hari: 1, jam_mulai: '08:00', jam_selesai: '10:00', kuota: -3 },
    { hari: 1, jam_mulai: '08:00', jam_selesai: '10:00', kuota: 1000 },
    { hari: 1, jam_mulai: '08:00', jam_selesai: '10:00', kuota: 'tiga puluh' },
    { hari: 1, jam_mulai: '08:00', jam_selesai: '10:00', kuota: 2.5 }
  ]) {
    const res = await kirim(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }

  const tabrakan = await kirim({ hari: HARI_INI, jam_mulai: '15:00', jam_selesai: '17:00' });
  assert.equal(tabrakan.status, 409);
  assert.match(tabrakan.body.message, /bertabrakan dengan jadwal 13:00–16:00/);
  const bersebelahan = await kirim({ hari: HARI_INI, jam_mulai: '16:00', jam_selesai: '18:00' });
  assert.equal(bersebelahan.status, 201, 'jadwal yang tepat bersambung boleh');

  const jadwal = await prisma.jadwalDokter.findFirst({ where: { kodedokter: 'DOK-1', hari: HARI_INI, jam_mulai: '13:00' } });
  const geser = await request(app).put(`/api/admin/dokter/jadwal/${jadwal.id}`).set('Cookie', cookie).send({ jam_selesai: '17:00' });
  assert.equal(geser.status, 409, 'diubah sampai menabrak jadwal 16:00');
  const terbalik = await request(app).put(`/api/admin/dokter/jadwal/${jadwal.id}`).set('Cookie', cookie).send({ jam_mulai: '16:30' });
  assert.equal(terbalik.status, 400, 'jam mulai baru melewati jam selesai lama');

  assert.equal((await kirim({ hari: 1, jam_mulai: '08:00', jam_selesai: '10:00' }, 'TIDAK-ADA')).status, 404);
  assert.equal((await kirim({ hari: 1, jam_mulai: '08:00', jam_selesai: '10:00' }, 'x'.repeat(200))).status, 404);
  for (const id of ['abc', '-1', '0', '99999', '1.5', '1;DROP']) {
    assert.equal((await request(app).put(`/api/admin/dokter/jadwal/${encodeURIComponent(id)}`).set('Cookie', cookie).send({ kuota: 5 })).status, 404, id);
  }
  assert.equal(await prisma.jadwalDokter.count(), 6, 'hanya jadwal yang sah yang tersimpan');
});
