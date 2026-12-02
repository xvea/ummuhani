import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { jakartaDateString, jakartaWeekday } from '../utils/date.js';
import { jadwalHariIni } from './kiosk.service.js';

// Dokter yang praktik hari ini di satu poli (halaman Pendaftaran, Keputusan 20): hanya dokter yang punya
// jadwal praktik hari ini, beserta jam praktik dan tanda hadir (`dokter.aktif`, Keputusan 7).
// Dokter dengan dua jadwal di hari yang sama tampil sekali dengan dua jam praktik.
export async function dokterPoliHariIni(kodePoli, { db = prisma, hari = jakartaWeekday() } = {}) {
  const kode = String(kodePoli ?? '').trim().toUpperCase();
  if (!kode) throw new AppError(400, 'Kode poli wajib diisi');
  const poli = await db.poli.findUnique({ where: { kode_poli: kode }, select: { kode_poli: true, poli: true } });
  if (!poli) throw new AppError(404, 'Poli tidak ditemukan');

  const jadwal = await jadwalHariIni(db, kode, hari);
  const perDokter = new Map();
  for (const baris of jadwal) {
    const { kodedokter, namadokter, spesialisasi, aktif } = baris.dokter;
    if (!perDokter.has(kodedokter)) {
      perDokter.set(kodedokter, { kodedokter, namadokter, spesialisasi, hadir: aktif === 1, jadwal: [] });
    }
    perDokter.get(kodedokter).jadwal.push({ jam_mulai: baris.jam_mulai, jam_selesai: baris.jam_selesai, kuota: baris.kuota ?? null });
  }
  // Dokter yang hadir di atas, lalu menurut jam praktik paling awal.
  const dokter = [...perDokter.values()].sort((a, b) =>
    Number(b.hadir) - Number(a.hadir) || a.jadwal[0].jam_mulai.localeCompare(b.jadwal[0].jam_mulai) || a.namadokter.localeCompare(b.namadokter)
  );
  return { kode_poli: poli.kode_poli, poli: poli.poli, tanggal: jakartaDateString(), hari, dokter };
}

// Dokter tujuan yang dipilih petugas harus dari poli tiket, praktik hari ini, dan hadir.
// Kosong = "Dokter jaga poliklinik" (dipilih di poli).
export async function pastikanDokterBisaDipilih(kodePoli, kodedokter, { db = prisma, hari = jakartaWeekday() } = {}) {
  const kode = typeof kodedokter === 'string' ? kodedokter.trim() : '';
  if (!kode) return null;
  const { dokter } = await dokterPoliHariIni(kodePoli, { db, hari });
  const pilihan = dokter.find((item) => item.kodedokter === kode);
  if (!pilihan) {
    const ada = await db.dokter.findUnique({ where: { kodedokter: kode }, select: { kodedokter: true } });
    if (!ada) throw new AppError(404, 'Dokter tidak ditemukan', { field: 'dokter' });
    throw new AppError(409, 'Dokter tidak praktik di poli ini hari ini; pilih dokter lain', { field: 'dokter' });
  }
  if (!pilihan.hadir) throw new AppError(409, `${pilihan.namadokter} tidak hadir hari ini; pilih dokter lain`, { field: 'dokter' });
  return pilihan.kodedokter;
}
