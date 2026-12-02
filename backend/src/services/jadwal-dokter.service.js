import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';

// Jadwal praktik dan kuota dokter – hanya Admin (Keputusan 10). Petugas loket hanya membaca jadwal dan
// menandai hadir/tidak hadir hari ini (dokter.service.js). Tampilan Admin dibuat di Chat 10.
const POLA_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
const KUOTA_MAKS = 999;

function bilanganBulat(nilai) {
  if (typeof nilai === 'number') return Number.isInteger(nilai) ? nilai : NaN;
  if (typeof nilai === 'string' && /^\d{1,4}$/.test(nilai.trim())) return Number(nilai.trim());
  return NaN;
}

// Memeriksa isian jadwal; semua kesalahan dikumpulkan di details.fields (pesan utama = kesalahan pertama).
export function validasiJadwal(body = {}, lama = null) {
  const data = {};
  const fields = {};
  const isi = (kunci) => Object.prototype.hasOwnProperty.call(body ?? {}, kunci);

  if (!lama || isi('hari')) {
    const hari = bilanganBulat(body?.hari);
    if (!(hari >= 1 && hari <= 7)) fields.hari = 'Hari wajib dipilih (1 = Senin … 7 = Minggu)';
    else data.hari = hari;
  }
  for (const kunci of ['jam_mulai', 'jam_selesai']) {
    if (lama && !isi(kunci)) continue;
    const jam = typeof body?.[kunci] === 'string' ? body[kunci].trim() : '';
    if (!POLA_JAM.test(jam)) fields[kunci] = 'Jam harus berformat JJ:MM, contoh 08:00';
    else data[kunci] = jam;
  }
  const mulai = data.jam_mulai ?? lama?.jam_mulai;
  const selesai = data.jam_selesai ?? lama?.jam_selesai;
  if (!fields.jam_mulai && !fields.jam_selesai && mulai && selesai && mulai >= selesai) {
    fields.jam_selesai = 'Jam selesai harus setelah jam mulai';
  }
  if (!lama || isi('kuota')) {
    const kosong = body?.kuota === null || body?.kuota === undefined || body?.kuota === '';
    if (kosong) data.kuota = null;
    else {
      const kuota = bilanganBulat(body.kuota);
      if (!(kuota >= 1 && kuota <= KUOTA_MAKS)) fields.kuota = `Kuota harus angka 1–${KUOTA_MAKS}, atau dikosongkan (tanpa batas)`;
      else data.kuota = kuota;
    }
  }
  const kesalahan = Object.values(fields);
  if (kesalahan.length) throw new AppError(400, kesalahan[0], { fields });
  return data;
}

function idJadwal(id) {
  const angka = typeof id === 'string' && /^\d{1,9}$/.test(id) ? Number(id) : NaN;
  if (!Number.isInteger(angka) || angka < 1) throw new AppError(404, 'Jadwal tidak ditemukan');
  return angka;
}

// Satu dokter tidak boleh punya dua jadwal yang jamnya bertumpuk di hari yang sama.
async function pastikanTidakBertabrakan(db, { kodedokter, hari, jam_mulai, jam_selesai }, kecualiId = null) {
  const lain = await db.jadwalDokter.findMany({ where: { kodedokter, hari, ...(kecualiId ? { id: { not: kecualiId } } : {}) } });
  const tabrakan = lain.find((item) => item.jam_mulai < jam_selesai && jam_mulai < item.jam_selesai);
  if (tabrakan) {
    throw new AppError(409, `Jadwal bertabrakan dengan jadwal ${tabrakan.jam_mulai}–${tabrakan.jam_selesai} di hari yang sama`, { field: 'jam_mulai' });
  }
}

function hasil(jadwal) {
  const { dokter, ...data } = jadwal;
  return { ...data, kode_poli: dokter?.kode_poli ?? null };
}

const includeDokter = { dokter: { select: { kode_poli: true } } };

export async function tambahJadwal(kodedokter, body, { db = prisma } = {}) {
  const kode = typeof kodedokter === 'string' ? kodedokter.trim() : '';
  const dokter = kode && kode.length <= 50 ? await db.dokter.findUnique({ where: { kodedokter: kode } }) : null;
  if (!dokter) throw new AppError(404, 'Dokter tidak ditemukan');
  const data = validasiJadwal(body);
  await pastikanTidakBertabrakan(db, { kodedokter: dokter.kodedokter, ...data });
  try {
    return hasil(await db.jadwalDokter.create({ data: { kodedokter: dokter.kodedokter, ...data }, include: includeDokter }));
  } catch (error) {
    if (error?.code === 'P2002') throw new AppError(409, 'Jadwal dengan hari dan jam mulai yang sama sudah ada');
    throw error;
  }
}

export async function ubahJadwal(id, body, { db = prisma } = {}) {
  const lama = await db.jadwalDokter.findUnique({ where: { id: idJadwal(id) } });
  if (!lama) throw new AppError(404, 'Jadwal tidak ditemukan');
  const data = validasiJadwal(body, lama);
  await pastikanTidakBertabrakan(db, { ...lama, ...data }, lama.id);
  try {
    return hasil(await db.jadwalDokter.update({ where: { id: lama.id }, data, include: includeDokter }));
  } catch (error) {
    if (error?.code === 'P2002') throw new AppError(409, 'Jadwal dengan hari dan jam mulai yang sama sudah ada');
    if (error?.code === 'P2025') throw new AppError(404, 'Jadwal tidak ditemukan');
    throw error;
  }
}

export async function hapusJadwal(id, { db = prisma } = {}) {
  const lama = await db.jadwalDokter.findUnique({ where: { id: idJadwal(id) }, include: includeDokter });
  if (!lama) throw new AppError(404, 'Jadwal tidak ditemukan');
  try {
    await db.jadwalDokter.delete({ where: { id: lama.id } });
  } catch (error) {
    if (error?.code === 'P2025') throw new AppError(404, 'Jadwal tidak ditemukan');
    throw error;
  }
  return hasil(lama);
}
