import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { todayDate } from '../utils/date.js';
import { comparePoliForKiosk, normalizeHurufAntrian, nextUrutan, IKON_POLI } from '../utils/aturan-antrian.js';

// Kiosk: poli Buka dulu, lalu urutan dari Admin, lalu nama (Keputusan 12).
export async function listPoli({ onlyOpen = false } = {}) {
  const polies = await prisma.poli.findMany({
    where: onlyOpen ? { aktifonline: 1 } : undefined,
    orderBy: [{ urutan: 'asc' }, { poli: 'asc' }, { kode_poli: 'asc' }]
  });
  return polies.sort(comparePoliForKiosk);
}

export async function getPoli(kode) {
  return prisma.poli.findUnique({ where: { kode_poli: kode } });
}

// Admin: urutan sesuai nomor urutan (posisi tetap, tidak dipengaruhi status buka/tutup).
export async function listAdminPoli() {
  const today = todayDate();
  const [polies, counts] = await prisma.$transaction([
    prisma.poli.findMany({ orderBy: [{ urutan: 'asc' }, { poli: 'asc' }, { kode_poli: 'asc' }] }),
    prisma.pendaftaran.groupBy({ by: ['poli'], where: { tanggalberobat: today }, _count: { _all: true } })
  ]);
  const countMap = new Map(counts.filter((row) => row.poli).map((row) => [row.poli, row._count._all]));
  return polies.map((poli) => ({ ...poli, jumlah_antrian_hari_ini: countMap.get(poli.kode_poli) ?? 0 }));
}

function isPositiveIntOrNull(value) {
  return value === null || (Number.isInteger(value) && value > 0);
}

function validatePoli(data, { partial = false } = {}) {
  const errors = {};
  if (!partial || data.kode_poli !== undefined) {
    if (typeof data.kode_poli !== 'string' || !data.kode_poli.trim()) errors.kode_poli = 'wajib diisi';
    else if (data.kode_poli.trim().length > 20) errors.kode_poli = 'maksimal 20 karakter';
  }
  if (!partial || data.poli !== undefined) {
    if (typeof data.poli !== 'string' || !data.poli.trim()) errors.poli = 'wajib diisi';
    else if (data.poli.trim().length > 100) errors.poli = 'maksimal 100 karakter';
  }
  if (data.huruf_antrian !== undefined && data.huruf_antrian !== null && data.huruf_antrian !== '') {
    if (!normalizeHurufAntrian(data.huruf_antrian)) errors.huruf_antrian = 'wajib diisi 1-3 karakter, diawali huruf (contoh A)';
  } else if (partial && data.huruf_antrian === '') {
    errors.huruf_antrian = 'wajib diisi 1-3 karakter, diawali huruf (contoh A)';
  }
  if (data.deskripsi !== undefined && data.deskripsi !== null && (typeof data.deskripsi !== 'string' || data.deskripsi.length > 150)) {
    errors.deskripsi = 'harus berupa string maksimal 150 karakter';
  }
  if (data.lokasi !== undefined && data.lokasi !== null && (typeof data.lokasi !== 'string' || data.lokasi.length > 100)) {
    errors.lokasi = 'harus berupa string maksimal 100 karakter';
  }
  if (data.kuota !== undefined && !isPositiveIntOrNull(data.kuota)) errors.kuota = 'harus bilangan bulat lebih dari 0 atau kosong';
  if (data.urutan !== undefined && !(Number.isInteger(data.urutan) && data.urutan > 0)) errors.urutan = 'harus bilangan bulat lebih dari 0';
  if (data.aktifonline !== undefined && ![0, 1, true, false].includes(data.aktifonline)) errors.aktifonline = 'harus bernilai 0 atau 1';
  if (data.ikon !== undefined && data.ikon !== null && data.ikon !== '' && !IKON_POLI.includes(data.ikon)) {
    errors.ikon = 'pilihan ikon tidak dikenal';
  }
  if (Object.keys(errors).length) throw new AppError(400, 'Data poli tidak valid', { fields: errors });
}

async function assertHurufAvailable(huruf, exceptKode = null) {
  const used = await prisma.poli.findUnique({ where: { huruf_antrian: huruf }, select: { kode_poli: true } });
  if (used && used.kode_poli !== exceptKode) {
    throw new AppError(409, `Huruf antrian ${huruf} sudah dipakai poli lain`, { fields: { huruf_antrian: 'sudah dipakai' } });
  }
}

async function deriveUniqueHurufAntrian(kodePoli, namaPoli) {
  const existing = await prisma.poli.findMany({ select: { huruf_antrian: true } });
  const used = new Set(existing.map((row) => row.huruf_antrian.toUpperCase()));
  const rawCandidates = `${kodePoli || ''}${namaPoli || ''}`.toUpperCase().replace(/[^A-Z]/g, '');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const ch of `${rawCandidates}${alphabet}`) {
    if (!used.has(ch)) return ch;
  }
  for (let suffix = 1; suffix <= 99; suffix += 1) {
    for (const ch of alphabet) {
      const candidate = `${ch}${suffix}`;
      if (candidate.length <= 3 && !used.has(candidate)) return candidate;
    }
  }
  throw new AppError(409, 'Tidak ada huruf antrian tersedia');
}

