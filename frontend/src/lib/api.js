import axios from 'axios'

// Semua permintaan ke Backend lewat alamat relatif /api.
// Next.js meneruskannya ke Backend (lihat rewrites di next.config.mjs), sehingga
// Kiosk, Display TV, dan komputer loket cukup membuka alamat server Frontend.
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 10000,
})

// Halaman login dan tombol Keluar menangani 401 sendiri.
const TANPA_PENGALIHAN = ['/auth/login', '/auth/logout']

// Sesi berakhir di tengah pekerjaan (token kedaluwarsa, login di perangkat lain, akun dinonaktifkan):
// petugas/admin diarahkan ke halaman login (Activity Diagram #5, #6, #7 alur alternatif).
export function tanganiSesiBerakhir(error) {
  if (sesiBerakhir(error)) {
    // Muat ulang penuh (bukan router.push) karena dipanggil di luar komponen React dan membersihkan data halaman lama.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login?sesi=berakhir')
  }
  return Promise.reject(error)
}

// true bila galat ini sesi berakhir di dashboard (halaman sedang dialihkan ke login). Halaman tidak perlu menulis error
// ke console untuk galat ini, cukup menunggu pengalihan.
export function sesiBerakhir(error) {
  const dashboard = typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard')
  return error?.response?.status === 401 && dashboard && !TANPA_PENGALIHAN.includes(error.config?.url)
}

api.interceptors.response.use((response) => response, tanganiSesiBerakhir)

export default api
