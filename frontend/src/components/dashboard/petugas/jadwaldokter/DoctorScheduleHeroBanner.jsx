'use client'

export default function DoctorScheduleHeroBanner({ activeDoctors, totalDoctors, activePolies, onAddClick }) {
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
            Pengaturan jadwal operasional poliklinik dan kehadiran dokter spesialis RS Umum Ummu Hani.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 rounded-2xl bg-white/15 px-5 py-3 backdrop-blur-xs">
            <div>
              <span className="block text-xs font-bold tracking-wider text-emerald-100 uppercase">
                DOKTER PRAKTIK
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

          <button
            type="button"
            onClick={onAddClick}
            className="interaksi-rs rounded-2xl bg-white px-5 py-3 text-sm font-black text-[#0D631B] shadow-[0_3px_0_rgba(6,61,16,0.35)] hover:bg-emerald-50"
          >
            + Tambah Dokter / Jadwal
          </button>
        </div>
      </div>
    </div>
  )
}
