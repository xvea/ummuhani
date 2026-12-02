import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { jakartaDateString } from '../utils/date.js';

// Data pasien untuk halaman Pendaftaran (Keputusan 20): cari pasien lama, isian pasien baru, dan No. RM otomatis.
// Tidak ada pemeriksaan ke sistem luar (Dukcapil/BPJS, Keputusan 19): petugas memeriksa KTP dan kartu BPJS/KIS pasien.

// No. RM pasien baru: 6 digit berurutan, contoh 000001 (keputusan pengguna Chat 8).
export const PANJANG_NORM = 6;

const pilihPasien = {
  norm: true, nama: true, nik: true, no_bpjs: true, tgllahir: true, jenis_kelamin: true, telp: true, alamat: true
};

const BATAS_HASIL_CARI = 10;
// Setiap loket yang menyimpan bersamaan paling banyak membuat satu loket lain mencoba ulang sekali.
const BATAS_PERCOBAAN_NORM = 20;

function tanggalIso(tanggal) {
  return tanggal instanceof Date && !Number.isNaN(tanggal.getTime()) ? tanggal.toISOString().slice(0, 10) : null;
}

// Bentuk data pasien yang dikirim ke halaman: tanggal lahir YYYY-MM-DD.
export function bentukPasien(pasien) {
  if (!pasien) return null;
  return {
    norm: pasien.norm,
    nama: pasien.nama,
    nik: pasien.nik ?? null,
    no_bpjs: pasien.no_bpjs ?? null,
    tgllahir: tanggalIso(pasien.tgllahir),
    jenis_kelamin: pasien.jenis_kelamin ?? null,
    telp: pasien.telp ?? null,
    alamat: pasien.alamat ?? null
  };
}

function teks(nilai) {
  return typeof nilai === 'string' ? nilai.trim().replace(/\s+/g, ' ') : '';
}

function hanyaAngka(nilai) {
  return typeof nilai === 'string' || typeof nilai === 'number' ? String(nilai).replace(/[\s.-]/g, '') : '';
}

// Memeriksa dan merapikan isian identitas pasien. Semua kesalahan dikumpulkan sekaligus agar petugas
// bisa memperbaiki semuanya dalam satu kali simpan. `wajibBpjs` = pasien memakai penjamin BPJS.
export function validasiDataPasien(input = {}, { wajibBpjs = false, hariIni = jakartaDateString() } = {}) {
  const salah = {};
  const nama = teks(input.nama);
  if (!nama) salah.nama = 'Nama lengkap pasien wajib diisi';
  else if (nama.length > 200) salah.nama = 'Nama lengkap paling banyak 200 karakter';

  const nik = hanyaAngka(input.nik);
  if (!nik) salah.nik = 'NIK wajib diisi';
  else if (!/^\d{16}$/.test(nik)) salah.nik = 'NIK harus 16 digit angka sesuai KTP';

  const noBpjs = hanyaAngka(input.no_bpjs);
  if (!noBpjs) {
    if (wajibBpjs) salah.no_bpjs = 'No. Kartu BPJS wajib diisi untuk pasien BPJS';
  } else if (!/^\d{13}$/.test(noBpjs)) salah.no_bpjs = 'No. Kartu BPJS harus 13 digit angka';

  const tgllahir = teks(input.tgllahir);
  if (!tgllahir) salah.tgllahir = 'Tanggal lahir wajib diisi';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(tgllahir) || tanggalIso(new Date(`${tgllahir}T00:00:00Z`)) !== tgllahir) {
    salah.tgllahir = 'Tanggal lahir tidak valid';
  } else if (tgllahir > hariIni) salah.tgllahir = 'Tanggal lahir tidak boleh melewati hari ini';
  else if (Number(hariIni.slice(0, 4)) - Number(tgllahir.slice(0, 4)) > 130) salah.tgllahir = 'Tanggal lahir tidak valid';

  const jenisKelamin = teks(input.jenis_kelamin).toUpperCase();
  if (!jenisKelamin) salah.jenis_kelamin = 'Jenis kelamin wajib dipilih';
  else if (!['L', 'P'].includes(jenisKelamin)) salah.jenis_kelamin = 'Jenis kelamin harus L atau P';

  const telp = teks(input.telp);
  const angkaTelp = telp.replace(/[\s()+-]/g, '');
  if (!telp) salah.telp = 'Nomor telepon wajib diisi';
  else if (!/^[\d\s()+-]+$/.test(telp) || !/^\d{8,15}$/.test(angkaTelp) || telp.length > 30) {
    salah.telp = 'Nomor telepon harus 8–15 digit angka';
  }

  const alamat = teks(input.alamat);
  if (!alamat) salah.alamat = 'Alamat wajib diisi';
  else if (alamat.length > 200) salah.alamat = 'Alamat paling banyak 200 karakter';

  if (Object.keys(salah).length) {
    throw new AppError(400, Object.values(salah)[0], { fields: salah });
  }
  return {
    nama,
    nik,
    no_bpjs: noBpjs || null,
    tgllahir: new Date(`${tgllahir}T00:00:00Z`),
    jenis_kelamin: jenisKelamin,
    telp,
    alamat
  };
}

