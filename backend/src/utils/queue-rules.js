import { AppError } from './http.js';

export const QUEUE_STATUS = Object.freeze({ WAITING: 'waiting', CALLED: 'called', SKIPPED: 'skipped', DONE: 'done' });

// Nomor tiket = huruf antrian poli + nomor 3 digit, contoh A-033 (dihitung per poli per tanggal).
export function makeTicket(hurufAntrian, number) {
  return `${hurufAntrian}-${String(number).padStart(3, '0')}`;
}

// Kode booking unik lintas hari: tanggal operasional (YYYY-MM-DD) + nomor tiket, contoh 20261128-A-033.
export function makeKodebooking(tanggal, ticket) {
  return `${String(tanggal).replaceAll('-', '')}-${ticket}`;
}

// Huruf antrian: 1-3 karakter, diawali huruf, contoh A, B, AN, A1.
export function normalizeHurufAntrian(value) {
  if (typeof value !== 'string') return null;
  const huruf = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]{0,2}$/.test(huruf) ? huruf : null;
}

// Urutan tampil poli di Kiosk (Keputusan 12): poli Buka dulu, lalu urutan dari Admin, lalu nama.
export function comparePoliForKiosk(a, b) {
  return (b.aktifonline - a.aktifonline) || (a.urutan - b.urutan) || a.poli.localeCompare(b.poli, 'id');
}

export function sortPoliForKiosk(polies) {
  return [...polies].sort(comparePoliForKiosk);
}

// Poli baru otomatis mendapat urutan terakhir.
export function nextUrutan(maxUrutan) {
  return (Number.isInteger(maxUrutan) ? maxUrutan : 0) + 1;
}

export function assertQueueStatus(actual, expected, message, statusCode = 400) {
  if (actual !== expected) throw new AppError(statusCode, message, { actual, expected });
}

export function isQueueStatus(value) {
  return Object.values(QUEUE_STATUS).includes(value);
}
