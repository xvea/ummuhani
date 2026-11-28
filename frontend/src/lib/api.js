import axios from 'axios'

// Semua permintaan ke Backend lewat alamat relatif /api.
// Next.js meneruskannya ke Backend (lihat rewrites di next.config.mjs), sehingga
// Kiosk, Display TV, dan komputer loket cukup membuka alamat server Frontend.
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 10000,
})

export default api
