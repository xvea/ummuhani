import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { dateFromQuery, todayDate, jakartaDateString, prismaDate } from '../utils/date.js';
import { QUEUE_STATUS, makeTicket, makeKodebooking, assertQueueStatus, isQueueStatus, normalizeJenisAntrian, dataAntrianPublik, aturanLewati } from '../utils/aturan-antrian.js';
import { catatTask, TASK } from './task-antrian.service.js';
import { dokterHadir } from '../utils/kehadiran-dokter.js';
import { jadwalHariIni, kuotaPoli } from './kiosk.service.js';
import { mendukungSkipLocked } from '../utils/versi-database.js';

export { QUEUE_STATUS, makeTicket };

const queueInclude = {
  task: true,
  poliRef: { select: { kode_poli: true, poli: true, aktifonline: true, deskripsi: true, lokasi: true, huruf_antrian: true } },
  pasien: { select: { norm: true, nama: true } },
  dokterRef: { select: { kodedokter: true, namadokter: true, spesialisasi: true, aktif: true } }
};

// Antrean loket bersama untuk semua poli (Keputusan 3, FR-03): poli penugasan petugas (`User.poli`)
// tidak lagi membatasi panggilan. Yang dijaga adalah kepemilikan: antrian yang sedang dipanggil hanya
// boleh diproses loket yang memanggilnya (atau petugas yang memanggilnya bila loketnya dipindah Admin).
function nomorLoket(user) {
  return Number.isInteger(user?.loket) && user.loket > 0 ? user.loket : null;
}

export function formatNomorLoket(loket) {
  return `Loket ${String(loket).padStart(2, '0')}`;
}

function milikLoket(queue, user) {
  if (user?.grupuser === 'admin') return true;
  const loket = nomorLoket(user);
  if (loket !== null && queue.loket === loket) return true;
  return Boolean(user?.login) && queue.petugas === user.login;
}

export function assertMilikLoket(queue, user) {
  if (milikLoket(queue, user)) return;
  const pemilik = Number.isInteger(queue.loket) ? formatNomorLoket(queue.loket) : 'loket lain';
  throw new AppError(403, `Antrian ${queue.tiketreg} sedang dilayani ${pemilik}`, { tiketreg: queue.tiketreg, loket: queue.loket ?? null });
}

function actionResult(queue, actionType) {
  return { queue, actionType };
}

export async function fetchQueue(tiketreg, tanggalberobat) {
  const queue = await prisma.pendaftaran.findUnique({
    where: { tiketreg_tanggalberobat: { tiketreg, tanggalberobat } }, include: queueInclude
  });
  if (!queue) throw new AppError(404, 'Nomor antrian tidak ditemukan');
  return queue;
}

