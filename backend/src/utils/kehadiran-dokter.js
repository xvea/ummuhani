import { jakartaDateString, prismaDate } from './date.js';

// Kehadiran dokter harian (keputusan pengguna 2 Des 2026):
// - `aktif` = dokter aktif/nonaktif, diatur Admin dan berlaku terus;
// - `tidak_hadir_tanggal` = tanggal petugas loket menandai dokter tidak hadir; hanya berlaku di tanggal itu,
//   sehingga besoknya dokter otomatis hadir lagi tanpa perlu dinyalakan ulang.
export function tanggalTidakHadir(dokter) {
  const nilai = dokter?.tidak_hadir_tanggal;
  if (!nilai) return null;
  return nilai instanceof Date ? nilai.toISOString().slice(0, 10) : String(nilai).slice(0, 10);
}

export function dokterHadir(dokter, tanggal = jakartaDateString()) {
  return dokter?.aktif === 1 && tanggalTidakHadir(dokter) !== tanggal;
}

// Hari jadwal dokter dari tanggal YYYY-MM-DD: 1 = Senin ... 7 = Minggu.
export function hariDariTanggal(tanggal = jakartaDateString()) {
  const hari = prismaDate(tanggal).getUTCDay();
  return hari === 0 ? 7 : hari;
}
