import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { jakartaDateString, jakartaWeekday, prismaDate } from '../utils/date.js';
import { comparePoliForKiosk, kuotaHariIni } from '../utils/aturan-antrian.js';
import { dokterHadir, hariDariTanggal, tanggalTidakHadir } from '../utils/kehadiran-dokter.js';
import { jadwalHariIni } from './kiosk.service.js';

// Dokter yang praktik hari ini di satu poli (halaman Pendaftaran, Keputusan 20): hanya dokter yang punya
// jadwal praktik hari ini, beserta jam praktik dan tanda hadir hari ini (`dokterHadir`: aktif dan tidak ditandai
// tidak hadir untuk tanggal hari ini).
// Dokter dengan dua jadwal di hari yang sama tampil sekali dengan dua jam praktik.
export async function dokterPoliHariIni(kodePoli, { db = prisma, hari = jakartaWeekday() } = {}) {
  const kode = String(kodePoli ?? '').trim().toUpperCase();
  if (!kode) throw new AppError(400, 'Kode poli wajib diisi');
  const poli = await db.poli.findUnique({ where: { kode_poli: kode }, select: { kode_poli: true, poli: true } });
  if (!poli) throw new AppError(404, 'Poli tidak ditemukan');

  const jadwal = await jadwalHariIni(db, kode, hari);
  const perDokter = new Map();
  for (const baris of jadwal) {
    const { kodedokter, namadokter, spesialisasi } = baris.dokter;
    if (!perDokter.has(kodedokter)) {
      perDokter.set(kodedokter, { kodedokter, namadokter, spesialisasi, hadir: dokterHadir(baris.dokter), jadwal: [] });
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

const includeDokter = { jadwal: true, poliRef: { select: { poli: true } } };

function urutJadwal(a, b) {
  return a.hari - b.hari || a.jam_mulai.localeCompare(b.jam_mulai);
}

function ringkasDokter(dokter, { tanggal, hari }) {
  const jadwal = [...dokter.jadwal].sort(urutJadwal).map(({ id, hari: h, jam_mulai, jam_selesai, kuota }) => ({
    id, hari: h, jam_mulai, jam_selesai, kuota: kuota ?? null
  }));
  return {
    kodedokter: dokter.kodedokter,
    namadokter: dokter.namadokter,
    spesialisasi: dokter.spesialisasi ?? null,
    kode_poli: dokter.kode_poli ?? null,
    poli: dokter.poliRef?.poli ?? null,
    aktif: dokter.aktif === 1,
    hadir: dokterHadir(dokter, tanggal),
    tidak_hadir_tanggal: tanggalTidakHadir(dokter),
    praktik_hari_ini: jadwal.some((item) => item.hari === hari),
    jadwal
  };
}

// Jadwal Dokter (halaman Petugas, Keputusan 10): seluruh dokter dengan jadwal praktik semua hari, jam, kuota,
// tanda hadir hari ini, dan ringkasan kuota poli hari ini (angka yang sama dengan Kiosk). Hanya-baca bagi petugas.
export async function daftarJadwalDokter({ db = prisma, tanggal = jakartaDateString() } = {}) {
  const hari = hariDariTanggal(tanggal);
  const [dokter, polies, tiket] = await Promise.all([
    db.dokter.findMany({ include: includeDokter, orderBy: [{ namadokter: 'asc' }, { kodedokter: 'asc' }] }),
    db.poli.findMany({ select: { kode_poli: true, poli: true, aktifonline: true, kuota: true, urutan: true } }),
    db.pendaftaran.groupBy({ by: ['poli'], where: { tanggalberobat: prismaDate(tanggal) }, _count: { _all: true } })
  ]);
  const jumlahTiket = new Map(tiket.map((row) => [row.poli, row._count._all]));
  const daftarDokter = dokter.map((item) => ringkasDokter(item, { tanggal, hari }));

  const daftarPoli = [...polies].sort(comparePoliForKiosk).map((poli) => {
    const jadwalHadir = dokter
      .filter((item) => item.kode_poli === poli.kode_poli && dokterHadir(item, tanggal))
      .flatMap((item) => item.jadwal.filter((jadwal) => jadwal.hari === hari));
    const kuota = kuotaHariIni(poli.kuota, jadwalHadir);
    const jumlah = jumlahTiket.get(poli.kode_poli) ?? 0;
    return {
      kode_poli: poli.kode_poli,
      poli: poli.poli,
      buka: poli.aktifonline === 1,
      kuota_poli: poli.kuota ?? null,
      kuota_hari_ini: kuota,
      jumlah_tiket: jumlah,
      sisa_kuota: kuota === null ? null : Math.max(kuota - jumlah, 0)
    };
  });
  return { tanggal, hari, poli: daftarPoli, dokter: daftarDokter };
}

// Petugas loket (dan Admin) menandai dokter hadir/tidak hadir untuk hari ini saja (Keputusan 10).
// Hanya dokter aktif yang punya jadwal praktik hari ini; jadwal, jam, dan kuota tidak bisa diubah di sini.
export async function ubahKehadiranDokter(kodedokter, hadir, { db = prisma, tanggal = jakartaDateString() } = {}) {
  if (typeof hadir !== 'boolean') {
    throw new AppError(400, 'Kehadiran harus dipilih: hadir atau tidak hadir', { field: 'hadir' });
  }
  const kode = typeof kodedokter === 'string' ? kodedokter.trim() : '';
  const dokter = kode && kode.length <= 50
    ? await db.dokter.findUnique({ where: { kodedokter: kode }, include: includeDokter })
    : null;
  if (!dokter) throw new AppError(404, 'Dokter tidak ditemukan');
  if (dokter.aktif !== 1) throw new AppError(409, `${dokter.namadokter} sedang nonaktif; status dokter diatur Admin`);
  const hari = hariDariTanggal(tanggal);
  if (!dokter.jadwal.some((jadwal) => jadwal.hari === hari)) {
    throw new AppError(409, `${dokter.namadokter} tidak praktik hari ini; kehadiran hanya untuk dokter yang praktik hari ini`);
  }

  const berubah = dokterHadir(dokter, tanggal) !== hadir;
  if (!berubah) return { dokter: ringkasDokter(dokter, { tanggal, hari }), berubah };
  await db.dokter.update({
    where: { kodedokter: dokter.kodedokter },
    data: { tidak_hadir_tanggal: hadir ? null : prismaDate(tanggal) },
    select: { kodedokter: true }
  });
  // Dibaca ulang setelah disimpan: dua klik bersamaan selalu menjawab dengan nilai terakhir di database.
  const terbaru = await db.dokter.findUnique({ where: { kodedokter: dokter.kodedokter }, include: includeDokter });
  return { dokter: ringkasDokter(terbaru, { tanggal, hari }), berubah };
}