export async function createQueue({ poliCode, norm = null, dokter = null, jenisantrian = null, jamdatang = null }) {
  if (typeof poliCode !== 'string' || !poliCode.trim()) throw new AppError(400, 'poli wajib diisi');
  const jenis = normalizeJenisAntrian(jenisantrian);
  if (!jenis) throw new AppError(400, 'jenisantrian harus BPJS atau UMUM', { fields: { jenisantrian: 'harus BPJS atau UMUM' } });
  const code = poliCode.trim().toUpperCase();
  const poli = await prisma.poli.findUnique({ where: { kode_poli: code } });
  if (!poli) throw new AppError(404, 'Poli tidak ditemukan');
  if (poli.aktifonline !== 1) throw new AppError(409, 'Poli sedang tutup', { code: 'POLI_CLOSED' });
  if (norm) {
    const patient = await prisma.pasien.findUnique({ where: { norm } });
    if (!patient) throw new AppError(404, 'Pasien tidak ditemukan berdasarkan nomor rekam medis');
  }
  if (dokter) {
    const doctor = await prisma.dokter.findUnique({ where: { kodedokter: dokter } });
    if (!doctor) throw new AppError(404, 'Dokter tidak ditemukan');
    if (!dokterHadir(doctor)) throw new AppError(409, 'Dokter tidak hadir hari ini');
  }

  const tanggalLokal = jakartaDateString();
  const date = prismaDate(tanggalLokal);
  let registration;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      registration = await prisma.$transaction(async (tx) => {
        // Kunci baris poli selama nomor dihitung: tiket untuk poli yang sama dibuat bergiliran
        // sehingga beberapa Kiosk yang menekan bersamaan tidak saling mengunci (deadlock)
        // dan tidak mendapat nomor ganda. Status buka/tutup juga dicek ulang di dalam kunci.
        const locked = await tx.$queryRaw`SELECT aktifonline, kuota FROM Poli WHERE kode_poli = ${code} FOR UPDATE`;
        if (Number(locked[0]?.aktifonline) !== 1) throw new AppError(409, 'Poli sedang tutup', { code: 'POLI_CLOSED' });
        const last = await tx.pendaftaran.findFirst({
          where: { tanggalberobat: date, poli: code },
          orderBy: { noantripoli: 'desc' }, select: { noantripoli: true }
        });
        // Poli Penuh (SRS FR-02, Keputusan 10): kuota hari ini dari jadwal dokter yang hadir dan kuota poli.
        const kuotaRaw = locked[0]?.kuota;
        const kuota = kuotaPoli({ kuota: kuotaRaw === null || kuotaRaw === undefined ? null : Number(kuotaRaw) }, await jadwalHariIni(tx, code));
        if (kuota !== null) {
          const terpakai = await tx.pendaftaran.count({ where: { tanggalberobat: date, poli: code } });
          if (terpakai >= kuota) throw new AppError(409, 'Kuota antrian poli hari ini sudah penuh', { code: 'POLI_FULL', kuota });
        }
        const number = (last?.noantripoli ?? 0) + 1;
        const ticket = makeTicket(poli.huruf_antrian, number);
        const kodebooking = makeKodebooking(tanggalLokal, ticket);
        const created = await tx.pendaftaran.create({
          data: {
            tiketreg: ticket, kodebooking, noantripoli: number, tanggalberobat: date,
            norm: norm || null, poli: code, dokter: dokter || null,
            jamdatang: jamdatang || new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour12: false }),
            jenisantrian: jenis, status_pendaftaran: QUEUE_STATUS.WAITING
          }
        });
        await tx.taskAntrian.upsert({
          where: { kodebooking },
          create: { kodebooking, tanggal: date, task1: new Date() },
          update: {}
        });
        return created;
      }, { maxWait: 10000, timeout: 10000 });
      break;
    } catch (error) {
      // Cadangan bila tetap terjadi konflik: ulangi dengan jeda singkat yang bertambah.
      if ((error.code === 'P2034' || error.code === 'P2002') && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
  const fullQueue = await fetchQueue(registration.tiketreg, date);
  // Antrean loket bersama untuk semua poli (Keputusan 3): yang menunggu di depan = tiket menunggu yang diambil lebih dulu.
  const sisaAntrian = await prisma.pendaftaran.count({
    where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.WAITING, noindex: { lt: fullQueue.noindex } }
  });
  return { ...fullQueue, nomor_tiket: fullQueue.tiketreg, tanggal_lokal: tanggalLokal, sisa_antrian: sisaAntrian };
}

// Pengaman sentuhan ganda di Kiosk (B14): permintaan dengan kunci yang sama dalam 2 menit
// mendapat tiket yang sama, bukan tiket baru. Kunci dibuat Kiosk sekali untuk setiap pasien.
const MASA_KUNCI_MS = 2 * 60 * 1000;
const permintaanKiosk = new Map();

export function isValidKunciPermintaan(value) {
  return typeof value === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(value);
}