export async function createPoli(data) {
  validatePoli(data);
  const huruf = (data.huruf_antrian !== undefined && data.huruf_antrian !== null && data.huruf_antrian !== '')
    ? normalizeHurufAntrian(data.huruf_antrian)
    : await deriveUniqueHurufAntrian(data.kode_poli, data.poli);
  await assertHurufAvailable(huruf);
  let urutan = data.urutan;
  if (urutan === undefined) {
    const last = await prisma.poli.aggregate({ _max: { urutan: true } });
    urutan = nextUrutan(last._max.urutan);
  }
  return prisma.poli.create({
    data: {
      kode_poli: data.kode_poli.trim().toUpperCase(),
      poli: data.poli.trim(),
      deskripsi: data.deskripsi?.trim() || null,
      huruf_antrian: huruf,
      lokasi: data.lokasi?.trim() || null,
      kuota: data.kuota ?? null,
      urutan,
      ikon: data.ikon || null,
      // Poli baru berstatus Tutup sampai dibuka Admin (Keputusan 6, SDD Bab 8).
      aktifonline: data.aktifonline === true || data.aktifonline === 1 ? 1 : 0
    }
  });
}

export async function updatePoli(kode, data) {
  validatePoli(data, { partial: true });
  const update = {};
  if (data.poli !== undefined) update.poli = data.poli.trim();
  if (data.deskripsi !== undefined) update.deskripsi = data.deskripsi?.trim() || null;
  if (data.lokasi !== undefined) update.lokasi = data.lokasi?.trim() || null;
  if (data.kuota !== undefined) update.kuota = data.kuota;
  if (data.urutan !== undefined) update.urutan = data.urutan;
  if (data.ikon !== undefined) update.ikon = data.ikon || null;
  if (data.huruf_antrian !== undefined) {
    update.huruf_antrian = normalizeHurufAntrian(data.huruf_antrian);
    await assertHurufAvailable(update.huruf_antrian, kode);
  }
  if (data.aktifonline !== undefined) update.aktifonline = data.aktifonline === true || data.aktifonline === 1 ? 1 : 0;
  if (!Object.keys(update).length) throw new AppError(400, 'Tidak ada field yang diperbarui');
  return prisma.poli.update({ where: { kode_poli: kode }, data: update });
}

export async function setPoliStatus(kode, value) {
  if (![0, 1, true, false].includes(value)) throw new AppError(400, 'aktifonline harus bernilai 1 (buka) atau 0 (tutup)');
  return prisma.poli.update({ where: { kode_poli: kode }, data: { aktifonline: value === true || value === 1 ? 1 : 0 } });
}

// Buka/tutup semua poli sekaligus (aksi cepat Admin). Mengembalikan jumlah poli yang berubah.
export async function setSemuaStatus(value) {
  if (![0, 1, true, false].includes(value)) throw new AppError(400, 'aktifonline harus bernilai 1 (buka) atau 0 (tutup)');
  const aktifonline = value === true || value === 1 ? 1 : 0;
  const hasil = await prisma.poli.updateMany({ where: { aktifonline: { not: aktifonline } }, data: { aktifonline } });
  return { aktifonline, jumlah: hasil.count };
}

// Urutan tampil Kiosk dari daftar kode poli (paling atas = 1). Semua poli harus disebut tepat sekali.
export async function aturUrutan(kodeList) {
  if (!Array.isArray(kodeList) || !kodeList.length || kodeList.some((k) => typeof k !== 'string' || !k.trim())) {
    throw new AppError(400, 'Urutan harus berupa daftar kode poli', { field: 'urutan' });
  }
  const kode = kodeList.map((k) => k.trim().toUpperCase());
  if (new Set(kode).size !== kode.length) throw new AppError(400, 'Kode poli dalam urutan tidak boleh ganda', { field: 'urutan' });
  return prisma.$transaction(async (tx) => {
    const semua = await tx.poli.findMany({ select: { kode_poli: true } });
    const ada = new Set(semua.map((p) => p.kode_poli));
    if (kode.length !== ada.size || kode.some((k) => !ada.has(k))) {
      throw new AppError(409, 'Daftar poli sudah berubah; muat ulang halaman lalu atur urutan lagi', { field: 'urutan' });
    }
    for (const [i, k] of kode.entries()) await tx.poli.update({ where: { kode_poli: k }, data: { urutan: i + 1 } });
    return tx.poli.findMany({ orderBy: [{ urutan: 'asc' }, { poli: 'asc' }] });
  });
}

// Poli yang pernah dipakai (histori antrian) atau masih punya dokter tidak bisa dihapus; tutup saja poli itu.
export async function deletePoli(kode) {
  const poli = await prisma.poli.findUnique({ where: { kode_poli: kode }, select: { kode_poli: true } });
  if (!poli) throw new AppError(404, 'Poli tidak ditemukan');
  const related = await prisma.pendaftaran.count({ where: { poli: kode } });
  if (related > 0) throw new AppError(409, 'Poli masih memiliki histori pendaftaran dan tidak dapat dihapus; tutup poli ini bila tidak dipakai lagi');
  const dokter = await prisma.dokter.count({ where: { kode_poli: kode } });
  if (dokter > 0) throw new AppError(409, `Poli masih memiliki ${dokter} dokter; pindahkan dokter ke poli lain terlebih dahulu`);
  await prisma.poli.delete({ where: { kode_poli: kode } });
  return { message: 'Poli berhasil dihapus' };
}