// No. RM berikutnya: angka 6 digit terbesar yang sudah ada + 1. No. RM lama dengan format lain dilewati.
export async function normBerikutnya(db = prisma) {
  const [baris] = await db.$queryRaw`
    SELECT MAX(CAST(norm AS UNSIGNED)) AS terbesar FROM Pasien WHERE norm REGEXP '^[0-9]{6}$'`;
  const berikut = Number(baris?.terbesar ?? 0) + 1;
  if (berikut >= 10 ** PANJANG_NORM) throw new AppError(500, 'Nomor Rekam Medis 6 digit sudah habis; hubungi Admin');
  return String(berikut).padStart(PANJANG_NORM, '0');
}

// Kolom unik yang bentrok dari error Prisma P2002 (bentuk `meta` berbeda antar versi/mesin Prisma).
export function kolomUnikBentrok(error) {
  if (error?.code !== 'P2002') return null;
  const isi = `${JSON.stringify(error.meta ?? {})} ${error.message ?? ''}`;
  if (/nik/i.test(isi)) return 'nik';
  if (/no_bpjs/i.test(isi)) return 'no_bpjs';
  if (/PRIMARY|norm/i.test(isi)) return 'norm';
  return 'lain';
}

// Memastikan NIK dan No. BPJS belum dipakai pasien lain. `kecualiNorm` = pasien yang sedang diperbarui.
export async function pastikanIdentitasUnik(db, { nik, no_bpjs }, kecualiNorm = null) {
  const kondisi = [{ nik }];
  if (no_bpjs) kondisi.push({ no_bpjs });
  const lain = await db.pasien.findMany({
    where: { OR: kondisi, ...(kecualiNorm ? { NOT: { norm: kecualiNorm } } : {}) },
    select: { norm: true, nama: true, nik: true, no_bpjs: true }
  });
  const pemilikNik = lain.find((p) => p.nik === nik);
  if (pemilikNik) {
    throw new AppError(409, `NIK sudah terdaftar atas pasien ${pemilikNik.nama} (No. RM ${pemilikNik.norm}). Gunakan menu Pasien Lama.`, {
      field: 'nik', norm: pemilikNik.norm
    });
  }
  const pemilikBpjs = no_bpjs ? lain.find((p) => p.no_bpjs === no_bpjs) : null;
  if (pemilikBpjs) {
    throw new AppError(409, `No. Kartu BPJS sudah terdaftar atas pasien ${pemilikBpjs.nama} (No. RM ${pemilikBpjs.norm}).`, {
      field: 'no_bpjs', norm: pemilikBpjs.norm
    });
  }
}

function errorBentrokIdentitas(kolom) {
  if (kolom === 'nik') return new AppError(409, 'NIK sudah terdaftar atas pasien lain. Gunakan menu Pasien Lama.', { field: 'nik' });
  if (kolom === 'no_bpjs') return new AppError(409, 'No. Kartu BPJS sudah terdaftar atas pasien lain.', { field: 'no_bpjs' });
  return null;
}

