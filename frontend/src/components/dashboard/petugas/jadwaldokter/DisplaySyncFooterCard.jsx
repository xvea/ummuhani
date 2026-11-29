'use client'

export default function DisplaySyncFooterCard() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 kotak-timbul timbul-biru rounded-2xl px-5 py-4">
      <div>
        <p className="text-sm font-black text-slate-800">Tampil di Layar TV & Kiosk</p>
        <p className="mt-0.5 text-sm font-medium text-slate-700">
          Perubahan kehadiran dokter dan status poliklinik langsung tampil di Layar TV Ruang Tunggu dan Kiosk Tiket
          RS Ummu Hani.
        </p>
      </div>
      <span className="rounded-xl border-[1.5px] border-[#0D631B] bg-[#A3F69C]/70 px-4 py-2 text-sm font-black text-[#0D631B]">Display TV Siap</span>
    </div>
  )
}
