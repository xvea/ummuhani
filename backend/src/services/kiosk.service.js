import { prisma } from '../config/prisma.js';
import { todayDate, jakartaDateString, jakartaTimeString, jakartaWeekday } from '../utils/date.js';
import { QUEUE_STATUS, comparePoliForKiosk, kuotaHariIni } from '../utils/aturan-antrian.js';
import { dokterHadir } from '../utils/kehadiran-dokter.js';

// Jadwal praktik hari ini beserta dokternya. `db` bisa prisma atau transaksi (tx).
export function jadwalHariIni(db, kodePoli = null, hari = jakartaWeekday()) {
  return db.jadwalDokter.findMany({
    where: { hari, dokter: kodePoli ? { kode_poli: kodePoli } : { kode_poli: { not: null } } },
    include: { dokter: { select: { kodedokter: true, namadokter: true, spesialisasi: true, aktif: true, kode_poli: true, tidak_hadir_tanggal: true } } },
    orderBy: [{ jam_mulai: 'asc' }, { kodedokter: 'asc' }]
  });
}

// Kuota poli hari ini: hanya jadwal dokter yang hadir yang dihitung.
export function kuotaPoli(poli, jadwalPoli) {
  return kuotaHariIni(poli.kuota, jadwalPoli.filter((jadwal) => dokterHadir(jadwal.dokter)));
}

// Data untuk layar Kiosk 1 dan 2 (publik, tanpa data pasien):
// jumlah antrian menunggu BPJS/UMUM, dan daftar poli lengkap dengan dokter, jadwal, dan kuota hari ini.
export async function getKioskState() {
  const date = todayDate();
  const [polies, jadwal, perPoli, perJenis] = await Promise.all([
    prisma.poli.findMany({
      select: { kode_poli: true, poli: true, deskripsi: true, lokasi: true, huruf_antrian: true, aktifonline: true, urutan: true, kuota: true, ikon: true }
    }),
    jadwalHariIni(prisma),
    prisma.pendaftaran.groupBy({ by: ['poli', 'status_pendaftaran'], where: { tanggalberobat: date }, _count: { _all: true } }),
    prisma.pendaftaran.groupBy({
      by: ['jenisantrian'], where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.WAITING }, _count: { _all: true }
    })
  ]);

  const hitung = new Map();
  for (const row of perPoli) {
    if (!row.poli) continue;
    const nilai = hitung.get(row.poli) ?? { tiket: 0, menunggu: 0 };
    nilai.tiket += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.WAITING) nilai.menunggu += row._count._all;
    hitung.set(row.poli, nilai);
  }

  const ringkasan = { bpjs: 0, umum: 0, menunggu: 0 };
  for (const row of perJenis) {
    const jumlah = row._count._all;
    ringkasan.menunggu += jumlah;
    if (String(row.jenisantrian ?? '').toUpperCase() === 'BPJS') ringkasan.bpjs += jumlah;
    else ringkasan.umum += jumlah;
  }

  const daftar = [...polies].sort(comparePoliForKiosk).map(({ kuota: kuotaAdmin, ...poli }) => {
    const jadwalPoli = jadwal.filter((row) => row.dokter.kode_poli === poli.kode_poli);
    const kuota = kuotaPoli({ kuota: kuotaAdmin }, jadwalPoli);
    const { tiket, menunggu } = hitung.get(poli.kode_poli) ?? { tiket: 0, menunggu: 0 };
    const sisaKuota = kuota === null ? null : Math.max(kuota - tiket, 0);
    return {
      ...poli,
      dokter: jadwalPoli.map((row) => ({
        kodedokter: row.dokter.kodedokter,
        namadokter: row.dokter.namadokter,
        spesialisasi: row.dokter.spesialisasi,
        hadir: dokterHadir(row.dokter),
        jam_mulai: row.jam_mulai,
        jam_selesai: row.jam_selesai
      })),
      kuota,
      jumlah_tiket: tiket,
      sisa_kuota: sisaKuota,
      penuh: sisaKuota === 0,
      menunggu
    };
  });

  return { tanggal: jakartaDateString(), jam: jakartaTimeString(), ringkasan, polies: daftar };
}
