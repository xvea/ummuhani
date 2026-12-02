import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { todayDate } from '../utils/date.js';
import { QUEUE_STATUS, normalizeJenisAntrian } from '../utils/aturan-antrian.js';
import { fetchQueue, assertMilikLoket } from './antrian.service.js';
import { validasiDataPasien, buatPasienBaru, perbaruiPasien, bentukPasien } from './pasien.service.js';
import { pastikanDokterBisaDipilih } from './dokter.service.js';

// Simpan pendaftaran pasien ke tiket yang sedang dilayani loket ini (Keputusan 20, F45).
// Tiket tidak pernah dibuat di sini: tiket hanya dari Kiosk. Poliklinik Tujuan dan tanggal mengikuti tiket
// (Keputusan 20 B, D); penjamin boleh diubah petugas (C); Simpan ulang untuk koreksi boleh selama tiket
// masih dilayani loket ini (F).

const PANJANG_KETERANGAN = 255;

function pastikanBisaDidaftarkan(queue) {
  const status = queue.status_pendaftaran;
  if (status === QUEUE_STATUS.CALLED) return;
  if (status === QUEUE_STATUS.DONE) {
    throw new AppError(409, `Antrian ${queue.tiketreg} sudah selesai dilayani; tidak bisa didaftarkan lagi`, { actual: status });
  }
  if (status === QUEUE_STATUS.CANCELLED) {
    throw new AppError(409, `Antrian ${queue.tiketreg} sudah batal; tidak bisa didaftarkan`, { actual: status });
  }
  throw new AppError(400, 'Antrian belum dipanggil / tidak sedang dilayani', { actual: status, expected: QUEUE_STATUS.CALLED });
}

function bacaKeterangan(nilai) {
  const teks = typeof nilai === 'string' ? nilai.trim() : '';
  if (teks.length > PANJANG_KETERANGAN) {
    throw new AppError(400, `Keterangan paling banyak ${PANJANG_KETERANGAN} karakter`, { fields: { keterangan: 'terlalu panjang' } });
  }
  return teks || null;
}

async function simpanDalamTransaksi(queue, user, { mode, normLama, data, jenis, dokter, keterangan }) {
  return prisma.$transaction(async (tx) => {
    // Kunci baris tiket: bila tiket baru saja Selesai/Dilewati/dipindah, simpan ditolak.
    const [kini] = await tx.$queryRaw`
      SELECT status_pendaftaran, loket, petugas, norm FROM Pendaftaran WHERE noindex = ${queue.noindex} FOR UPDATE`;
    if (kini?.status_pendaftaran !== QUEUE_STATUS.CALLED) {
      throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi', { actual: kini?.status_pendaftaran ?? null });
    }
    const loketKini = kini.loket === null || kini.loket === undefined ? null : Number(kini.loket);
    assertMilikLoket({ ...queue, loket: loketKini, petugas: kini.petugas }, user);

    let pasien = null;
    let pasienBaru = false;
    if (mode === 'lama') {
      pasien = await perbaruiPasien(tx, normLama, data);
    } else {
      // Simpan ulang Pasien Baru yang sudah tersimpan untuk tiket ini (klik ganda, koreksi, atau jawaban
      // server yang hilang di jaringan): perbarui pasien yang sama, jangan membuat pasien kedua.
      if (kini.norm) {
        const terdaftar = await tx.pasien.findUnique({ where: { norm: kini.norm }, select: { nik: true } });
        if (terdaftar?.nik === data.nik) pasien = await perbaruiPasien(tx, kini.norm, data);
      }
      if (!pasien) {
        pasien = await buatPasienBaru(tx, data);
        pasienBaru = true;
      }
    }

    await tx.pendaftaran.update({
      where: { noindex: queue.noindex },
      data: { norm: pasien.norm, dokter, jenisantrian: jenis, keterangan }
    });
    return { pasien, pasienBaru };
  }, { maxWait: 10000, timeout: 15000 });
}

export async function simpanPendaftaran(tiketreg, input = {}, user, date = todayDate()) {
  const queue = await fetchQueue(String(tiketreg ?? '').trim().toUpperCase(), date);
  // Urutan sama dengan aksi loket lain (Keputusan 24): status dulu, baru pemilik loket.
  pastikanBisaDidaftarkan(queue);
  assertMilikLoket(queue, user);

  const isianPasien = input.pasien ?? {};
  const mode = isianPasien.mode;
  if (mode !== 'lama' && mode !== 'baru') throw new AppError(400, 'Pilih Pasien Lama atau Pasien Baru');
  const normLama = typeof isianPasien.norm === 'string' ? isianPasien.norm.trim() : '';
  if (mode === 'lama' && !normLama) throw new AppError(400, 'Cari dan pilih pasien lama terlebih dahulu', { fields: { norm: 'wajib' } });

  const jenis = normalizeJenisAntrian(input.jenisantrian ?? queue.jenisantrian);
  if (!jenis) throw new AppError(400, 'Jenis penjamin harus BPJS atau UMUM', { fields: { jenisantrian: 'harus BPJS atau UMUM' } });
  const data = validasiDataPasien(isianPasien, { wajibBpjs: jenis === 'BPJS' });
  const dokter = await pastikanDokterBisaDipilih(queue.poli, input.dokter);
  const keterangan = bacaKeterangan(input.keterangan);

  let hasil;
  for (let percobaan = 1; ; percobaan += 1) {
    try {
      hasil = await simpanDalamTransaksi(queue, user, { mode, normLama, data, jenis, dokter, keterangan });
      break;
    } catch (error) {
      // Dua loket yang menyimpan bersamaan bisa saling menunggu kunci; ulangi singkat.
      if (error.code === 'P2034' && percobaan < 3) {
        await new Promise((resolve) => setTimeout(resolve, 50 * percobaan));
        continue;
      }
      throw error;
    }
  }

  const tersimpan = await fetchQueue(queue.tiketreg, date);
  return { queue: { ...tersimpan, pasien: bentukPasien(hasil.pasien) }, pasienBaru: hasil.pasienBaru };
}