export async function createQueueOnce(kunci, params) {
  if (kunci === undefined || kunci === null || kunci === '') return { queue: await createQueue(params), ulang: false };
  if (!isValidKunciPermintaan(kunci)) throw new AppError(400, 'Kunci permintaan tidak valid');
  const sekarang = Date.now();
  for (const [key, value] of permintaanKiosk) if (value.kedaluwarsa <= sekarang) permintaanKiosk.delete(key);
  const sebelumnya = permintaanKiosk.get(kunci);
  if (sebelumnya) return { queue: await sebelumnya.promise, ulang: true };
  const promise = createQueue(params);
  permintaanKiosk.set(kunci, { promise, kedaluwarsa: sekarang + MASA_KUNCI_MS });
  try {
    return { queue: await promise, ulang: false };
  } catch (error) {
    // Bila gagal (misalnya poli tutup), pasien boleh mencoba lagi dengan kunci yang sama.
    permintaanKiosk.delete(kunci);
    throw error;
  }
}

export function resetPermintaanKiosk() {
  permintaanKiosk.clear();
}

export async function listQueues({ poliCode, status, date }) {
  const tanggalberobat = dateFromQuery(date);
  if (status && !isQueueStatus(status)) throw new AppError(400, 'Status antrean tidak valid', { allowed: Object.values(QUEUE_STATUS) });
  const where = { tanggalberobat };
  if (status) where.status_pendaftaran = status;
  // Semua petugas melihat antrean bersama semua poli; poli hanya filter tampilan.
  if (poliCode) where.poli = String(poliCode).trim().toUpperCase();
  const rows = await prisma.pendaftaran.findMany({ where, orderBy: [{ poli: 'asc' }, { noantripoli: 'asc' }], include: queueInclude });
  // Nomor yang dilewati membawa hitungan: berapa pasien lagi sampai kembali ke antrean, dan batas lewati.
  const { kembaliSetelah, maksLewati } = aturanLewati();
  const dilewati = rows.filter((row) => row.status_pendaftaran === QUEUE_STATUS.SKIPPED && row.waktu_dilewati);
  if (!dilewati.length) return rows;
  const panggilan = await prisma.pendaftaran.findMany({
    where: { tanggalberobat, waktu_dipanggil: { gt: dilewati.reduce((min, row) => (row.waktu_dilewati < min ? row.waktu_dilewati : min), dilewati[0].waktu_dilewati) } },
    select: { noindex: true, waktu_dipanggil: true }
  });
  return rows.map((row) => {
    if (!dilewati.includes(row)) return row;
    const sudah = panggilan.filter((item) => item.noindex !== row.noindex && item.waktu_dipanggil > row.waktu_dilewati).length;
    return { ...row, kembali_dalam: Math.max(0, kembaliSetelah - sudah), maks_lewati: maksLewati };
  });
}

// Mengunci akun petugas lalu memastikan loketnya tidak sedang punya antrian aktif.
// Dua klik bersamaan dari loket yang sama diproses bergiliran, sehingga yang kedua melihat antrian dari klik pertama.
async function pastikanLoketKosong(tx, user, date) {
  const loket = nomorLoket(user);
  const login = user?.login ?? null;
  if (login) await tx.$queryRaw`SELECT login FROM \`User\` WHERE login = ${login} FOR UPDATE`;
  const aktif = await tx.pendaftaran.findFirst({
    where: {
      tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.CALLED,
      OR: [...(loket !== null ? [{ loket }] : []), ...(login ? [{ petugas: login }] : [])]
    },
    select: { tiketreg: true }
  });
  if (aktif) {
    throw new AppError(409, 'Masih ada antrean yang sedang dipanggil; selesaikan, recall, atau lewati antrean tersebut terlebih dahulu', { tiketreg: aktif.tiketreg });
  }
}

