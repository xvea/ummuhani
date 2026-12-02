import { daftarJadwalDokter, ubahKehadiranDokter, tambahDokter, ubahDokter } from '../services/dokter.service.js';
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

// Admin: tambah dan ubah dokter (termasuk aktif/nonaktif). Poli lama dan baru sama-sama diberi tahu.
export async function tambahDokterAdmin(req, res) {
  const dokter = await tambahDokter(req.body);
  kabarkan(req, 'dokter', dokter.kode_poli, { kodedokter: dokter.kodedokter, hadir: dokter.hadir });
  return ok(res, dokter, 201);
}

export async function ubahDokterAdmin(req, res) {
  const { dokter, poliLama } = await ubahDokter(req.params.kodedokter, req.body);
  kabarkan(req, 'dokter', dokter.kode_poli, { kodedokter: dokter.kodedokter, hadir: dokter.hadir });
  if (poliLama && poliLama !== dokter.kode_poli) kabarkan(req, 'dokter', poliLama, { kodedokter: dokter.kodedokter, hadir: false });
  return ok(res, dokter);
}
