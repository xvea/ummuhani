import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { skipDb, resetDatabase, buatPoli, prisma } from '../helpers/database.js';
import { seedDemoPoli, seedDemoDokter, seedDemoPetugas } from '../../scripts/demo-data.js';
import { listPoli } from '../../src/services/poli.service.js';
import { createQueue } from '../../src/services/antrian.service.js';

beforeEach(async () => { if (!skipDb) await resetDatabase(); });
after(async () => { await prisma.$disconnect(); });

async function seedSemua() {
  await seedDemoPoli(prisma);
  await seedDemoDokter(prisma);
  await seedDemoPetugas(prisma, 'PasswordDemo123');
}

test('seed demo membuat 6 poli dengan Poli Umum paling atas di Kiosk', { skip: skipDb }, async () => {
  await seedSemua();
  const kiosk = await listPoli();
  assert.deepEqual(kiosk.map((p) => `${p.huruf_antrian} ${p.poli}`), [
    'A Poli Umum', 'B Poli Anak', 'C Poli Kandungan (Obgyn)', 'D Poli Penyakit Dalam', 'E Poli Mata', 'F Poli Bedah Umum'
  ]);
  assert.deepEqual(kiosk.map((p) => p.aktifonline), [1, 1, 1, 1, 0, 0]);
  const umum = await createQueue({ poliCode: 'UMUM' });
  assert.equal(umum.tiketreg, 'A-001');
});

test('seed demo membuat dokter per poli, jadwal, dan petugas per loket', { skip: skipDb }, async () => {
  await seedSemua();
  assert.equal(await prisma.dokter.count(), 6);
  assert.equal(await prisma.dokter.count({ where: { aktif: 0 } }), 1);
  assert.equal(await prisma.jadwalDokter.count({ where: { kodedokter: 'DOK-004' } }), 5);
  const petugas = await prisma.user.findMany({ where: { grupuser: 'petugas' }, orderBy: { loket: 'asc' } });
  assert.deepEqual(petugas.map((u) => [u.login, u.loket, u.aktif]), [
    ['siti.loket1', 1, 1], ['dewi.loket2', 2, 1], ['budi.loket3', 3, 1], ['rina.loket4', 4, 0]
  ]);
  assert.notEqual(petugas[0].password, 'PasswordDemo123', 'password disimpan sebagai hash');
});

test('seed bisa dijalankan ulang dan memperbaiki huruf poli lama tanpa data ganda', { skip: skipDb }, async () => {
  // Kondisi seperti hasil migrasi di database lama: UMUM mendapat huruf C, ANAK huruf A.
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'A', urutan: 1 });
  await buatPoli({ kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'C', urutan: 3 });
  await seedSemua();
  await seedSemua();
  const umum = await prisma.poli.findUnique({ where: { kode_poli: 'UMUM' } });
  assert.equal(umum.huruf_antrian, 'A');
  assert.equal(umum.urutan, 1);
  assert.equal(await prisma.poli.count(), 6);
  assert.equal(await prisma.jadwalDokter.count(), 6 + 4 + 3 + 5 + 2 + 2);
});

test('seed berhenti dengan pesan jelas bila huruf demo dipakai poli lain', { skip: skipDb }, async () => {
  await buatPoli({ kode_poli: 'GIGI', poli: 'Poli Gigi', huruf_antrian: 'B', urutan: 1 });
  await assert.rejects(seedDemoPoli(prisma), /GIGI \(huruf B\)/);
  assert.equal(await prisma.poli.count(), 1, 'tidak ada perubahan sebagian');
});