// Mengubah satu antrian menjadi `called` untuk loket ini dan mencatat task2.
// Nomor yang pernah dilewati: task2 diganti dengan panggilan ini, karena pelayanan loket baru dimulai saat pasien datang.
async function tandaiDipanggil(tx, row, user, statusAwal) {
  const waktu = new Date();
  const changed = await tx.pendaftaran.updateMany({
    where: { noindex: row.noindex, status_pendaftaran: { in: statusAwal } },
    data: {
      status_pendaftaran: QUEUE_STATUS.CALLED,
      waktu_dipanggil: waktu,
      jumlah_panggil: 1,
      petugas: user?.login ?? null,
      loket: nomorLoket(user)
    }
  });
  if (changed.count !== 1) throw new AppError(409, 'Antrian baru saja diproses petugas lain; silakan ulangi');
  await catatTask(tx, row.kodebooking, TASK.DIPANGGIL, waktu, { timpa: row.jumlah_lewati > 0 });
}

// Setiap ada pasien dipanggil, nomor yang dilewati diperiksa: bila sudah ada N pasien lain dipanggil sejak nomor itu
// dilewati (N = ANTRIAN_KEMBALI_SETELAH), nomor kembali menunggu di urutan aslinya. Panggil Ulang tidak dihitung.
async function kembalikanNomorDilewati(tx, date) {
  const { kembaliSetelah } = aturanLewati();
  const dilewati = await tx.pendaftaran.findMany({
    where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.SKIPPED, waktu_dilewati: { not: null } },
    select: { noindex: true, tiketreg: true, waktu_dilewati: true }
  });
  const kembali = [];
  for (const row of dilewati) {
    const dipanggil = await tx.pendaftaran.count({
      where: { tanggalberobat: date, noindex: { not: row.noindex }, waktu_dipanggil: { gt: row.waktu_dilewati } }
    });
    if (dipanggil < kembaliSetelah) continue;
    const changed = await tx.pendaftaran.updateMany({
      where: { noindex: row.noindex, status_pendaftaran: QUEUE_STATUS.SKIPPED },
      data: { status_pendaftaran: QUEUE_STATUS.WAITING }
    });
    if (changed.count === 1) kembali.push(row.tiketreg);
  }
  return kembali;
}

// Deadlock (1213) atau tunggu kunci terlalu lama (1205) dari perintah SQL langsung dilaporkan Prisma sebagai P2010,
// sedangkan dari perintah Prisma biasa sebagai P2034. Keduanya aman diulang.
function konflikTransaksi(error) {
  if (error?.code === 'P2034') return true;
  if (error?.code !== 'P2010') return false;
  const kode = String(error.meta?.code ?? '');
  return kode === '1213' || kode === '1205' || /\b(1213|1205)\b/.test(String(error.message ?? ''));
}

// Menjalankan panggilan di dalam transaksi; konflik/deadlock dari database diulang dengan jeda singkat.
async function jalankanPanggilan(langkah) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const { row, kembali } = await prisma.$transaction(langkah, { maxWait: 10000, timeout: 10000 });
      const queue = await fetchQueue(row.tiketreg, row.tanggalberobat);
      const nomorKembali = await Promise.all(kembali.map((tiketreg) => fetchQueue(tiketreg, row.tanggalberobat)));
      return { queue, actionType: 'call', kembali: nomorKembali };
    } catch (error) {
      if (konflikTransaksi(error) && attempt < 5) {
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1) + Math.floor(Math.random() * 50)));
        continue;
      }
      throw error;
    }
  }
}

const kolomPanggil = { noindex: true, tiketreg: true, kodebooking: true, tanggalberobat: true, status_pendaftaran: true, jumlah_lewati: true };

// Versi database dibaca sekali; server lama tanpa SKIP LOCKED memakai FOR UPDATE biasa (lihat utils/versi-database.js).
let skipLockedDidukung = null;
async function kunciKandidat() {
  if (skipLockedDidukung === null) {
    const [baris] = await prisma.$queryRaw`SELECT VERSION() AS versi`;
    skipLockedDidukung = mendukungSkipLocked(baris?.versi);
  }
  return Prisma.raw(skipLockedDidukung ? 'FOR UPDATE SKIP LOCKED' : 'FOR UPDATE');
}

