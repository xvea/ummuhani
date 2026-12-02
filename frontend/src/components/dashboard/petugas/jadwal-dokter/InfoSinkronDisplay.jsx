'use client'

// Penanda koneksi jujur (Keputusan 26): hijau bila tersambung ke server, merah bila terputus,
// abu-abu saat baru menyambung. Perubahan kehadiran langsung dipakai Kiosk dan Pendaftaran.
const PENANDA = {
  tersambung: { teks: 'Tersambung', kelas: 'border-[#0D631B] bg-[#A3F69C]/70 text-[#0D631B]', titik: 'bg-[#0D631B]' },
  terputus: { teks: 'Terputus', kelas: 'border-red-600 bg-red-100 text-red-700', titik: 'bg-red-600' },
  menyambung: { teks: 'Menyambungkan...', kelas: 'border-slate-400 bg-slate-100 text-slate-600', titik: 'bg-slate-400' },
}

export default function InfoSinkronDisplay({ tersambung = null }) {
  const keadaan = tersambung === null ? 'menyambung' : tersambung ? 'tersambung' : 'terputus'
  const penanda = PENANDA[keadaan]
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 kotak-timbul timbul-biru rounded-2xl px-5 py-4">
      <div>
        <p className="text-sm font-black text-slate-800">Tampil di Kiosk & Pendaftaran</p>
        <p className="mt-0.5 text-sm font-medium text-slate-700">
          {keadaan === 'terputus'
            ? 'Koneksi ke server terputus. Perubahan dari perangkat lain belum tampil; halaman memuat ulang otomatis saat tersambung.'
            : 'Perubahan kehadiran dokter langsung dipakai Kiosk Tiket (sisa kuota) dan halaman Pendaftaran (pilihan dokter) RS Ummu Hani.'}
        </p>
      </div>
      <span
        data-koneksi={keadaan}
        className={`inline-flex items-center gap-2 rounded-xl border-[1.5px] px-4 py-2 text-sm font-black ${penanda.kelas}`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${penanda.titik}`} aria-hidden="true" />
        {penanda.teks}
      </span>
    </div>
  )
}
