import { prisma } from '../../src/config/prisma.js';

// Tes database hanya berjalan lewat `pnpm test:db`, yang memakai TEST_DATABASE_URL (nama database berakhiran _test).
// Lewat `pnpm test` biasa, tes ini dilewati supaya tidak menyentuh database development.
export const skipDb = process.env.DB_TEST === '1' ? false : 'butuh database tes, jalankan pnpm test:db';

export function assertTestDatabase(url = process.env.DATABASE_URL) {
  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  if (!name.endsWith('_test')) throw new Error(`Database tes harus berakhiran _test, bukan "${name}"`);
  return name;
}

// Menghapus semua data tes (urutan mengikuti relasi antar tabel).
export async function resetDatabase() {
  assertTestDatabase();
  await prisma.taskAntrian.deleteMany();
  await prisma.pendaftaran.deleteMany();
  await prisma.jadwalDokter.deleteMany();
  await prisma.dokter.deleteMany();
  await prisma.pasien.deleteMany();
  await prisma.user.deleteMany();
  await prisma.poli.deleteMany();
}

export async function buatPoli(data = {}) {
  return prisma.poli.create({
    data: { kode_poli: 'UMUM', poli: 'Poli Umum', huruf_antrian: 'A', aktifonline: 1, urutan: 1, ...data }
  });
}

export async function buatPetugas(data = {}) {
  return prisma.user.create({
    data: { login: 'petugas.tes', password: 'x', grupuser: 'petugas', namalengkap: 'Petugas Tes', loket: 1, ...data }
  });
}

export { prisma };
