import { AppError } from '../utils/http.js';

// Kode task mengikuti aturan waktu pelayanan antrean BPJS/Kemenkes (berlaku untuk pasien Umum dan BPJS):
// task1 = tiket diambil di Kiosk (mulai tunggu admisi),
// task2 = dipanggil ke loket (akhir tunggu admisi / mulai layan admisi),
// task3 = selesai di loket (akhir layan admisi / mulai tunggu poli).
// task4-task7 (poli, dokter, farmasi) diisi SIMRS rumah sakit saat integrasi.
// Nomor yang dilewati (skipped) bisa dipanggil lagi; task2 lalu diganti dengan panggilan baru karena pelayanan loket
// baru dimulai saat pasien datang. Nomor Batal (cancelled) setara task 99 (tidak hadir/batal) saat integrasi.
export const TASK = Object.freeze({
  TIKET_DIAMBIL: 1,
  DIPANGGIL: 2,
  SELESAI_DI_LOKET: 3
});

const TASK_FIELDS = Object.freeze({
  1: 'task1',
  2: 'task2',
  3: 'task3',
  4: 'task4',
  5: 'task5',
  6: 'task6',
  7: 'task7'
});

export function taskFieldFor(taskKe) {
  const field = TASK_FIELDS[Number(taskKe)];
  if (!field) throw new AppError(400, 'taskKe harus bernilai 1 sampai 7');
  return field;
}

/**
 * Mencatat waktu Task_Antrian di dalam transaksi Prisma yang sedang berjalan.
 * Hanya waktu pertama yang disimpan, sehingga pencatatan ulang tidak menimpa data.
 */
export async function catatTask(tx, kodebooking, taskKe, waktu = new Date(), { timpa = false } = {}) {
  if (!kodebooking) throw new AppError(400, 'kodebooking wajib diisi untuk mencatat Task_Antrian');
  const field = taskFieldFor(taskKe);
  return tx.taskAntrian.updateMany({
    where: timpa ? { kodebooking } : { kodebooking, [field]: null },
    data: { [field]: waktu }
  });
}

// Explicit model-like facade matching SDD Class Diagram terminology.
export class TaskAntrian {
  static catatTask(tx, kodebooking, taskKe, waktu = new Date(), opsi = {}) {
    return catatTask(tx, kodebooking, taskKe, waktu, opsi);
  }
}
