import { io } from 'socket.io-client'

// Tanpa NEXT_PUBLIC_SOCKET_URL, socket tersambung ke alamat halaman ini (/socket.io diteruskan Next.js ke Backend),
// sehingga Kiosk, TV, dan komputer loket di LAN cukup membuka http://<ip-server>:3000.
// Alamat localhost tidak dipakai sebagai bawaan karena di perangkat lain localhost berarti perangkat itu sendiri.
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || ''

// Transport bawaan Socket.io (polling lalu naik ke WebSocket) paling andal lewat proxy Next.js.
export function createKioskSocket() {
  const options = { withCredentials: true }
  return SOCKET_URL ? io(SOCKET_URL, options) : io(options)
}

// Bergabung ke ruang Socket.io setiap kali tersambung, termasuk setelah koneksi putus lalu tersambung lagi
// (ruang hilang saat koneksi putus). `onTersambung` dipanggil juga agar data yang terlewat dimuat ulang.
// Halaman petugas memakai `event` null: ruang petugas diberikan Backend dari sesi login saat tersambung,
// jadi cukup memuat ulang data yang terlewat.
export function gabungRuang(socket, event, onTersambung) {
  const gabung = () => {
    if (event) socket.emit(event)
    onTersambung?.()
  }
  socket.on('connect', gabung)
  if (socket.connected) gabung()
  return () => socket.off('connect', gabung)
}
