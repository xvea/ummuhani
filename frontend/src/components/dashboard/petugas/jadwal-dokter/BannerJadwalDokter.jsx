'use client'

// Jadwal & kuota diatur Admin (Keputusan 10): petugas hanya melihat jadwal dan menandai kehadiran hari ini.
export default function BannerJadwalDokter({ activeDoctors, totalDoctors, activePolies }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0D631B] via-[#15803D] to-[#005A8A] p-6 text-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-widest text-emerald-100 uppercase">
            <span className="h-2 w-2 rounded-full bg-[#A3F69C]" />
            SISTEM INFORMASI TERPADU PELAYANAN MEDIS
          </span>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-3xl">
            Jadwal Praktik Dokter & Ketersediaan Poli
          </h1>
          <p className="mt-1 text-sm font-medium text-emerald-50">
            Jadwal praktik dan kehadiran dokter RS Umum Ummu Hani. Tandai dokter yang tidak hadir hari ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 rounded-2xl bg-white/15 px-5 py-3 backdrop-blur-xs">
            <div>
              <span className="block text-xs font-bold tracking-wider text-emerald-100 uppercase">
                DOKTER HADIR HARI INI
              </span>
              <span className="text-xl font-black tabular-nums">
                {activeDoctors} <span className="text-sm font-semibold text-emerald-100">/ {totalDoctors}</span>
              </span>
            </div>
            <span className="h-8 w-px bg-white/25" />
            <div>
              <span className="block text-xs font-bold tracking-wider text-emerald-100 uppercase">POLI AKTIF</span>
              <span className="text-xl font-black tabular-nums">{activePolies} Poli</span>
            </div>
          </div>

          <span className="rounded-2xl border border-white/40 bg-white/10 px-4 py-3 text-sm font-extrabold text-white">
            Jadwal & kuota diatur Admin
          </span>
        </div>
      </div>
    </div>
  )
}
