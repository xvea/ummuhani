import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { skipDb, resetDatabase, buatPoli, prisma } from '../helpers/database.js';
import { createApp } from '../../src/app.js';
import { getKioskState } from '../../src/services/kiosk.service.js';
import { createQueue, callNext, resetPermintaanKiosk } from '../../src/services/antrian.service.js';
import { jakartaWeekday, todayDate } from '../../src/utils/date.js';

// Skenario FR-02 dan Activity Diagram #1 (Mengambil Nomor Antrian) dengan database tes.
const admin = { login: 'admin.tes', grupuser: 'admin' };
const siaran = [];
const app = createApp();
app.set('socketManager', { broadcastUpdate: (event) => siaran.push(event), emitTTS: () => {} });

const hariIni = jakartaWeekday();
const hariLain = hariIni === 7 ? 1 : hariIni + 1;

async function buatDokter({ kodedokter, kode_poli, aktif = 1, jadwal = [] }) {
  await prisma.dokter.create({ data: { kodedokter, namadokter: `dr. ${kodedokter}`, spesialisasi: 'Tes', aktif, kode_poli } });
  for (const row of jadwal) await prisma.jadwalDokter.create({ data: { kodedokter, ...row } });
}

beforeEach(async () => {
  if (skipDb) return;
  siaran.length = 0;
  resetPermintaanKiosk();
  await resetDatabase();
  await prisma.user.create({ data: { login: admin.login, password: 'x', grupuser: 'admin', namalengkap: 'Admin Tes' } });
});
after(async () => { await prisma.$disconnect(); });

test('data Kiosk: jumlah menunggu BPJS/UMUM, urutan poli, dokter dan jadwal hari ini', { skip: skipDb }, async () => {
  await buatPoli({ kuota: 60 });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  await buatPoli({ kode_poli: 'MATA', poli: 'Poli Mata', huruf_antrian: 'E', urutan: 0, aktifonline: 0 });
  await buatDokter({
    kodedokter: 'DOK-1', kode_poli: 'UMUM',
    jadwal: [{ hari: hariIni, jam_mulai: '13:00', jam_selesai: '16:00', kuota: 10 }, { hari: hariLain, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 99 }]
  });
  await buatDokter({ kodedokter: 'DOK-2', kode_poli: 'UMUM', jadwal: [{ hari: hariIni, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 5 }] });
  await buatDokter({ kodedokter: 'DOK-3', kode_poli: 'MATA', aktif: 0, jadwal: [{ hari: hariIni, jam_mulai: '14:00', jam_selesai: '17:00', kuota: 20 }] });

  await createQueue({ poliCode: 'UMUM', jenisantrian: 'bpjs' });
  await createQueue({ poliCode: 'UMUM', jenisantrian: 'UMUM' });
  await createQueue({ poliCode: 'ANAK', jenisantrian: 'BPJS' });
  await callNext({ poliCode: 'UMUM', user: admin });
  // Data lama yang tersimpan "Umum" tetap dihitung sebagai UMUM.
  await prisma.pendaftaran.updateMany({ where: { tiketreg: 'A-002' }, data: { jenisantrian: 'Umum' } });

  const kiosk = await getKioskState();
  assert.match(kiosk.tanggal, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(kiosk.jam, /^\d{2}:\d{2}$/);
  // A-001 sudah dipanggil, jadi yang menunggu: A-002 (UMUM) dan B-001 (BPJS).
  assert.deepEqual(kiosk.ringkasan, { bpjs: 1, umum: 1, menunggu: 2 });
  assert.deepEqual(kiosk.polies.map((p) => p.kode_poli), ['UMUM', 'ANAK', 'MATA']);

  const umum = kiosk.polies[0];
  assert.deepEqual(umum.dokter.map((d) => [d.kodedokter, d.jam_mulai, d.hadir]), [['DOK-2', '08:00', true], ['DOK-1', '13:00', true]]);
  assert.equal(umum.kuota, 15);
  assert.equal(umum.jumlah_tiket, 2);
  assert.equal(umum.sisa_kuota, 13);
  assert.equal(umum.penuh, false);
  assert.equal(umum.menunggu, 1);
  assert.equal('kuota' in kiosk.polies[1] && kiosk.polies[1].kuota, null);

  const mata = kiosk.polies[2];
  assert.equal(mata.dokter[0].hadir, false);
  assert.equal(mata.kuota, null, 'jadwal dokter yang tidak hadir tidak dihitung kuotanya');
});

test('jenis antrian tersimpan BPJS/UMUM dan nilai lain ditolak', { skip: skipDb }, async () => {
  await buatPoli();
  const bpjs = await createQueue({ poliCode: 'UMUM', jenisantrian: 'bpjs' });
  const umum = await createQueue({ poliCode: 'UMUM' });
  assert.equal(bpjs.jenisantrian, 'BPJS');
  assert.equal(umum.jenisantrian, 'UMUM');
  await assert.rejects(createQueue({ poliCode: 'UMUM', jenisantrian: 'asuransi' }), (error) => error.status === 400);
  assert.equal(await prisma.pendaftaran.count(), 2);
});

test('poli penuh menurut kuota poli menolak tiket dengan kode POLI_FULL', { skip: skipDb }, async () => {
  await buatPoli({ kuota: 2 });
  await createQueue({ poliCode: 'UMUM' });
  await createQueue({ poliCode: 'UMUM' });
  await assert.rejects(createQueue({ poliCode: 'UMUM' }), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.details.code, 'POLI_FULL');
    return true;
  });
  assert.equal(await prisma.pendaftaran.count(), 2);
  assert.equal(await prisma.taskAntrian.count(), 2);
  const kiosk = await getKioskState();
  assert.equal(kiosk.polies[0].penuh, true);
  assert.equal(kiosk.polies[0].sisa_kuota, 0);
});