// Hanya untuk pengujian: memaksa pilihan penguncian tanpa mengganti server database.
export function aturSkipLocked(nilai) {
  skipLockedDidukung = nilai;
}

// Panggil Berikutnya (AD #3): tiket menunggu yang diambil paling awal dari semua poli.
// `poliCode` opsional, hanya dipakai bila petugas sengaja memfilter satu poli.
// Hasil `kembali` = nomor dilewati yang kembali ke antrean karena panggilan ini (disiarkan ke semua layar).
export async function callNext({ poliCode = null, user }) {
  const poli = poliCode ? String(poliCode).trim().toUpperCase() : null;
  if (poli && !(await prisma.poli.findUnique({ where: { kode_poli: poli }, select: { kode_poli: true } }))) {
    throw new AppError(404, 'Poli tidak ditemukan');
  }
  const tanggal = jakartaDateString();
  const date = prismaDate(tanggal);
  return jalankanPanggilan(async (tx) => {
    await pastikanLoketKosong(tx, user, date);
    // SKIP LOCKED: tiket yang sedang diambil loket lain dilewati, jadi beberapa loket yang menekan
    // bersamaan langsung mendapat tiket berbeda tanpa saling menunggu atau gagal. Di database lama
    // FOR UPDATE biasa: loket kedua menunggu sebentar lalu mendapat nomor berikutnya.
    const kunci = await kunciKandidat();
    const kandidat = poli
      ? await tx.$queryRaw`SELECT noindex FROM Pendaftaran WHERE tanggalberobat = ${tanggal} AND status_pendaftaran = 'waiting' AND poli = ${poli} ORDER BY noindex ASC LIMIT 1 ${kunci}`
      : await tx.$queryRaw`SELECT noindex FROM Pendaftaran WHERE tanggalberobat = ${tanggal} AND status_pendaftaran = 'waiting' ORDER BY noindex ASC LIMIT 1 ${kunci}`;
    if (!kandidat.length) {
      const dilewati = await tx.pendaftaran.count({ where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.SKIPPED } });
      throw new AppError(404, 'Tidak ada antrian menunggu', { code: 'QUEUE_EMPTY', dilewati });
    }
    const row = await tx.pendaftaran.findUnique({ where: { noindex: Number(kandidat[0].noindex) }, select: kolomPanggil });
    await tandaiDipanggil(tx, row, user, [QUEUE_STATUS.WAITING]);
    return { row, kembali: await kembalikanNomorDilewati(tx, date) };
  });
}

// Panggil langsung (Keputusan 21): pasien yang nomornya dilewati datang ke loket. Bisa dari loket mana pun,
// untuk nomor berstatus Dilewati atau yang sudah kembali menunggu setelah dilewati. Nomor Batal tidak bisa dipanggil lagi.
export async function callDirect(tiketreg, user, date = todayDate()) {
  const awal = await fetchQueue(tiketreg, date);
  return jalankanPanggilan(async (tx) => {
    await pastikanLoketKosong(tx, user, date);
    await tx.$queryRaw`SELECT noindex FROM Pendaftaran WHERE noindex = ${awal.noindex} FOR UPDATE`;
    const row = await tx.pendaftaran.findUnique({ where: { noindex: awal.noindex }, select: kolomPanggil });
    if (row.status_pendaftaran === QUEUE_STATUS.CANCELLED) {
      throw new AppError(409, `Nomor ${tiketreg} sudah Batal karena dilewati ${row.jumlah_lewati} kali`, { tiketreg });
    }
    const bolehDipanggil = row.status_pendaftaran === QUEUE_STATUS.SKIPPED
      || (row.status_pendaftaran === QUEUE_STATUS.WAITING && row.jumlah_lewati > 0);
    if (!bolehDipanggil) {
      throw new AppError(409, 'Hanya nomor yang dilewati yang bisa dipanggil langsung', { tiketreg, status: row.status_pendaftaran });
    }
    await tandaiDipanggil(tx, row, user, [QUEUE_STATUS.SKIPPED, QUEUE_STATUS.WAITING]);
    return { row, kembali: await kembalikanNomorDilewati(tx, date) };
  });
}

