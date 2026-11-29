import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { skipDb, resetDatabase, buatPoli, prisma } from '../helpers/database.js';
import { createPoli, updatePoli, listPoli, listAdminPoli } from '../../src/services/poli.service.js';

beforeEach(async () => { if (!skipDb) await resetDatabase(); });
after(async () => { await prisma.$disconnect(); });

test('poli baru berstatus Tutup dan mendapat urutan terakhir', { skip: skipDb }, async () => {
  await buatPoli({ urutan: 3 });
  const baru = await createPoli({ kode_poli: 'mata', poli: 'Poli Mata', huruf_antrian: 'e' });
  assert.equal(baru.kode_poli, 'MATA');
  assert.equal(baru.huruf_antrian, 'E');
  assert.equal(baru.aktifonline, 0);
  assert.equal(baru.urutan, 4);
});

test('huruf antrian opsional (auto-derive unik) dan tidak boleh dipakai dua poli', { skip: skipDb }, async () => {
  await buatPoli();
  const auto = await createPoli({ kode_poli: 'ANAK', poli: 'Poli Anak' });
  assert.ok(/^[A-Z][A-Z0-9]{0,2}$/.test(auto.huruf_antrian));
  assert.notEqual(auto.huruf_antrian, 'A');
  await assert.rejects(createPoli({ kode_poli: 'GIGI', poli: 'Poli Gigi', huruf_antrian: 'A' }), (error) => error.status === 409);
  await assert.rejects(updatePoli('UMUM', { huruf_antrian: '1A' }), (error) => error.status === 400);
});

test('Kiosk menampilkan poli Buka dulu, lalu urutan Admin, lalu nama', { skip: skipDb }, async () => {
  await buatPoli({ kode_poli: 'MATA', poli: 'Poli Mata', huruf_antrian: 'E', urutan: 1, aktifonline: 0 });
  await buatPoli({ kode_poli: 'ANAK', poli: 'Poli Anak', huruf_antrian: 'B', urutan: 3 });
  await buatPoli({ kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', urutan: 2 });
  const kiosk = await listPoli();
  assert.deepEqual(kiosk.map((p) => p.kode_poli), ['UMUM', 'ANAK', 'MATA']);
  const admin = await listAdminPoli();
  assert.deepEqual(admin.map((p) => p.kode_poli), ['MATA', 'UMUM', 'ANAK']);
});
