'use client'

import { useEffect, useEffectEvent, useState } from 'react'

// Lama animasi keluar, sama dengan --animate-pesan-keluar di globals.css.
export const LAMA_ANIMASI_KELUAR = 250

// Kotak pesan yang muncul dengan animasi, lalu hilang sendiri setelah `durasi` milidetik.
// Bisa ditutup lebih cepat lewat fungsi `tutup` yang diberikan ke children (render prop).
// Agar pesan yang sama bisa muncul lagi, beri `key` baru dari komponen pemanggil.
export default function PesanSementara({ durasi = 6000, onTutup, role = 'status', className = '', children }) {
  const [keluar, setKeluar] = useState(false)
  const selesai = useEffectEvent(() => onTutup?.())

  useEffect(() => {
    const timer = setTimeout(() => setKeluar(true), durasi)
    return () => clearTimeout(timer)
  }, [durasi])

  useEffect(() => {
    if (!keluar) return undefined
    const timer = setTimeout(() => selesai(), LAMA_ANIMASI_KELUAR)
    return () => clearTimeout(timer)
  }, [keluar])

  const tutup = () => setKeluar(true)

  return (
    <div role={role} data-keluar={keluar || undefined} className={`${keluar ? 'animate-pesan-keluar' : 'animate-pesan-masuk'} ${className}`}>
      {typeof children === 'function' ? children(tutup) : children}
    </div>
  )
}
