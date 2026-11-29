import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { dateFromQuery, todayDate, jakartaDateString, prismaDate } from '../utils/date.js';
import { QUEUE_STATUS, makeTicket, makeKodebooking, assertQueueStatus, isQueueStatus, normalizeJenisAntrian, dataAntrianPublik } from '../utils/queue-rules.js';
import { catatTask, TASK } from './task-antrian.service.js';
import { jadwalHariIni, kuotaPoli } from './kiosk.service.js';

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

function assertMilikLoket(queue, user) {
  if (milikLoket(queue, user)) return;
  const pemilik = Number.isInteger(queue.loket) ? formatNomorLoket(queue.loket) : 'loket lain';
  throw new AppError(403, `Antrian ${queue.tiketreg} sedang dilayani ${pemilik}`, { tiketreg: queue.tiketreg, loket: queue.loket ?? null });
}

function actionResult(queue, actionType) {
  return { queue, actionType };
}

async function fetchQueue(tiketreg, tanggalberobat) {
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
    if (doctor.aktif !== 1) throw new AppError(409, 'Dokter sedang tidak aktif');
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
  return prisma.pendaftaran.findMany({ where, orderBy: [{ poli: 'asc' }, { noantripoli: 'asc' }], include: queueInclude });
}

// Panggil Berikutnya (AD #3): tiket menunggu yang diambil paling awal dari semua poli.
// `poliCode` opsional, hanya dipakai bila petugas sengaja memfilter satu poli.
export async function callNext({ poliCode = null, user }) {
  const poli = poliCode ? String(poliCode).trim().toUpperCase() : null;
  if (poli && !(await prisma.poli.findUnique({ where: { kode_poli: poli }, select: { kode_poli: true } }))) {
    throw new AppError(404, 'Poli tidak ditemukan');
  }
  const loket = nomorLoket(user);
  const login = user?.login ?? null;
  const tanggal = jakartaDateString();
  const date = prismaDate(tanggal);
  for (let attempt = 0; ; attempt += 1) {
    try {
      const updated = await prisma.$transaction(async (tx) => {
        // Kunci akun petugas: dua klik bersamaan dari loket yang sama diproses bergiliran,
        // sehingga yang kedua melihat antrian aktif dari klik pertama.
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
        // SKIP LOCKED: tiket yang sedang diambil loket lain dilewati, jadi beberapa loket yang menekan
        // bersamaan langsung mendapat tiket berbeda tanpa saling menunggu atau gagal.
        const kandidat = poli
          ? await tx.$queryRaw`SELECT noindex FROM Pendaftaran WHERE tanggalberobat = ${tanggal} AND status_pendaftaran = 'waiting' AND poli = ${poli} ORDER BY noindex ASC LIMIT 1 FOR UPDATE SKIP LOCKED`
          : await tx.$queryRaw`SELECT noindex FROM Pendaftaran WHERE tanggalberobat = ${tanggal} AND status_pendaftaran = 'waiting' ORDER BY noindex ASC LIMIT 1 FOR UPDATE SKIP LOCKED`;
        if (!kandidat.length) throw new AppError(404, 'Tidak ada antrian menunggu', { code: 'QUEUE_EMPTY' });
        const noindex = Number(kandidat[0].noindex);
        const queue = await tx.pendaftaran.findUnique({
          where: { noindex }, select: { noindex: true, tiketreg: true, kodebooking: true, tanggalberobat: true }
        });
        // Waktu dipanggil, petugas, dan loket dicatat untuk rekap waktu tunggu dan durasi layanan loket.
        const changed = await tx.pendaftaran.updateMany({
          where: { noindex, status_pendaftaran: QUEUE_STATUS.WAITING },
          data: {
            status_pendaftaran: QUEUE_STATUS.CALLED,
            waktu_dipanggil: new Date(),
            jumlah_panggil: 1,
            petugas: login,
            loket
          }
        });
        if (changed.count !== 1) throw new AppError(409, 'Antrian baru saja diproses petugas lain; silakan ulangi');
        await catatTask(tx, queue.kodebooking, TASK.DIPANGGIL);
        return queue;
      }, { maxWait: 10000, timeout: 10000 });
      return actionResult(await fetchQueue(updated.tiketreg, updated.tanggalberobat), 'call');
    } catch (error) {
      // Cadangan bila database tetap melaporkan konflik/deadlock: ulangi dengan jeda singkat.
      if (error.code === 'P2034' && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
}

export async function recall(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  assertMilikLoket(queue, user);
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Hanya antrian berstatus called yang dapat dipanggil ulang');
  // Status tetap called; hanya jumlah panggilan yang bertambah.
  const changed = await prisma.pendaftaran.updateMany({
    where: { noindex: queue.noindex, status_pendaftaran: QUEUE_STATUS.CALLED },
    data: { jumlah_panggil: { increment: 1 } }
  });
  if (changed.count !== 1) throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi');
  return actionResult(await fetchQueue(tiketreg, date), 'recall');
}

export async function skip(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  assertMilikLoket(queue, user);
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Antrian hanya dapat dilewati setelah dipanggil');
  const changed = await prisma.pendaftaran.updateMany({
    where: { noindex: queue.noindex, status_pendaftaran: QUEUE_STATUS.CALLED },
    data: { status_pendaftaran: QUEUE_STATUS.SKIPPED }
  });
  if (changed.count !== 1) throw new AppError(409, 'Status antrian berubah; muat ulang data dan coba lagi');
  return actionResult(await fetchQueue(tiketreg, date), 'skip');
}

export async function finish(tiketreg, user, date = todayDate()) {
  const queue = await fetchQueue(tiketreg, date);
  assertMilikLoket(queue, user);
  assertQueueStatus(queue.status_pendaftaran, QUEUE_STATUS.CALLED, 'Antrian belum dipanggil / tidak sedang dilayani');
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
export async function getDisplayState(poliCode) {
  if (poliCode) poliCode = String(poliCode).trim().toUpperCase();
  const date = todayDate();
  const [polies, active, counts, petugasLoket] = await prisma.$transaction([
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
    })
  ]);
  const countsByPoli = new Map();
  let totalMenunggu = 0;
  for (const row of counts) {
    if (!row.poli) continue;
    const values = countsByPoli.get(row.poli) ?? { totalAntrianHariIni: 0, totalMenunggu: 0, totalDipanggil: 0, totalDilewati: 0, totalSelesai: 0 };
    values.totalAntrianHariIni += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.WAITING) {
      values.totalMenunggu += row._count._all;
      totalMenunggu += row._count._all;
    }
    if (row.status_pendaftaran === QUEUE_STATUS.CALLED) values.totalDipanggil += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.SKIPPED) values.totalDilewati += row._count._all;
    if (row.status_pendaftaran === QUEUE_STATUS.DONE) values.totalSelesai += row._count._all;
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
        ...(countsByPoli.get(poli.kode_poli) ?? { totalAntrianHariIni: 0, totalMenunggu: 0, totalDipanggil: 0, totalDilewati: 0, totalSelesai: 0 })
      };
    })
  };
}

export async function getPatient(norm) {
  const patient = await prisma.pasien.findUnique({ where: { norm }, select: { norm: true, nama: true } });
  if (!patient) throw new AppError(404, 'Pasien tidak ditemukan');
  return patient;
}