test('kuota jadwal dokter yang hadir ikut membatasi, dokter tidak hadir diabaikan', { skip: skipDb }, async () => {
  await buatPoli();
  await buatDokter({ kodedokter: 'DOK-1', kode_poli: 'UMUM', jadwal: [{ hari: hariIni, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 1 }] });
  await createQueue({ poliCode: 'UMUM' });
  await assert.rejects(createQueue({ poliCode: 'UMUM' }), (error) => error.details?.code === 'POLI_FULL');

  await prisma.dokter.update({ where: { kodedokter: 'DOK-1' }, data: { aktif: 0 } });
  const lagi = await createQueue({ poliCode: 'UMUM' });
  assert.equal(lagi.tiketreg, 'A-002');
});

test('tiket memuat sisa antrian di depan dari antrean loket bersama semua poli', { skip: skipDb }, async () => {
  await buatPoli({ lokasi: 'Lantai 1' });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 2 });
  const pertama = await createQueue({ poliCode: 'UMUM' });
  assert.equal(pertama.sisa_antrian, 0);
  await createQueue({ poliCode: 'ANAK' });
  await createQueue({ poliCode: 'UMUM' });
  await callNext({ poliCode: 'UMUM', user: admin });
  const terbaru = await createQueue({ poliCode: 'ANAK', jenisantrian: 'BPJS' });
  // Di depan: B-001 dan A-002 (A-001 sudah dipanggil).
  assert.equal(terbaru.sisa_antrian, 2);
  assert.equal(terbaru.tiketreg, 'B-002');
  assert.equal(terbaru.poliRef.poli, 'Poli Anak');
  assert.equal(pertama.poliRef.lokasi, 'Lantai 1');
});

test('GET /api/kiosk publik dan tidak memuat data pasien', { skip: skipDb }, async () => {
  await buatPoli();
  await prisma.pasien.create({ data: { norm: 'RM-001', nama: 'Pasien Rahasia' } });
  await createQueue({ poliCode: 'UMUM', norm: 'RM-001' });
  const res = await request(app).get('/api/kiosk');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.polies[0].kode_poli, 'UMUM');
  assert.equal(JSON.stringify(res.body).includes('Pasien Rahasia'), false);
  assert.equal(JSON.stringify(res.body).includes('RM-001'), false);
});

test('sentuhan ganda dengan kunci yang sama hanya membuat satu tiket', { skip: skipDb }, async () => {
  await buatPoli();
  const kirim = (kunci) => request(app).post('/api/antrian').send({ poli: 'UMUM', jenisantrian: 'BPJS', kunci });
  const [a, b] = await Promise.all([kirim('kiosk-abc-12345'), kirim('kiosk-abc-12345')]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  assert.equal(a.body.data.tiketreg, 'A-001');
  assert.equal(b.body.data.tiketreg, 'A-001');
  const c = await kirim('kiosk-abc-12345');
  assert.equal(c.status, 200);
  assert.equal(c.body.data.tiketreg, 'A-001');
  assert.equal(await prisma.pendaftaran.count({ where: { tanggalberobat: todayDate() } }), 1);
  assert.equal(siaran.length, 1, 'tiket yang sama tidak disiarkan dua kali');

  const pasienBerikutnya = await kirim('kiosk-def-67890');
  assert.equal(pasienBerikutnya.status, 201);
  assert.equal(pasienBerikutnya.body.data.tiketreg, 'A-002');
  assert.equal((await kirim('kunci salah!')).status, 400);
});

test('kunci yang gagal karena poli tutup boleh dipakai lagi setelah poli dibuka', { skip: skipDb }, async () => {
  await buatPoli({ aktifonline: 0 });
  const kirim = () => request(app).post('/api/antrian').send({ poli: 'UMUM', jenisantrian: 'UMUM', kunci: 'kiosk-ulang-123' });
  const tutup = await kirim();
  assert.equal(tutup.status, 409);
  assert.equal(tutup.body.details.code, 'POLI_CLOSED');
  await prisma.poli.update({ where: { kode_poli: 'UMUM' }, data: { aktifonline: 1 } });
  const buka = await kirim();
  assert.equal(buka.status, 201);
  assert.equal(buka.body.data.tiketreg, 'A-001');
});
