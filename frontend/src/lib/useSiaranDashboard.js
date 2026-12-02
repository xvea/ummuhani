'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { createKioskSocket, gabungRuang } from '@/lib/socket'

// Socket.io untuk halaman Admin: ruang petugas/admin diberikan Backend dari sesi login. Setiap kali tersambung
// (termasuk setelah koneksi putus) `onMuatUlang` dipanggil agar perubahan yang terlewat ikut tampil (F18).
// `onSiaran(event, data)` dipanggil untuk queue:update, poli:update, dan poli:status. Mengembalikan status koneksi
// untuk penanda yang jujur: null (menyambung), true, false.
export function useSiaranDashboard({ onMuatUlang, onSiaran } = {}) {
  const [tersambung, setTersambung] = useState(null)
  const muatUlang = useEffectEvent(() => onMuatUlang?.())
  const siaran = useEffectEvent((event, data) => onSiaran?.(event, data))

  useEffect(() => {
    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, null, () => muatUlang())
    const saatTersambung = () => setTersambung(true)
    const saatTerputus = () => setTersambung(false)
    const penangan = ['queue:update', 'poli:update', 'poli:status'].map((event) => [event, (data) => siaran(event, data)])
    socket.on('connect', saatTersambung)
    socket.on('disconnect', saatTerputus)
    socket.on('connect_error', saatTerputus)
    for (const [event, fn] of penangan) socket.on(event, fn)
    return () => {
      lepasRuang()
      socket.off('connect', saatTersambung)
      socket.off('disconnect', saatTerputus)
      socket.off('connect_error', saatTerputus)
      for (const [event, fn] of penangan) socket.off(event, fn)
      socket.disconnect()
    }
  }, [])

  return tersambung
}
