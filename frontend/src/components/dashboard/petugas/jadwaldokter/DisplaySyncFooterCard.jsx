'use client'

export default function DisplaySyncFooterCard() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-100 bg-sky-50/80 px-5 py-4 shadow-2xs">
      <div>
        <p className="text-xs font-black text-slate-800">Integrasi Antrian & Display Informasi</p>
        <p className="mt-0.5 text-[11px] font-medium text-slate-600">
          Perubahan status dokter dan poliklinik disinkronkan dengan Layar Monitor TV Ruang Tunggu & Mesin Kiosk Tiket
          Mandiri RS Ummu Hani.
        </p>
      </div>
      <span className="rounded-xl bg-[#A3F69C]/70 px-4 py-2 text-xs font-black text-[#0D631B]">Display TV Siap</span>
    </div>
  )
}