// Pasien baru dengan No. RM otomatis. Bila dua loket menyimpan bersamaan dan mendapat No. RM yang sama,
// salah satunya ditolak database lalu dicoba lagi dengan nomor berikutnya. `db` bisa prisma atau transaksi.
export async function buatPasienBaru(db, data) {
  await pastikanIdentitasUnik(db, data);
  let norm = null;
  for (let percobaan = 1; ; percobaan += 1) {
    // Di dalam transaksi MySQL pembacaan ulang bisa memakai potret data lama, jadi nomor
    // percobaan berikutnya minimal satu di atas nomor yang baru saja bentrok.
    const terbaca = await normBerikutnya(db);
    norm = norm && Number(terbaca) <= Number(norm) ? String(Number(norm) + 1).padStart(PANJANG_NORM, '0') : terbaca;
    try {
      return await db.pasien.create({ data: { norm, ...data }, select: pilihPasien });
    } catch (error) {
      const kolom = kolomUnikBentrok(error);
      const bentrok = errorBentrokIdentitas(kolom);
      if (bentrok) throw bentrok;
      if (kolom === 'norm' && percobaan < BATAS_PERCOBAAN_NORM) continue;
      throw error;
    }
  }
}

// Memperbarui data pasien lama (misalnya alamat atau nomor telepon berubah).
export async function perbaruiPasien(db, norm, data) {
  const ada = await db.pasien.findUnique({ where: { norm }, select: { norm: true } });
  if (!ada) throw new AppError(404, 'Pasien tidak ditemukan');
  await pastikanIdentitasUnik(db, data, norm);
  try {
    return await db.pasien.update({ where: { norm }, data, select: pilihPasien });
  } catch (error) {
    const bentrok = errorBentrokIdentitas(kolomUnikBentrok(error));
    if (bentrok) throw bentrok;
    throw error;
  }
}

export async function getPatient(norm) {
  const pasien = await prisma.pasien.findUnique({ where: { norm: String(norm ?? '').trim() }, select: pilihPasien });
  if (!pasien) throw new AppError(404, 'Pasien tidak ditemukan');
  return bentukPasien(pasien);
}

// Cari pasien lama dengan No. RM, NIK, No. BPJS, atau nama (Keputusan 20). Nomor dicocokkan persis
// (No. RM pendek ikut dilengkapi nol, contoh 12 → 000012); nama dicocokkan sebagian, minimal 3 huruf.
export async function cariPasien(kata) {
  const q = teks(kata);
  if (!q) throw new AppError(400, 'Masukkan No. RM, NIK, No. BPJS, atau nama pasien');
  if (q.length > 100) throw new AppError(400, 'Kata pencarian terlalu panjang (paling banyak 100 karakter)');
  const angka = hanyaAngka(q);
  const kondisi = [];
  if (/^\d+$/.test(angka)) {
    kondisi.push({ norm: angka }, { nik: angka }, { no_bpjs: angka });
    if (angka.length < PANJANG_NORM) kondisi.push({ norm: angka.padStart(PANJANG_NORM, '0') });
  } else {
    kondisi.push({ norm: q });
  }
  if (!/^\d+$/.test(q)) {
    if (q.length < 3) throw new AppError(400, 'Nama pasien minimal 3 huruf');
    // % dan _ dicari sebagai huruf biasa, bukan karakter pengganti, agar "%%%" tidak memunculkan semua pasien.
    kondisi.push({ nama: { contains: q.replace(/[\\%_]/g, '\\$&') } });
  }

  const hasil = await prisma.pasien.findMany({
    where: { OR: kondisi }, select: pilihPasien, orderBy: [{ nama: 'asc' }, { norm: 'asc' }], take: BATAS_HASIL_CARI + 1
  });
  const nomor = new Set([angka, angka.padStart(PANJANG_NORM, '0')]);
  const persis = (p) => nomor.has(p.norm) || p.nik === angka || p.no_bpjs === angka || p.norm === q;
  const urut = [...hasil.filter(persis), ...hasil.filter((p) => !persis(p))];
  return {
    pasien: urut.slice(0, BATAS_HASIL_CARI).map(bentukPasien),
    lebih: hasil.length > BATAS_HASIL_CARI
  };
}
