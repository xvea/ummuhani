import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { cookieToken } from '../middlewares/auth.js';
import { validasiToken } from '../services/auth.service.js';
import { dataAntrianPublik } from '../utils/aturan-antrian.js';

export { dataAntrianPublik };

// Ruang khusus perangkat yang login sebagai petugas/admin (Panel Loket, Manajemen Antrian).
const RUANG_PETUGAS = 'room:petugas';
// Ruang perangkat umum yang tidak login: TV ruang tunggu dan Kiosk.
const RUANG_UMUM = ['room:display', 'room:kiosk'];
const KODE_RUANG = /^[a-zA-Z0-9_-]{1,20}$/;

// Kalimat panggilan di Display TV (Keputusan 3, FR-04): nomor antrian + loket, tanpa nama poli.
export function kalimatPanggilan(queue) {
  const nomor = queue.nomor_tiket ?? queue.tiketreg;
  const loket = Number(queue.loket);
  const tujuan = Number.isInteger(loket) && loket > 0 ? `Loket ${String(loket).padStart(2, '0')}` : 'loket pendaftaran';
  return `Nomor antrian ${nomor}, silakan menuju ${tujuan}`;
}

function ruangPetugas(poli) {
  return poli ? [RUANG_PETUGAS, `poli:${poli}`] : [RUANG_PETUGAS];
}

export class SocketManager {
  // `validasiSesi` bisa diganti saat tes; bawaannya memeriksa sesi login yang sama dengan REST API.
  constructor(httpServer, { validasiSesi = validasiToken } = {}) {
    this.io = new Server(httpServer, {
      cors: { origin: env.corsOrigins, credentials: true },
      serveClient: true,
      // Menerima /socket.io maupun /socket.io/ karena proxy Next.js membuang garis miring di akhir alamat.
      addTrailingSlash: false
    });

    // Cookie sesi ikut terkirim saat socket tersambung lewat alamat Frontend. Perangkat tanpa sesi tetap
    // boleh tersambung (TV, Kiosk), tetapi hanya menerima data umum.
    this.io.use(async (socket, next) => {
      socket.data.petugas = null;
      const token = cookieToken(socket.handshake.headers.cookie);
      if (token) {
        try {
          const user = await validasiSesi(token);
          socket.data.petugas = { login: user.login, grupuser: user.grupuser };
        } catch {
          // Sesi tidak berlaku: diperlakukan sebagai perangkat umum.
        }
      }
      next();
    });

    this.io.on('connection', (socket) => {
      socket.join('room:global');
      const petugas = Boolean(socket.data.petugas);
      if (petugas) socket.join(RUANG_PETUGAS);
      const gabungPoli = (value) => {
        if (petugas && typeof value === 'string' && KODE_RUANG.test(value.trim())) socket.join(`poli:${value.trim().toUpperCase()}`);
      };
      socket.on('join:poli', gabungPoli);
      socket.on('join:loket', gabungPoli);
      socket.on('leave:poli', (value) => {
        if (typeof value === 'string') socket.leave(`poli:${value.trim().toUpperCase()}`);
      });
      socket.on('join:display', () => socket.join('room:display'));
      socket.on('join:kiosk', () => socket.join('room:kiosk'));
    });
  }

  broadcastUpdate(event = {}) {
    // The backlog uses the same SocketManager entry point for queue and poli changes.
    if (event.poli && !event.queue) return this.broadcastPoliUpdate(event);
    const { queue, actionType } = event;
    if (!queue) return;
    // Satu kali kirim ke beberapa ruang sekaligus: perangkat yang ada di lebih dari satu ruang tetap menerima sekali.
    const petugas = ruangPetugas(queue.poli);
    this.io.to(petugas).emit('queue:update', { actionType, queue });
    this.io.to(RUANG_UMUM).except(petugas).emit('queue:update', { actionType, queue: dataAntrianPublik(queue) });
  }

  // Perubahan yang hanya penting bagi petugas (contoh: data pasien tersimpan di tiket): tidak dikirim ke Display/Kiosk.
  kabarkanPetugas({ queue, actionType } = {}) {
    if (!queue) return;
    this.io.to(ruangPetugas(queue.poli)).emit('queue:update', { actionType, queue });
  }

  emitTTS({ queue, actionType }) {
    if (!queue) return;
    const payload = {
      actionType,
      ...dataAntrianPublik(queue),
      nomor_tiket: queue.nomor_tiket ?? queue.tiketreg,
      text: kalimatPanggilan(queue)
    };
    this.io.to(['room:display', ...(queue.poli ? [`poli:${queue.poli}`] : [])]).emit('queue:tts', payload);
  }

  // Perubahan poli, jadwal, atau kehadiran dokter (data umum). `dokter` hanya kode + tanda hadir, tanpa data pasien.
  broadcastPoliUpdate({ actionType, poli, dokter }) {
    const payload = { actionType, poli, ...(dokter ? { dokter } : {}) };
    this.io.to(['room:global', 'room:kiosk']).emit('poli:update', payload);
    this.io.emit('poli:status', payload);
  }
}

export function createSocketManager(httpServer) {
  return new SocketManager(httpServer);
}
