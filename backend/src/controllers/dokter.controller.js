import { daftarJadwalDokter, ubahKehadiranDokter } from '../services/dokter.service.js';
import { tambahJadwal, ubahJadwal, hapusJadwal } from '../services/jadwal-dokter.service.js';
import { ok } from '../utils/http.js';

// Perubahan dokter/jadwal disiarkan sebagai `poli:update` + `poli:status` (data umum, tanpa data pasien),
// sehingga Kiosk ("Sisa N"/PENUH), Pendaftaran (pilihan dokter), dan Jadwal Dokter langsung memuat ulang.
function kabarkan(req, actionType, kode_poli, dokter = null) {
  req.app.get('socketManager')?.broadcastPoliUpdate({ actionType, poli: { kode_poli }, ...(dokter ? { dokter } : {}) });
}

export async function list(_req, res) {
  return ok(res, await daftarJadwalDokter());
}

export async function ubahKehadiran(req, res) {
  const { dokter, berubah } = await ubahKehadiranDokter(req.params.kodedokter, req.body?.hadir);
  if (berubah) kabarkan(req, 'kehadiran', dokter.kode_poli, { kodedokter: dokter.kodedokter, hadir: dokter.hadir });
  return ok(res, dokter);
}

export async function tambah(req, res) {
  const jadwal = await tambahJadwal(req.params.kodedokter, req.body);
  kabarkan(req, 'jadwal', jadwal.kode_poli);
  return ok(res, jadwal, 201);
}

export async function ubah(req, res) {
  const jadwal = await ubahJadwal(req.params.id, req.body);
  kabarkan(req, 'jadwal', jadwal.kode_poli);
  return ok(res, jadwal);
}

export async function hapus(req, res) {
  const jadwal = await hapusJadwal(req.params.id);
  kabarkan(req, 'jadwal', jadwal.kode_poli);
  return ok(res, jadwal);
}
