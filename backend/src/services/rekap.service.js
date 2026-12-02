import { prisma } from '../config/prisma.js';
import { jakartaDateString, prismaDate } from '../utils/date.js';
import { AppError } from '../utils/http.js';

function durationLabel(seconds) {
  if (seconds === null || seconds === undefined) return null;
  const total = Math.max(0, Number(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins ? `${mins} menit ${secs} detik` : `${secs} detik`;
}

const STATUS_REKAP = ['waiting', 'called', 'done', 'skipped', 'cancelled'];
const MAKS_HARI = 92;

function bacaTanggal(nilai, field) {
  try {
    return prismaDate(String(nilai).trim());
  } catch (error) {
    throw new AppError(400, error.message, { field });
  }
}

// Rekap Antrian (FR-08, AD #11): rentang tanggal (tanggal_mulai–tanggal_selesai, maks 92 hari; `tanggal` tunggal tetap
// didukung), filter poli dan status. Data dari view rekap (SDD 2.3) ditambah nama pasien, dokter, petugas loket, dan
// jumlah dilewati. Waktu tunggu task1 → task2, durasi layanan loket task2 → task3 (Keputusan 5).
export async function getReport({ tanggal, tanggal_mulai, tanggal_selesai, poli, status } = {}) {
  const hariIni = jakartaDateString();
  const mulaiTeks = tanggal_mulai || tanggal || hariIni;
  const selesaiTeks = tanggal_selesai || tanggal || mulaiTeks;
  const mulai = bacaTanggal(mulaiTeks, 'tanggal_mulai');
  const selesai = bacaTanggal(selesaiTeks, 'tanggal_selesai');
  if (selesai < mulai) throw new AppError(400, 'Tanggal selesai tidak boleh sebelum tanggal mulai', { field: 'tanggal_selesai' });
  if ((selesai - mulai) / 86400000 + 1 > MAKS_HARI) throw new AppError(400, `Rentang tanggal maksimal ${MAKS_HARI} hari`, { field: 'tanggal_selesai' });
  if (poli !== undefined && poli !== null && typeof poli !== 'string') throw new AppError(400, 'Parameter poli tidak valid', { field: 'poli' });
  if (status !== undefined && status !== null && status !== '' && !STATUS_REKAP.includes(status)) {
    throw new AppError(400, 'Status tidak valid', { field: 'status', allowed: STATUS_REKAP });
  }

  const conditions = ['v.tanggalberobat BETWEEN ? AND ?'];
  const params = [mulai.toISOString().slice(0, 10), selesai.toISOString().slice(0, 10)];
  if (poli && poli.trim()) { conditions.push('v.poli = ?'); params.push(poli.trim().toUpperCase().slice(0, 20)); }
  if (status) { conditions.push('v.status_pendaftaran = ?'); params.push(status); }
  const rows = await prisma.$queryRawUnsafe(
    `SELECT v.*, ps.nama AS nama_pasien, d.namadokter AS nama_dokter, u.namalengkap AS nama_petugas, p.jumlah_lewati
       FROM vw_rekap_antrian_harian v
       LEFT JOIN Pendaftaran p ON p.noindex = v.noindex
       LEFT JOIN Pasien ps ON ps.norm = v.norm
       LEFT JOIN Dokter d ON d.kodedokter = v.dokter
       LEFT JOIN \`User\` u ON u.login = v.petugas
      WHERE ${conditions.join(' AND ')}
      ORDER BY v.tanggalberobat ASC, v.noindex ASC`,
    ...params
  );
  // TIMESTAMPDIFF menghasilkan BIGINT; diubah ke Number agar bisa dikirim sebagai JSON.
  const data = rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])
  )).map((row) => ({
    ...row,
    jumlah_lewati: Number(row.jumlah_lewati ?? 0),
    durasi_tunggu_label: durationLabel(row.durasi_tunggu_detik),
    durasi_pelayanan_label: durationLabel(row.durasi_pelayanan_detik)
  }));
  const validDurasiTunggu = data.map((row) => row.durasi_tunggu_detik).filter((v) => v !== null && v !== undefined).map(Number);
  const validDurasiLayan = data
    .filter((row) => row.status_pendaftaran === 'done')
    .map((row) => row.durasi_pelayanan_detik).filter((v) => v !== null && v !== undefined).map(Number);
  const average = (values) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  return {
    filters: {
      tanggal: mulaiTeks === selesaiTeks ? mulaiTeks : null,
      tanggal_mulai: params[0],
      tanggal_selesai: params[1],
      poli: poli || null,
      status: status || null
    },
    total: data.length,
    summary: {
      menunggu: data.filter((row) => row.status_pendaftaran === 'waiting').length,
      dipanggil: data.filter((row) => row.status_pendaftaran === 'called').length,
      dilewati: data.filter((row) => row.status_pendaftaran === 'skipped').length,
      batal: data.filter((row) => row.status_pendaftaran === 'cancelled').length,
      selesai: data.filter((row) => row.status_pendaftaran === 'done').length,
      pernah_dilewati: data.filter((row) => row.jumlah_lewati > 0).length,
      rata_rata_tunggu_detik: average(validDurasiTunggu),
      rata_rata_pelayanan_detik: average(validDurasiLayan)
    },
    rows: data
  };
}