export async function recall(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  // Status dulu (AD #8: nomor yang belum dipanggil → "belum dipanggil"), baru pemilik loket.
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Hanya antrian berstatus called yang dapat dipanggil ulang');
  assertMilikLoket(queue, user);
  // Status tetap called; hanya jumlah panggilan yang bertambah.
  const changed = await prisma.pendaftaran.updateMany({
    where: { noindex: queue.noindex, status_pendaftaran: QUEUE_STATUS.CALLED },
    data: { jumlah_panggil: { increment: 1 } }
  });
  if (changed.count !== 1) throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi');
  return actionResult(await fetchQueue(tiketreg, date), 'recall');
}

// Lewati (AD #6): pasien tidak datang setelah dipanggil. Dilewati pertama → `skipped` (kembali ke antrean setelah
// beberapa pasien lain dipanggil); setelah batas lewati (ANTRIAN_MAKS_LEWATI) → `cancelled` (Batal, status akhir).
export async function skip(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  // Status dulu (AD #8: nomor yang belum dipanggil → "belum dipanggil"), baru pemilik loket.
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Antrian hanya dapat dilewati setelah dipanggil');
  assertMilikLoket(queue, user);
  const { maksLewati } = aturanLewati();
  const jumlahLewati = queue.jumlah_lewati + 1;
  const batal = jumlahLewati >= maksLewati;
  const changed = await prisma.pendaftaran.updateMany({
    where: { noindex: queue.noindex, status_pendaftaran: QUEUE_STATUS.CALLED },
    data: {
      status_pendaftaran: batal ? QUEUE_STATUS.CANCELLED : QUEUE_STATUS.SKIPPED,
      jumlah_lewati: jumlahLewati,
      waktu_dilewati: new Date()
    }
  });
  if (changed.count !== 1) throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi');
  return actionResult(await fetchQueue(tiketreg, date), batal ? 'cancel' : 'skip');
}

export async function finish(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  // Status dulu (AD #8: nomor yang belum dipanggil → "belum dipanggil"), baru pemilik loket.
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Antrian belum dipanggil / tidak sedang dilayani');
  assertMilikLoket(queue, user);
  await prisma.$transaction(async (tx) => {
    const changed = await tx.pendaftaran.updateMany({
      where: { noindex: queue.noindex, status_pendaftaran: QUEUE_STATUS.CALLED },
      data: { status_pendaftaran: QUEUE_STATUS.DONE }
    });
    if (changed.count !== 1) throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi');
    await catatTask(tx, queue.kodebooking, TASK.SELESAI_DI_LOKET);
  });
  return actionResult(await fetchQueue(tiketreg, date), 'done');
}

// Data awal Display TV (FR-04, AD #2), publik tanpa data pasien (B13):
// - panggilanTerakhir: nomor yang paling baru dipanggil dan masih aktif (tampil paling besar),
// - loket: setiap loket petugas aktif beserta nomor yang sedang dilayani (null = loket siap),
// - totalMenunggu: pasien yang masih menunggu di antrean loket bersama semua poli,
// - polies: ringkasan per poli (dipakai halaman lama, tetap tanpa data pasien).
const HITUNGAN_KOSONG = Object.freeze({ totalAntrianHariIni: 0, totalMenunggu: 0, totalDipanggil: 0, totalDilewati: 0, totalSelesai: 0, totalBatal: 0 });

