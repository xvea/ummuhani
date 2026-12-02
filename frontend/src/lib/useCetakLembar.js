'use client'

import { useEffect, useState } from 'react'

// Lembar cetak (bukti pendaftaran, rekap antrian) dipasang dulu di layar, baru jendela cetak dibuka,
// agar yang tercetak adalah lembar yang sudah lengkap. Setelah jendela cetak ditutup, lembar dilepas lagi.
export function useCetakLembar() {
  const [lembar, setLembar] = useState(null)

  useEffect(() => {
    if (!lembar) return undefined
    const selesai = () => setLembar(null)
    window.addEventListener('afterprint', selesai)
    window.print()
    return () => window.removeEventListener('afterprint', selesai)
  }, [lembar])

  return { lembar, cetak: setLembar }
}
