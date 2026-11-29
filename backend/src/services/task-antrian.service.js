import { AppError } from '../utils/http.js';

// task1 = tiket diambil di Kiosk, task2 = verifikasi / selesai loket,
// task3 = dipanggil, task4 = sedang dilayani, task5 = selesai pelayanan.
// task6-task7 (farmasi) disiapkan untuk integrasi dengan sistem RS.
export const TASK = Object.freeze({
  TIKET_DIAMBIL: 1,
  VERIFIKASI: 2,
  SELESAI_DI_LOKET: 2,
  DIPANGGIL: 3,
  DILAYANI: 4,
  SELESAI: 5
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
export async function catatTask(tx, kodebooking, taskKe, waktu = new Date()) {
  if (!kodebooking) throw new AppError(400, 'kodebooking wajib diisi untuk mencatat Task_Antrian');
  const field = taskFieldFor(taskKe);
  return tx.taskAntrian.updateMany({
    where: { kodebooking, [field]: null },
    data: { [field]: waktu }
  });
}

// Explicit model-like facade matching SDD Class Diagram terminology.
export class TaskAntrian {
  static catatTask(tx, kodebooking, taskKe, waktu = new Date()) {
    return catatTask(tx, kodebooking, taskKe, waktu);
  }
}