export async function getDisplayState(poliCode) {
  if (poliCode) poliCode = String(poliCode).trim().toUpperCase();
  const date = todayDate();
  const [polies, active, counts, petugasLoket, menunggu] = await prisma.$transaction([
    prisma.poli.findMany({
      orderBy: [{ urutan: 'asc' }, { poli: 'asc' }],
      select: { kode_poli: true, poli: true, aktifonline: true, huruf_antrian: true, lokasi: true, urutan: true }
    }),
    prisma.pendaftaran.findMany({
      where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.CALLED, ...(poliCode ? { poli: poliCode } : {}) },
      orderBy: [{ waktu_dipanggil: 'desc' }, { noindex: 'desc' }],
      select: { tiketreg: true, noantripoli: true, poli: true, status_pendaftaran: true, loket: true, jumlah_panggil: true }
    }),
    prisma.pendaftaran.groupBy({
      by: ['poli', 'status_pendaftaran'], where: { tanggalberobat: date, ...(poliCode ? { poli: poliCode } : {}) }, _count: { _all: true }
    }),
    prisma.user.findMany({
      where: { grupuser: 'petugas', aktif: 1, loket: { not: null } },
      distinct: ['loket'], select: { loket: true }
    }),
    // Nomor menunggu per poli dalam urutan panggil antrean bersama (nomor yang kembali setelah dilewati ikut di urutan aslinya).
    prisma.pendaftaran.findMany({
      where: { tanggalberobat: date, status_pendaftaran: QUEUE_STATUS.WAITING, ...(poliCode ? { poli: poliCode } : {}) },
      orderBy: { noindex: 'asc' },
      select: { tiketreg: true, noantripoli: true, poli: true, status_pendaftaran: true, loket: true, jumlah_panggil: true }
    })
  ]);
  const countsByPoli = new Map();
  let totalMenunggu = 0;
  for (const row of counts) {
    if (!row.poli) continue;
    const values = countsByPoli.get(row.poli) ?? { ...HITUNGAN_KOSONG };
    values.totalAntrianHariIni += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.WAITING) {
      values.totalMenunggu += row._count._all;
      totalMenunggu += row._count._all;
    }
    if (row.status_pendaftaran === QUEUE_STATUS.CALLED) values.totalDipanggil += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.SKIPPED) values.totalDilewati += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.DONE) values.totalSelesai += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.CANCELLED) values.totalBatal += row._count._all;
    countsByPoli.set(row.poli, values);
  }
  // Loket = nomor loket akun petugas aktif, ditambah loket yang sedang melayani walaupun akunnya sudah berubah.
  const nomorLoket = new Set(petugasLoket.map((user) => user.loket));
  for (const queue of active) if (Number.isInteger(queue.loket)) nomorLoket.add(queue.loket);
  // `active` sudah urut dari panggilan terbaru, jadi yang pertama ditemukan adalah nomor yang sedang dilayani loket itu.
  const loket = [...nomorLoket].sort((a, b) => a - b).map((nomor) => {
    const queue = active.find((item) => item.loket === nomor);
    return { nomor, antrian: queue ? dataAntrianPublik(queue) : null };
  });
  return {
    tanggal: jakartaDateString(),
    panggilanTerakhir: active[0] ? dataAntrianPublik(active[0]) : null,
    loket,
    totalMenunggu,
    polies: polies.filter((poli) => !poliCode || poli.kode_poli === poliCode).map((poli) => {
      const current = active.find((queue) => queue.poli === poli.kode_poli);
      return {
        ...poli, currentQueue: current ? dataAntrianPublik(current) : null,
        // "Berikutnya" di kartu poli Display: 3 nomor menunggu paling awal poli ini (data umum, tanpa data pasien).
        waitingQueue: menunggu.filter((queue) => queue.poli === poli.kode_poli).slice(0, 3).map(dataAntrianPublik),
        ...(countsByPoli.get(poli.kode_poli) ?? { ...HITUNGAN_KOSONG })
      };
    })
  };
}
