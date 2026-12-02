'use client'

const PENANDA = {
  tersambung: { teks: 'Tersambung', kelas: 'border-[#0D631B] bg-emerald-100 text-[#0D631B]', titik: 'bg-[#0D631B]' },
  terputus: { teks: 'Terputus', kelas: 'border-red-600 bg-red-100 text-red-700', titik: 'bg-red-600' },
  menyambung: { teks: 'Menyambungkan...', kelas: 'border-slate-400 bg-slate-100 text-slate-600', titik: 'bg-slate-400' },
}

// Penanda koneksi real-time yang jujur: null = baru menyambung, true = tersambung, false = terputus.
export default function PenandaKoneksi({ tersambung = null, className = '' }) {
  const keadaan = tersambung === null ? 'menyambung' : tersambung ? 'tersambung' : 'terputus'
  const p = PENANDA[keadaan]
  return (
    <span
      data-koneksi={keadaan}
      title={keadaan === 'terputus' ? 'Koneksi real-time terputus; data dimuat ulang otomatis saat tersambung' : undefined}
      className={`inline-flex items-center gap-2 rounded-xl border-[1.5px] px-3 py-1.5 text-xs font-black ${p.kelas} ${className}`}
    >
      <span className={`h-2 w-2 rounded-full ${p.titik}`} aria-hidden="true" />
      {p.teks}
    </span>
  )
}
